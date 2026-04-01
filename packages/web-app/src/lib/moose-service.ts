import {
  DASHBOARD_SNAPSHOT_PATH,
  type DashboardSnapshot,
} from "agent-contracts";
import { z } from "zod";
import { getMooseServiceUrl } from "@/env-vars";

const DashboardSnapshotSchema = z.object({
  knowledgeMetrics: z.object({
    totalRecords: z.number(),
    highPriorityRecords: z.number(),
  }),
  recentKnowledge: z.array(
    z.object({
      headline: z.string(),
      category: z.string(),
      priority: z.string(),
      source: z.string(),
      timestamp: z.string(),
    }),
  ),
  altitudeTimeSeries: z.array(
    z.object({
      minute: z.string(),
      totalAircraft: z.number(),
      avgAltitude: z.number(),
    }),
  ).optional(),
  emergencyBreakdown: z.array(
    z.object({
      emergency: z.string(),
      count: z.number(),
    }),
  ).optional(),
  aircraftPositions: z.array(
    z.object({
      hex: z.string(),
      lat: z.number(),
      lon: z.number(),
      alt_baro: z.number().nullable(),
      gs: z.number().nullable(),
      flight: z.string(),
      emergency: z.string(),
    }),
  ).optional(),
  aircraftTracks: z.array(
    z.object({
      hex: z.string(),
      positions: z.array(z.tuple([z.number(), z.number()])),
    }),
  ).optional(),
});

export class DashboardSnapshotUnauthorizedError extends Error {
  constructor() {
    super("Dashboard snapshot request was unauthorized");
    this.name = "DashboardSnapshotUnauthorizedError";
  }
}

export async function getDashboardSnapshot(
  bearerToken: string,
): Promise<DashboardSnapshot> {
  const response = await fetch(
    `${getMooseServiceUrl()}${DASHBOARD_SNAPSHOT_PATH}`,
    {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${bearerToken}`,
      },
    },
  );

  if (response.status === 401) {
    throw new DashboardSnapshotUnauthorizedError();
  }

  if (!response.ok) {
    throw new Error(
      `Failed to load dashboard snapshot: ${response.status} ${response.statusText}`,
    );
  }

  return DashboardSnapshotSchema.parse(await response.json());
}
