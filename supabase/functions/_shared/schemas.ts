import { z } from "npm:zod@3";

// Shared request validation for the public functions. Messages double as the
// error codes the functions return, so a bad phone yields "invalid_phone"
// rather than a generic failure.

export const outletSlugSchema = z
  .string()
  .regex(/^[a-z0-9-]+$/, "invalid_outlet_slug");

export const phoneSchema = z
  .string()
  .regex(/^[6-9][0-9]{9}$/, "invalid_phone");

export const itemLineSchema = z.object({
  itemId: z.string().uuid("invalid_input"),
  quantity: z.number().int().min(1, "invalid_input").max(20, "invalid_input"),
});

export const itemsSchema = z
  .array(itemLineSchema)
  .min(1, "invalid_input")
  .max(15, "invalid_input")
  .refine(
    (rows) => new Set(rows.map((r) => r.itemId)).size === rows.length,
    "invalid_input",
  );

/** Maps a zod failure to the closest documented error code. */
export function zodErrorCode(error: z.ZodError): string {
  const message = error.issues[0]?.message;
  return message === "invalid_phone" ||
    message === "invalid_outlet_slug" ||
    message === "otp_invalid"
    ? message
    : "invalid_input";
}
