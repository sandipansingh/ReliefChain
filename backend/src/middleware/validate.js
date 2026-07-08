import { z } from "zod";
import { BadRequestError } from "../utils/errors.js";

/**
 * Express middleware factory that validates req.body against a Zod schema.
 */
function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(
        Object.assign(new BadRequestError("Validation failed"), {
          name: "ZodError",
          errors: result.error.errors,
        }),
      );
    }
    req.validated = result.data;
    next();
  };
}

/**
 * Validates req.query against a Zod schema.
 */
function validateQuery(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return next(
        Object.assign(new BadRequestError("Invalid query parameters"), {
          name: "ZodError",
          errors: result.error.errors,
        }),
      );
    }
    req.validatedQuery = result.data;
    next();
  };
}

/**
 * Validates req.params against a Zod schema.
 */
function validateParams(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return next(
        Object.assign(new BadRequestError("Invalid path parameters"), {
          name: "ZodError",
          errors: result.error.errors,
        }),
      );
    }
    req.validatedParams = result.data;
    next();
  };
}


const ethAddress = z
  .string()
  .regex(/^0x[a-fA-F0-9]{40}$/, "Invalid Ethereum address");

const bytes32 = z
  .string()
  .regex(/^0x[a-fA-F0-9]{64}$/, "Invalid bytes32 hex string");

const uint256String = z
  .string()
  .regex(/^\d+$/, "Must be a numeric string (uint256)");

const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export {
  validateBody,
  validateQuery,
  validateParams,
  ethAddress,
  bytes32,
  uint256String,
  paginationQuery,
};
