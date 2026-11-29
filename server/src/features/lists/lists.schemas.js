import { z } from "zod";

export const listNameSchema = z.string().trim().min(1).max(100);

export const listCreateSchema = z.object({
  name: listNameSchema,
});

export const listUpdateSchema = z.object({
  name: listNameSchema.optional(),
  position: z.number().int().min(0).optional(),
}).refine(
  data => data.name !== undefined || data.position !== undefined,
  { message: "At least one field is required", path: ["name", "position"] }
);

export const listIdParamSchema = z.string().uuid({ message: "Invalid list ID" });