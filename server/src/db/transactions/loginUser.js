// Transaction: User login
// Verifies credentials and creates/rotates refresh token in a single transaction.
// Reuses repository functions with the transaction executor.

import { db } from "../index.js";
import { userRepository } from "../../features/users/userRepository.js";
import { refreshTokensRepository } from "../features/auth/refreshTokensRepository.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { CODES } from "../../errors/codes.js";
import config from "../../config/index.js";
import { v4 as uuidv4 } from "uuid";

/**
 * Logs in a user, verifying credentials and creating/rotating refresh token.
 * Handles cancellation of pending account deletion on login.
 * @param {object} input - { email, password }
 * @param {string} input.email - User email (will be trimmed and lowercased)
 * @param {string} input.password - User password
 * @returns {object} { user, accessToken, refreshToken, deletionCancelled }
 * @throws {Error} With status 401 if email/password invalid
 */
export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  return await db.transaction(async (tx) => {
    const user = await userRepository.findByEmail(normalizedEmail, tx);

    if (!user) {
      // Timing-safe: run bcrypt on a dummy hash for unknown emails
      await bcrypt.compare(password, "$2b$12$dummyhashdummyhashdummyhashdummyhashdummyhash");
      const error = new Error("Invalid email or password.");
      error.status = 401;
      error.code = CODES.UNAUTHENTICATED;
      throw error;
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      const error = new Error("Invalid email or password.");
      error.status = 401;
      error.code = CODES.UNAUTHENTICATED;
      throw error;
    }

    // Cancel pending deletion on login
    let deletionCancelled = false;
    if (user.deletedAt) {
      await userRepository.update(user.id, { deletedAt: null }, tx);
      user.deletedAt = null;
      deletionCancelled = true;
    }

    // Generate JWT access token (15 minutes = 900 seconds per contract)
    const accessToken = jwt.sign(
      {
        sub: user.id,
        email: user.email,
      },
      config.app.jwtSecret,
      {
        expiresIn: "900s",
      }
    );

    // Generate 256-bit random refresh token (only hash is stored)
    const refreshToken = crypto.randomBytes(32).toString("hex");
    const refreshTokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");

    // Store refresh token in refresh_tokens table
    await refreshTokensRepository.create({
      userId: user.id,
      tokenHash: refreshTokenHash,
      familyId: uuidv4(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    }, tx);

    return {
      user,
      accessToken,
      refreshToken,
      deletionCancelled,
    };
  });
}
