import { z } from "zod";
import { normalizeWhitespace } from "@/lib/validations/auth";

export const issueCategorySchema = z.enum([
  "GENERAL_WASTE",
  "PLASTIC_BOTTLES",
  "FOOD_WASTE",
  "OVERFLOWING_BIN",
  "WASHROOM_HYGIENE",
  "LIQUID_SPILL",
  "OTHER",
]);

export const urgencyLevelSchema = z.enum(["LOW", "NORMAL", "URGENT"]);

export const zoneTypeSchema = z.enum([
  "HALL",
  "ACADEMIC",
  "ADMINISTRATION",
  "COMMON",
]);

export function isValidReportPhoto(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  if (trimmed.startsWith("data:")) return false;

  if (trimmed.startsWith("/uploads/") || trimmed.startsWith("/api/uploads/")) {
    return !trimmed.includes("..");
  }

  if (trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  return false;
}

export const reportPhotoSchema = z
  .string()
  .trim()
  .max(1024, "Photo URL is too long")
  .refine(
    isValidReportPhoto,
    "Each photo must be a valid uploaded image URL (JPG, PNG, or WebP)",
  );

export const createCleaningReportSchema = z.object({
  zoneId: z.string().trim().min(1, "Select a campus building or zone"),
  floor: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(1, "Select or enter the floor").max(60)),
  spotDetail: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(
      z
        .string()
        .min(2, "Enter the room, corridor, or spot detail")
        .max(160),
    ),
  category: issueCategorySchema,
  urgency: urgencyLevelSchema.default("NORMAL"),
  title: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(3, "Enter a short summary title").max(120)),
  description: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(4, "Describe the cleanliness issue").max(600)),
  beforePhotos: z
    .array(reportPhotoSchema)
    .max(3, "You can upload up to 3 photos")
    .default([]),
});

export const completeCleaningReportSchema = z.object({
  afterPhotos: z
    .array(reportPhotoSchema)
    .min(1, "Upload at least 1 after-cleanup proof photo")
    .max(3, "You can upload up to 3 photos"),
  completionNote: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(300))
    .optional()
    .or(z.literal("")),
});

export const reopenCleaningReportSchema = z.object({
  reason: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(
      z
        .string()
        .min(3, "Tell us briefly why this spot still needs attention")
        .max(300),
    ),
});

export const createRatingSchema = z.object({
  postId: z.string().min(1),
  score: z.coerce.number().int().min(1).max(5),
  comment: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(300))
    .optional()
    .or(z.literal("")),
});

export const adminUpdateStaffSchema = z.object({
  verificationStatus: z.enum(["PENDING", "APPROVED", "SUSPENDED"]).optional(),
  assignedZoneIds: z.array(z.string().trim().min(1)).max(50).optional(),
  shift: z.enum(["MORNING", "AFTERNOON", "FULL_DAY"]).optional(),
  employeeCode: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(60))
    .nullable()
    .optional(),
});

export const adminCampusZoneSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Zone code must be at least 2 characters")
    .max(24)
    .regex(/^[A-Z0-9-]+$/, "Use uppercase letters, numbers, and hyphens only"),
  nameEn: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(2).max(100)),
  nameBn: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(2).max(120)),
  type: zoneTypeSchema,
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const adminAssignReportSchema = z.object({
  staffId: z.string().trim().min(1).nullable(),
});
