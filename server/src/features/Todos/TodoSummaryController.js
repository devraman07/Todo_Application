import { sql } from "drizzle-orm";
import { tasks } from "../../schemas/index.js";
import { db } from "../../db/index.js";
import { CODES } from "../../errors/codes.js";

export const todoSummaryController = {
  async getSummary(req, res, next) {
    try {
      const { userId } = req.user;

      const result = await db.select({
        category: tasks.category,
        openCount: sql`count(*) filter (where ${tasks.completedAt} is null)::int`,
        completedCount: sql`count(*) filter (where ${tasks.completedAt} is not null)::int`,
      })
      .from(tasks)
      .where(sql`${tasks.userId} = ${userId}`)
      .groupBy(tasks.category);

      // Fill in missing categories with zero counts
      const allCategories = ['work', 'personal', 'shopping', 'health', 'errands', 'other'];
      const countsMap = new Map(
        result.map(item => [item.category, item])
      );

      const response = allCategories.map(category => countsMap.get(category) || { category, openCount: 0, completedCount: 0 });

      const openTotal = response.reduce((sum, item) => sum + item.openCount, 0);

      res.json({ openTotal, categories: response });
    } catch (error) {
      next(error);
    }
  },
};
