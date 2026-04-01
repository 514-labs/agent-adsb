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
}

export async function getDashboardSnapshot(
  queryClient: MooseUtils["client"]["query"],
  rowPolicyOptions: RowPolicyOptions,
): Promise<DashboardSnapshot> {
  // Use the same semantic layer the agents use
  const metricsQuery = aircraftMetrics.toSql({
    metrics: ["totalDatapoints", "emergencyCount", "totalAircraft"],
  });

  const recentQuery = aircraftMetrics.toSql({
    dimensions: ["hex"],
    metrics: ["totalAircraft", "avgAltitude", "avgGroundSpeed", "emergencyCount"],
    orderBy: [["totalDatapoints", "DESC"]],
    limit: 5,
  });

  // No rowPolicyOptions — ADS-B data is public, no tenant scoping needed
  const [[metrics], recentAircraft] = await Promise.all([
    executeReadonlySql<{
      totalDatapoints: number;
      emergencyCount: number;
      totalAircraft: number;
    }>(queryClient, metricsQuery),
    executeReadonlySql<{
      hex: string;
      totalAircraft: number;
      avgAltitude: number;
      avgGroundSpeed: number;
      emergencyCount: number;
    }>(queryClient, recentQuery),
  ]);

  return {
    knowledgeMetrics: {
      totalRecords: metrics?.totalDatapoints ?? 0,
      highPriorityRecords: metrics?.emergencyCount ?? 0,
    },
    recentKnowledge: recentAircraft.map((ac) => ({
      headline: `${ac.hex} — avg ${Math.round(ac.avgAltitude ?? 0).toLocaleString()} ft, ${Math.round(ac.avgGroundSpeed ?? 0)} kts`,
      category: ac.emergencyCount > 0 ? "EMERGENCY" : "TRACKING",
      priority: ac.emergencyCount > 0 ? "high" : "normal",
      source: "adsb.lol",
      timestamp: new Date().toISOString(),
    })),
  };
}
