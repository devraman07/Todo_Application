import jwt from "jsonwebtoken";
import { CODES} from "../errors/codes.js";
import { buildErrorBody } from "../errors/response.js";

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
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "secret");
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
 * Refresh token middleware — verifies refresh token from cookie
 * and sets req.userId for refresh/logout endpoints.
 * Validates Origin header for refresh endpoint.
 */
export const refreshAuthMiddleware = (req, res, next) => {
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
    const allowedOrigins = process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(",")
      : [];

    if (!allowedOrigins.includes(origin)) {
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

  jwt.verify(refreshToken, process.env.JWT_SECRET || "secret", (err, decoded) => {
    if (err) {
      return res.status(401).json(
        buildErrorBody({
          statusCode: 401,
          code: CODES.UNAUTHENTICATED,
          message: "Invalid or expired refresh token",
          requestId: req.requestId,
        })
      );
    }

    req.userId = decoded.userId;
    req.familyId = decoded.familyId;
    next();
  });
};