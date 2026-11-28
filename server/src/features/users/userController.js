import { userService } from "./userService.js";
import { buildErrorBody } from "../../errors/response.js";
import { CODES } from "../../errors/codes.js";
import jwt from "jsonwebtoken";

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
      const trimmedDisplayName = displayName ? displayName.trim() : undefined;
      if (trimmedDisplayName && (trimmedDisplayName.length < 1 || trimmedDisplayName.length > 100)) {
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

      const user = await userService.register(normalizedEmail, password, trimmedDisplayName);

      // Set refresh cookie per contract
      const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/v1/auth",
        maxAge: 2592000, // 30 days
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
        error: {
          code: "SUCCESS",
          message: "User registered successfully",
          requestId: req.requestId,
        },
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

      if (!email || !password) {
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

      const { user, accessToken, deletionCancelled } = await userService.login(email, password);

      // Set refresh cookie per contract
      const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/v1/auth",
        maxAge: 2592000, // 30 days
      };

      res.cookie("refresh_token", user.refreshToken, cookieOptions);

      // Build user response (without password hash) - exactly: id, email, displayName, createdAt, deletionScheduledAt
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
          message: "Login successful",
          requestId: req.requestId,
        },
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
      const user = req.user;

      if (!user) {
        return res.status(401).json(
          buildErrorBody({
            statusCode: 401,
            code: CODES.UNAUTHENTICATED,
            message: "Unauthenticated",
            requestId: req.requestId,
          })
        );
      }

      // Generate new access token (JWT, HS256, 15 minutes)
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

      const userResponse = {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
        deletionScheduledAt: user.deletedAt,
      };

      return res.status(200).json({
        error: {
          code: "SUCCESS",
          message: "Token refreshed successfully",
          requestId: req.requestId,
        },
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
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/v1/auth",
      });

      return res.status(200).json({
        error: {
          code: "SUCCESS",
          message: "Logged out successfully",
          requestId: req.requestId,
        },
      });
    } catch (error) {
      next(error);
    }
  },

  // Me - GET /v1/auth/me
  async me(req, res, next) {
    try {
      const user = req.user;

      if (!user) {
        return res.status(401).json(
          buildErrorBody({
            statusCode: 401,
            code: CODES.UNAUTHENTICATED,
            message: "Unauthenticated",
            requestId: req.requestId,
          })
        );
      }

      const userResponse = {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
        deletionScheduledAt: user.deletedAt,
      };

      return res.status(200).json({
        error: {
          code: "SUCCESS",
          message: "User info retrieved successfully",
          requestId: req.requestId,
        },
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