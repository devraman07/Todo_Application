import { userRepository } from "./userRepository.js";
import { refreshTokensRepository } from "../auth/refreshTokensRepository.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { CODES } from "../../errors/codes.js";
import { db } from "../../db/index.js";

export const userService = {
  // Register - POST /v1/auth/register
  // Transaction: register user + create refresh token in single transaction
  async register(email, password, displayName) {
    // Normalize email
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
        process.env.JWT_SECRET,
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
  },

  // Login - POST /v1/auth/login
  // Generic 401, bcrypt both paths, 5/15min rate limit, deletionCancellation
  async login(email, password) {
    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    const user = await userRepository.findByEmail(normalizedEmail);

    if (!user) {
      // Timing-safe: run bcrypt on a dummy hash for unknown emails
      await bcrypt.compare(password, "$2b$12$dummyhashdummyhashdummyhashdummyhash");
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
      await userRepository.update(user.id, { deletedAt: null }, undefined, true);
      user.deletedAt = null;
      deletionCancelled = true;
    }

    // Generate JWT access token (15 minutes = 900 seconds per contract)
    const accessToken = jwt.sign(
      {
        sub: user.id,
        email: user.email,
      },
      process.env.JWT_SECRET,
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
    });

    return {
      user,
      accessToken,
      refreshToken,
      deletionCancelled,
    };
  },

  // Login
  async login(email, password) {
    // Normalize email
    const normalizedEmail = email.trim().toLowerCase();

    const user = await userRepository.findByEmail(normalizedEmail);

    if (!user) {
      // Timing-safe: run bcrypt on a dummy hash for unknown emails
      await bcrypt.compare(password, "$2b$12$dummyhashdummyhashdummyhashdummyhash");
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
      await userRepository.update(user.id, { deletedAt: null });
      user.deletedAt = null;
      deletionCancelled = true;
    }

    // Generate JWT access token (15 minutes = 900 seconds per contract)
    const accessToken = jwt.sign(
      {
        sub: user.id,
        email: user.email,
      },
      process.env.JWT_SECRET || "secret",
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
    });

    return {
      user,
      refreshToken,
      accessToken,
      deletionCancelled,
    };
  },

  // Get profile
  async getUserById(id) {
    const user = await userRepository.findById(id);

    if (!user) {
      const error = new Error("User not found");
      error.status = 404;
      error.code = CODES.NOT_FOUND;
      throw error;
    }

    return user;
  },

  // Get all users
  async getAllUsers() {
    return await userRepository.findAll();
  },

  // Update user
  async updateUser(id, data) {
    const user = await userRepository.update(id, data);

    if (!user) {
      const error = new Error("User not found");
      error.status = 404;
      error.code = CODES.NOT_FOUND;
      throw error;
    }

    return user;
  },

  // Delete user
  async deleteUser(id) {
    const user = await userRepository.delete(id);

    if (!user) {
      const error = new Error("User not found");
      error.status = 404;
      error.code = CODES.NOT_FOUND;
      throw error;
    }

    return user;
  },

  // Cancel pending deletion on login
  cancelPendingDeletion(userId) {
    return userRepository.findById(userId).then((user) => {
      if (user && user.deletedAt) {
        return userRepository.update(userId, { deletedAt: null });
      }
      return user;
    });
  },
};