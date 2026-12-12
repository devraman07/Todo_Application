import jwt from "jsonwebtoken";
import crypto from "crypto";
import { CODES } from "../errors/codes.js";
import { buildErrorBody } from "../errors/response.js";
import { refreshTokensRepository } from "../features/auth/refreshTokensRepository.js";
import config from "../config/env.js";

export const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json(
      buildErrorBody({
        statusCode: 401,
        code: CODES.UNAUTHENTICATED,
        message: "No token provided",
        requestId: req.requestId,
      })
    );
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, config.JWT_SECRET || "secret");
    // Map JWT 'sub' to 'userId' for consistency with the rest of the codebase
    req.user = { ...decoded, userId: decoded.sub };
    next();
  } catch (error) {
    return res.status(401).json(
      buildErrorBody({
        statusCode: 401,
        code: CODES.UNAUTHENTICATED,
        message: "Invalid token",
        requestId: req.requestId,
      })
    );
  }
};

/**
 * Refresh token middleware — verifies opaque refresh token from cookie
 * and sets req.userId for refresh/logout endpoints.
 * Validates Origin header for refresh endpoint.
 */
export const refreshAuthMiddleware = async (req, res, next) => {
  try {
    // Check for refresh token cookie
    const refreshToken = req.cookies.refresh_token;
    if (!refreshToken) {
      return res.status(401).json(
        buildErrorBody({
          statusCode: 401,
          code: CODES.UNAUTHENTICATED,
          message: "No refresh token provided",
          requestId: req.requestId,
        })
      );
    }

    // Origin header validation for refresh endpoint
    const origin = req.headers.origin;
    if (origin) {
      // In production, validate against allowed origins
      // For now, basic check - reject unknown origins with 403
      const allowedOrigins = config.ALLOWED_ORIGINS
        ? config.ALLOWED_ORIGINS.split(",")
        : [];

      if (allowedOrigins.length > 0 && !allowedOrigins.includes(origin)) {
        return res.status(403).json(
          buildErrorBody({
            statusCode: 403,
            code: CODES.FORBIDDEN,
            message: "Invalid or missing Origin header",
            requestId: req.requestId,
          })
        );
      }
    }

    // Hash the token from cookie to match database
    const tokenHash = crypto.createHash("sha256").update(refreshToken).digest("hex");

    const tokenRecord = await refreshTokensRepository.findByHash(tokenHash);

    if (!tokenRecord) {
      return res.status(401).json(
        buildErrorBody({
          statusCode: 401,
          code: CODES.UNAUTHENTICATED,
          message: "Invalid or expired refresh token",
          requestId: req.requestId,
        })
      );
    }

    // Check expiration
    if (new Date() > new Date(tokenRecord.expiresAt)) {
      await refreshTokensRepository.revoke(tokenRecord.id);
      return res.status(401).json(
        buildErrorBody({
          statusCode: 401,
          code: CODES.UNAUTHENTICATED,
          message: "Refresh token expired",
          requestId: req.requestId,
        })
      );
    }

    req.userId = tokenRecord.userId;
    req.familyId = tokenRecord.familyId;
    req.refreshTokenId = tokenRecord.id;
    next();
  } catch (error) {
    next(error);
  }
};