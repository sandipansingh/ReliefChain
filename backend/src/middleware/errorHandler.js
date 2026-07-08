import logger from "../utils/logger.js";
import { AppError } from "../utils/errors.js";
import config from "../config/index.js";

/**
 * Global error handling middleware.
 * Catches operational errors and unexpected exceptions.
 */
function errorHandler(err, _req, res, _next) {
  // Log all errors
  if (err.isOperational) {
    logger.warn({
      code: err.code,
      message: err.message,
      statusCode: err.statusCode,
    });
  } else {
    logger.error("Unhandled error:", err);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
  }

  // Zod validation errors
  if (err.name === "ZodError") {
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request data",
        details: err.errors,
      },
    });
  }

  // Ethers errors
  if (err.code === "CALL_EXCEPTION" || err.code === "ACTION_REJECTED") {
    return res.status(502).json({
      success: false,
      error: {
        code: "BLOCKCHAIN_ERROR",
        message: "Smart contract call failed",
      },
    });
  }

  // Default to 500
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message:
        config.env === "production" ? "Internal server error" : err.message,
    },
  });
}

export default errorHandler;
