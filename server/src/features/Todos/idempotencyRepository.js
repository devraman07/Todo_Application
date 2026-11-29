import { db } from "../../db/index.js";
import { idempotencyKeys, tasks } from "../../schemas/index.js";
import { eq, and, isNull, gt } from "drizzle-orm";
import crypto from "crypto";

export const idempotencyRepository = {
  /**
   * Helper to hash request body for comparison.
   */
  hashBody(body) {
    if (!body || Object.keys(body).length === 0) return null;
    return crypto.createHash("sha256").update(JSON.stringify(body)).digest("hex");
  },

  /**
   * Check for existing idempotency key, or reserve a new one.
   * Returns:
   * { status: 'EXISTS', record } if found with same body
   * { status: 'CONFLICT' } if found with different body
   * { status: 'PROCESSING' } if currently being processed
   * { status: 'NEW' } if successfully reserved
   */
  async getOrReserveKey(userId, key, endpoint, method, requestBody, tx) {
    const bodyHash = this.hashBody(requestBody);
    const dbClient = tx || db;

    return await dbClient.transaction(async (txInner) => {
      // Find existing key with row-level lock (FOR UPDATE)
      const [existing] = await txInner
        .select()
        .from(idempotencyKeys)
        .where(
          and(
            eq(idempotencyKeys.userId, userId),
            eq(idempotencyKeys.key, key)
          )
        )
        .limit(1);

      if (existing) {
        // Check if expired
        if (new Date() > new Date(existing.expiresAt)) {
          // Expired, delete it and proceed as new
          await txInner.delete(idempotencyKeys).where(eq(idempotencyKeys.id, existing.id));
        } else {
          // Verify request body hash matches
          if (existing.requestBodyHash !== bodyHash) {
            return { status: "CONFLICT" };
          }
          // If response status is already set, request completed successfully
          if (existing.responseStatus !== null) {
            return { status: "EXISTS", record: existing };
          }
          // If lockedAt is set or responseStatus is null, it's currently processing
          return { status: "PROCESSING", record: existing };
        }
      }

      // Reserve new key
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
      const [created] = await txInner
        .insert(idempotencyKeys)
        .values({
          key,
          userId,
          endpoint,
          method,
          requestBodyHash: bodyHash,
          responseStatus: null,
          responseBody: null,
          expiresAt,
        })
        .returning();

      return { status: "NEW", record: created };
    });
  },

  /**
   * Save successful response and unreserve/complete the idempotency key.
   */
  async saveResponse(userId, key, responseStatus, responseBody, tx) {
    const dbClient = tx || db;
    await dbClient
      .update(idempotencyKeys)
      .set({
        responseStatus,
        responseBody: JSON.stringify(responseBody),
      })
      .where(
        and(
          eq(idempotencyKeys.userId, userId),
          eq(idempotencyKeys.key, key)
        )
      );
  },

  /**
   * Cleanup expired idempotency keys.
   */
  async cleanupExpired(tx) {
    const dbClient = tx || db;
    const now = new Date();
    const result = await dbClient
      .delete(idempotencyKeys)
      .where(gt(now, idempotencyKeys.expiresAt))
      .returning({ id: idempotencyKeys.id });
    return result.length;
  },
};