import { z } from "zod";
import { COMMENT_MAX_LENGTH } from "@/lib/community-config";
import { normalizeWhitespace } from "@/lib/validations/auth";
import { issueCategorySchema } from "@/lib/validations/campus";

export const feedSortSchema = z.enum(["newest", "urgent", "engaged"]);

export const feedStatusSchema = z.enum([
  "ALL",
  "OPEN",
  "IN_PROGRESS",
  "COMPLETED",
]);

export const commentSortSchema = z.enum(["newest", "top"]);

export const reportTargetTypeSchema = z.enum(["POST", "COMMENT"]);

export const reportReasonSchema = z.enum([
  "SPAM",
  "CONTACT_LEAK",
  "INAPPROPRIATE",
  "FRAUD_OR_SCAM",
  "HARASSMENT",
  "MISLEADING",
  "OTHER",
]);

export const adminReportActionSchema = z.object({
  action: z.enum(["DISMISS", "HIDE_CONTENT", "WARN_USER", "SUSPEND_USER"]),
  note: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(400))
    .optional(),
  commentBanHours: z.coerce.number().int().min(1).max(24 * 90).optional(),
});

export const adminSuspendUserSchema = z.object({
  isSuspended: z.boolean().optional(),
  commentBanHours: z.coerce
    .number()
    .int()
    .min(0)
    .max(24 * 365)
    .nullable()
    .optional(),
  reason: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(300))
    .optional(),
});

export const createCommentSchema = z.object({
  body: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(
      z
        .string()
        .min(1, "Write a comment before posting")
        .max(
          COMMENT_MAX_LENGTH,
          `Comment cannot exceed ${COMMENT_MAX_LENGTH} characters`,
        ),
    ),
  parentId: z.string().trim().min(1).optional(),
});

export const updateCommentSchema = z.object({
  body: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(
      z
        .string()
        .min(1, "Comment cannot be empty")
        .max(
          COMMENT_MAX_LENGTH,
          `Comment cannot exceed ${COMMENT_MAX_LENGTH} characters`,
        ),
    ),
});

export const createReportSchema = z.object({
  targetType: reportTargetTypeSchema,
  targetId: z.string().trim().min(1, "Missing target id"),
  reason: reportReasonSchema,
  note: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(500, "Note must be 500 characters or fewer"))
    .optional()
    .or(z.literal("")),
});

export const markNotificationsReadSchema = z.object({
  ids: z.array(z.string().trim().min(1)).max(100).optional(),
});

export const feedQuerySchema = z.object({
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(15),
  category: issueCategorySchema.optional(),
  zoneId: z.string().trim().min(1).optional(),
  sort: feedSortSchema.default("newest"),
  q: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(120))
    .optional(),
  saved: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .transform((v) => v === "true" || v === "1"),
  status: feedStatusSchema.default("ALL"),
});
