// Transaction: Register a new user
// Creates user + first refresh token in a single transaction.
// Reuses repository functions with the transaction executor.

import { db } from "../index.js";
import { userRepository } from "../../features/users/userRepository.js";
import { refreshTokensRepository } from "../../features/auth/refreshTokensRepository.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { CODES } from "../../errors/codes.js";
import config from "../../config/index.js";

/**
 * Registers a new user with a refresh token, in a single transaction.
 * @param {object} input - { email, password, displayName }
 * @param {string} input.email - User email (will be trimmed and lowercased)
 * @param {string} input.password - User password (12-72 bytes)
 * @param {string} input.displayName - User display name
 * @returns {object} { user, accessToken, refreshToken }
 * @throws {Error} With status 409 if email already registered
 */
export async function registerUser({ email, password, displayName }) {
  const normalizedEmail = email.trim().toLowerCase();

  return await db.transaction(async (tx) => {
    // Check existing user within transaction
    const existingUser = await userRepository.findByEmail(normalizedEmail, tx);
    if (existingUser) {
      const error = new Error("Unable to create account with these details.");
      error.status = 409;
      error.code = CODES.CONFLICT;
      throw error;
    }

    // Hash password with bcrypt cost 12 (or lower in test environment)
    const passwordHash = await bcrypt.hash(password, 12);

    const user = await userRepository.create({
      email: normalizedEmail,
      passwordHash,
      displayName,
    }, tx);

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

    // Store refresh token in refresh_tokens table within same transaction
    await refreshTokensRepository.create({
      userId: user.id,
      tokenHash: refreshTokenHash,
      familyId: uuidv4(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    }, tx);

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      createdAt: user.createdAt,
      deletedAt: user.deletedAt,
      accessToken,
      refreshToken,
    };
  });
}
