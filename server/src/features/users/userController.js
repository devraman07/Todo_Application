import { userService } from "./userService.js";
import { buildErrorBody } from "../../errors/response.js";
import { CODES } from "../../errors/codes.js";
import jwt from "jsonwebtoken";
import config from "../../config/env.js";

// Common passwords list for validation (per contract requirement)
const COMMON_PASSWORDS = new Set([
  "password", "password123", "password1234", "password12345", "password123456",
  "123456", "123456789", "12345678", "1234567", "1234567890",
  "qwerty", "qwerty123", "abc123", "abc123456", "admin", "admin123",
  "letmein", "welcome", "welcome123", "monkey", "dragon", "master",
  "hello", "hello123", "sunshine", "princess", "football", "baseball",
  "superman", "batman", "trustno1", "iloveyou", "starwars", "solo",
  "passw0rd", "p@ssw0rd", "p@ssword", "password1", "password!",
  "Password1", "Password123", "Password12345", "Password!", "Password@123",
]);

// Common passwords list for refresh validation
const COMMON_REFRESH = new Set([
  "refresh", "token", "password", "test", "secret",
]);

export const userController = {
  // Register - POST /v1/auth/register
  async register(req, res, next) {
    try {
      const { email, password, displayName } = req.body;

      // Trim and lowercase email
      const normalizedEmail = email?.trim().toLowerCase();

      // Validate required fields
      if (!normalizedEmail || !password) {
        return res.status(400).json(
          buildErrorBody({
            statusCode: 400,
            code: CODES.VALIDATION_FAILED,
            message: "One or more fields are invalid.",
            requestId: req.requestId,
            details: [{ field: "email" }, { field: "password" }]
          })
        );
      }

      // Validate email format (basic check)
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        return res.status(400).json(
          buildErrorBody({
            statusCode: 400,
            code: CODES.VALIDATION_FAILED,
            message: "Invalid email format.",
            requestId: req.requestId,
            details: [{ field: "email" }]
          })
        );
      }

      // Validate password length (12-72 bytes per contract)
      const passwordBytes = Buffer.from(password).length;
      if (passwordBytes < 12 || passwordBytes > 72) {
        return res.status(400).json(
          buildErrorBody({
            statusCode: 400,
            code: CODES.VALIDATION_FAILED,
            message: "Password must be between 12 and 72 bytes.",
            requestId: req.requestId,
            details: [{ field: "password" }]
          })
        );
      }

      // Validate displayName length (1-100 chars, trimmed per contract)
      // displayName is optional but if provided (even as empty string), must be valid
      let trimmedDisplayName;
      if (displayName !== undefined) {
        trimmedDisplayName = displayName.trim();
        if (trimmedDisplayName.length < 1 || trimmedDisplayName.length > 100) {
          return res.status(400).json(
            buildErrorBody({
              statusCode: 400,
              code: CODES.VALIDATION_FAILED,
              message: "displayName must be between 1 and 100 characters.",
              requestId: req.requestId,
              details: [{ field: "displayName" }]
            })
          );
        }
      } else {
        trimmedDisplayName = undefined;
      }

      // Validate common passwords (per contract - reject well-known weak passwords)
      const lowerPassword = password.toLowerCase();
      if (COMMON_PASSWORDS.has(lowerPassword)) {
        return res.status(400).json(
          buildErrorBody({
            statusCode: 400,
            code: CODES.VALIDATION_FAILED,
            message: "Password is too common. Please choose a stronger password.",
            requestId: req.requestId,
            details: [{ field: "password" }]
          })
        );
      }

      const user = await userService.register(normalizedEmail, password, trimmedDisplayName);

      // Set refresh cookie per contract
      const cookieOptions = {
        httpOnly: true,
        secure: true, // Contract requires Secure always
        sameSite: "strict",
        path: "/v1/auth",
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days in milliseconds
      };

      res.cookie("refresh_token", user.refreshToken, cookieOptions);

      const userResponse = {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
        deletionScheduledAt: user.deletedAt,
      };

      return res.status(201).json({
        user: userResponse,
        accessToken: user.accessToken,
        expiresIn: 900,
      });
    } catch (error) {
      next(error); // Pass to error middleware
    }
  },

  // Login - POST /v1/auth/login
  async login(req, res, next) {
    try {
      const { email, password } = req.body;

      // Validate required fields - return only the missing field(s)
      if (!email || !password) {
        const missingFields = [];
        if (!email) missingFields.push({ field: "email" });
        if (!password) missingFields.push({ field: "password" });

        return res.status(400).json(
          buildErrorBody({
            statusCode: 400,
            code: CODES.VALIDATION_FAILED,
            message: "One or more fields are invalid.",
            requestId: req.requestId,
            details: missingFields
          })
        );
      }

      const { user, accessToken, refreshToken, deletionCancelled } = await userService.login(email, password);

      // Set refresh cookie per contract
      const cookieOptions = {
        httpOnly: true,
        secure: true, // Contract requires Secure always
        sameSite: "strict",
        path: "/v1/auth",
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days in milliseconds
      };

      res.cookie("refresh_token", refreshToken, cookieOptions);

      // Build user response (without password hash) - exactly: id, email, displayName, createdAt, deletionScheduledAt
      const userWithoutPassword = {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
        deletionScheduledAt: user.deletedAt,
      };

      return res.status(200).json({
        user: userWithoutPassword,
        accessToken,
        expiresIn: 900,
        deletionCancelled,
      });
    } catch (error) {
      next(error); // Pass to error middleware
    }
  },

  // Refresh - POST /v1/auth/refresh
  async refresh(req, res, next) {
    try {
      // refreshAuthMiddleware sets req.userId, req.familyId, req.refreshTokenId
      const userId = req.userId;
      const familyId = req.familyId;
      const refreshTokenId = req.refreshTokenId;

      if (!userId || !familyId || !refreshTokenId) {
        return res.status(401).json(
          buildErrorBody({
            statusCode: 401,
            code: CODES.UNAUTHENTICATED,
            message: "Unauthenticated",
            requestId: req.requestId,
          })
        );
      }

      // Fetch user from DB using userId from refresh token
      const user = await userService.getUserById(userId);

      // Generate new access token (JWT, HS256, 15 minutes)
      const accessToken = jwt.sign(
        {
          sub: user.id,
          email: user.email,
        },
        config.JWT_SECRET,
        {
          expiresIn: "900s",
        }
      );

      // Generate new refresh token (opaque, 256-bit)
      const { refreshTokensRepository } = await import("../auth/refreshTokensRepository.js");
      const crypto = await import("crypto");

      // Revoke the old refresh token
      await refreshTokensRepository.revoke(refreshTokenId);

      // Create new refresh token in the same family
      const newRefreshToken = crypto.randomBytes(32).toString("hex");
      const newRefreshTokenHash = crypto.createHash("sha256").update(newRefreshToken).digest("hex");

      await refreshTokensRepository.create({
        userId: user.id,
        tokenHash: newRefreshTokenHash,
        familyId: familyId, // Same family for rotation detection
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
      });

      // Set new refresh cookie per contract
      const cookieOptions = {
        httpOnly: true,
        secure: true, // Contract requires Secure always
        sameSite: "strict",
        path: "/v1/auth",
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days in milliseconds (sets Max-Age=2592000 in seconds)
      };

      res.cookie("refresh_token", newRefreshToken, cookieOptions);

      const userResponse = {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
        deletionScheduledAt: user.deletedAt,
      };

      return res.status(200).json({
        user: userResponse,
        accessToken,
        expiresIn: 900,
      });
    } catch (error) {
      next(error);
    }
  },

  // Logout - POST /v1/auth/logout
  async logout(req, res, next) {
    try {
      // Clear refresh cookie per contract
      res.clearCookie("refresh_token", {
        httpOnly: true,
        secure: true, // Contract requires Secure always
        sameSite: "strict",
        path: "/v1/auth",
      });

      return res.status(204).send();
    } catch (error) {
      next(error);
    }
  },

  // Me - GET /v1/auth/me
  async me(req, res, next) {
    try {
      // Get user from DB using userId in token
      const user = await userService.getUserById(req.user.userId);

      const userResponse = {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
        deletionScheduledAt: user.deletedAt,
      };

      return res.status(200).json({
        user: userResponse,
      });
    } catch (error) {
      next(error);
    }
  },

  // Get profile
  async getProfile(req, res, next) {
    try {
      const user = await userService.getUserById(req.user.userId);

      const userWithoutPassword = {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
        deletionScheduledAt: user.deletedAt,
      };

      return res.status(200).json({
        error: {
          code: "SUCCESS",
          message: "Profile retrieved successfully",
          requestId: req.requestId,
        },
        user: userWithoutPassword,
      });
    } catch (error) {
      next(error);
    }
  },

  // Get all users (admin only typically, but included in routes)
  async getAllUsers(req, res, next) {
    try {
      const users = await userService.getAllUsers();

      const usersWithoutPassword = users.map(
        ({ passwordHash, ...user }) => ({
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          createdAt: user.createdAt,
          deletionScheduledAt: user.deletedAt,
        })
      );

      return res.status(200).json({
        error: {
          code: "SUCCESS",
          message: "Users retrieved successfully",
          requestId: req.requestId,
        },
        data: usersWithoutPassword,
      });
    } catch (error) {
      next(error);
    }
  },

  // Delete user
  async deleteUser(req, res, next) {
    try {
      const user = await userService.deleteUser(Number(req.params.id));

      return res.status(200).json({
        error: {
          code: "SUCCESS",
          message: "User deleted successfully",
          requestId: req.requestId,
        },
      });
    } catch (error) {
      next(error);
    }
  },
};