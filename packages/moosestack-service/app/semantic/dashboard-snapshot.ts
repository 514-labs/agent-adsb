import type { MooseUtils, RowPolicyOptions } from "@514labs/moose-lib";
import { aircraftMetrics } from "./aircraft-metrics";
import { executeReadonlySql } from "../data/clickhouse/readonly-query";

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

  const [[metrics], recentAircraft, timeSeries, emergencyData] =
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
  };
}
