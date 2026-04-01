// TODO: Replace with aircraft dashboard snapshot in Step 5
// Stubbed to allow compilation after removing TenantKnowledge

import type { MooseUtils, RowPolicyOptions } from "@514labs/moose-lib";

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
  _queryClient: MooseUtils["client"]["query"],
  _rowPolicyOptions: RowPolicyOptions,
): Promise<DashboardSnapshot> {
  return {
    knowledgeMetrics: { totalRecords: 0, highPriorityRecords: 0 },
    recentKnowledge: [],
  };
}
