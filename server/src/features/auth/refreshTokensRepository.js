import { db } from "../../db/index.js";
import { refreshTokens } from "../../schemas/index.js";
import { eq, and, isNull } from "drizzle-orm";

export const refreshTokensRepository = {
  async create(data, tx) {
    const client = tx || db;
    const [token] = await client.insert(refreshTokens).values(data).returning();
    return token;
  },

  async findByHash(tokenHash) {
    const result = await db.query.refreshTokens.findFirst({
      where: and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revokedAt)),
    });
    return result;
  },

  async revoke(id) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.id, id));
  },

  // Revoke all tokens in a family (used on refresh token reuse)
  async revokeFamily(familyId) {
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.familyId, familyId));
  },
};
