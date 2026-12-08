import { z } from "zod";
import { isRealDate, todayIST } from "../../common/dates";

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine(isRealDate, "Invalid date");

export const createSchema = z.object({
  userId: z.number().int().positive().optional(), // head only: enter on behalf of a member
  date: dateString.refine((d) => d <= todayIST(), "Date cannot be in the future"),
  amountSubmitted: z.number().int().min(0).max(10_000_000), // whole rupees
  note: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        bookId: z.number().int().positive(),
        quantity: z.number().int().positive().max(100_000),
      })
    )
    .min(1)
    .max(50)
    .refine(
      (items) => new Set(items.map((i) => i.bookId)).size === items.length,
      "Each book can appear only once"
    ),
});

export const listQuerySchema = z.object({
  status: z.enum(["SUBMITTED", "APPROVED", "REJECTED"]).optional(),
  userId: z.coerce.number().int().positive().optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const idParamSchema = z.coerce.number().int().positive();

export type CreateInput = z.infer<typeof createSchema>;
export type ListQuery = z.infer<typeof listQuerySchema>;