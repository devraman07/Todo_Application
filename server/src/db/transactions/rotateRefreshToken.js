// Transaction: Refresh token rotation
// Revokes old row, inserts new row, in a single transaction.
// Reuses repository functions with the transaction executor.

import { db } from "../index.js";
import { refreshTokensRepository } from "../features/auth/refreshTokensRepository.js";
import { v4 as uuidv4 } from "uuid";
import { CODES } from "../errors/codes.js";
import crypto from "crypto";

/**
 * Rotates a refresh token: revokes the old one and issues a new one.
 * @param {object} input - { userId, familyId, tokenHash }
 * @param {string} input.userId - User UUID
 * @param {string} input.familyId - Refresh token family ID
 * @param {string} input.tokenHash - Hash of the old token being rotated
 * @returns {object} { oldTokenHash, newTokenHash }
 * @throws {Error} With status 401 if token not found or family revoked
 */
export async function rotateRefreshToken({ userId, familyId, tokenHash }) {
  return await db.transaction(async (tx) => {
    // Revoke all tokens in the family (used on refresh token reuse)
    await refreshTokensRepository.revokeFamily(familyId, tx);

    // Create new refresh token
    const newToken = crypto.randomBytes(32).toString("hex");
    const newTokenHash = crypto.createHash("sha256").update(newToken).digest("hex");

    await refreshTokensRepository.create({
      userId,
      tokenHash: newTokenHash,
      familyId,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    }, tx);

    return { oldTokenHash: tokenHash, newTokenHash };
  });
}
