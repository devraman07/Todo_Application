//
// GET /v1/tasks/summary has been removed per the backend API contract.
// This file is kept for reference only - the summary endpoint is no longer served.
//

export const todoSummaryController = {
  // Summary endpoint intentionally removed
  async getSummary() {
    throw new Error("GET /v1/tasks/summary has been removed per the backend API contract");
  },
};
