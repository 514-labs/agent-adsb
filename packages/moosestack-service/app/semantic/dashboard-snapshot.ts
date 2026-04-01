import type { MooseUtils, RowPolicyOptions } from "@514labs/moose-lib";
import { aircraftMetrics } from "./aircraft-metrics";
import { executeReadonlySql, executeReadonlyStatement } from "../data/clickhouse/readonly-query";

export interface DashboardSnapshot {
  knowledgeMetrics: { totalRecords: number; highPriorityRecords: number };
  recentKnowledge: Array<{
    headline: string;
    category: string;
    priority: string;
    source: string;
    timestamp: string;
  }>;
  altitudeTimeSeries: Array<{
    minute: string;
    totalAircraft: number;
    avgAltitude: number;
  }>;
  emergencyBreakdown: Array<{
    emergency: string;
    count: number;
  }>;
  aircraftPositions: Array<{
    hex: string;
    lat: number;
    lon: number;
    alt_baro: number;
    gs: number;
    flight: string;
    emergency: string;
  }>;
  aircraftTracks: Array<{
    hex: string;
    positions: Array<[number, number]>;
  }>;
}

export async function getDashboardSnapshot(
  queryClient: MooseUtils["client"]["query"],
  rowPolicyOptions: RowPolicyOptions,
): Promise<DashboardSnapshot> {
  const metricsQuery = aircraftMetrics.toSql({
    metrics: ["totalDatapoints", "emergencyCount", "totalAircraft"],
  });

  const recentQuery = aircraftMetrics.toSql({
    dimensions: ["hex"],
    metrics: ["avgAltitude", "avgGroundSpeed", "emergencyCount"],
    limit: 20,
  });

  const timeSeriesQuery = aircraftMetrics.toSql({
    dimensions: ["minute"],
    metrics: ["totalAircraft", "avgAltitude"],
  });

  const emergencyQuery = aircraftMetrics.toSql({
    dimensions: ["emergency"],
    metrics: ["totalAircraft"],
  });

  const positionsQuery = `
    SELECT hex, lat, lon, alt_baro, gs, flight, emergency
    FROM aircraft_tracking
    WHERE polled_at = (SELECT max(polled_at) FROM aircraft_tracking)
      AND lat IS NOT NULL AND lon IS NOT NULL
    LIMIT 500
  `;

  const tracksQuery = `
    SELECT hex,
           groupArray(lon) as lons,
           groupArray(lat) as lats
    FROM aircraft_tracking
    WHERE polled_at >= now() - INTERVAL 10 MINUTE
      AND lat IS NOT NULL AND lon IS NOT NULL
    GROUP BY hex
    HAVING length(lons) > 1
    LIMIT 200
  `;

  const [[metrics], recentAircraft, timeSeries, emergencyData, positions] =
    await Promise.all([
      executeReadonlySql<{
        totalDatapoints: number;
        emergencyCount: number;
        totalAircraft: number;
      }>(queryClient, metricsQuery),
      executeReadonlySql<{
        hex: string;
        avgAltitude: number;
        avgGroundSpeed: number;
        emergencyCount: number;
      }>(queryClient, recentQuery),
      executeReadonlySql<{
        minute: string;
        totalAircraft: number;
        avgAltitude: number;
      }>(queryClient, timeSeriesQuery),
      executeReadonlySql<{
        emergency: string;
        totalAircraft: number;
      }>(queryClient, emergencyQuery),
      executeReadonlyStatement<{
        hex: string;
        lat: number;
        lon: number;
        alt_baro: number;
        gs: number;
        flight: string;
        emergency: string;
      }>(queryClient, positionsQuery),
      queryClient.client.query({
        query: tracksQuery,
        format: "JSONEachRow",
      }).then(async (r) => {
        const data = await r.json();
        return Array.isArray(data) ? data as Array<{ hex: string; lons: number[]; lats: number[] }> : [];
      }).catch((err) => {
        console.error("[dashboard] tracks query failed:", err);
        return [] as Array<{ hex: string; lons: number[]; lats: number[] }>;
      }),
    ]);

  return {
    knowledgeMetrics: {
      totalRecords: metrics?.totalDatapoints ?? 0,
      highPriorityRecords: metrics?.emergencyCount ?? 0,
    },
    recentKnowledge: recentAircraft
      .filter((ac) => (ac.avgAltitude ?? 0) > 0)
      .map((ac) => ({
        headline: `${ac.hex} — avg ${Math.round(ac.avgAltitude ?? 0).toLocaleString()} ft, ${Math.round(ac.avgGroundSpeed ?? 0)} kts`,
        category: ac.emergencyCount > 0 ? "EMERGENCY" : "TRACKING",
        priority: ac.emergencyCount > 0 ? "high" : "normal",
        source: "adsb.lol",
        timestamp: new Date().toISOString(),
      })),
    altitudeTimeSeries: timeSeries
      .sort((a, b) => a.minute.localeCompare(b.minute))
      .slice(-30),
    emergencyBreakdown: emergencyData
      .map((e) => ({
        emergency: e.emergency || "none",
        count: e.totalAircraft,
      }))
      .sort((a, b) => b.count - a.count),
    aircraftPositions: positions,
    aircraftTracks: tracks.map((t) => ({
      hex: t.hex,
      positions: t.lons.map((lon, i) => [lon, t.lats[i]] as [number, number]),
    })),
  };
}
