import { z } from "zod";
import { issueCategorySchema, urgencyLevelSchema } from "@/lib/validations/campus";

export const aiLanguageSchema = z.enum(["en", "bn"]).default("en");

export const analyzeIssueJsonInputSchema = z.object({
  imageUrl: z
    .string()
    .trim()
    .min(1, "Image URL is required")
    .max(1024, "Image URL is too long"),
  lang: aiLanguageSchema,
});

export const aiConfidenceSchema = z.enum(["HIGH", "MEDIUM", "LOW"]);

export const analyzeIssueAiOutputSchema = z.object({
  isCampusIssue: z.boolean(),
  rejectionReason: z.string().trim().max(300).nullable(),
  category: issueCategorySchema,
  urgency: urgencyLevelSchema,
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(600),
  confidence: aiConfidenceSchema,
});

export type AnalyzeIssueAiOutput = z.infer<typeof analyzeIssueAiOutputSchema>;

export const voiceToReportResponseSchema = z.object({
  transcript: z.string().trim().max(1000),
  isRelevant: z.boolean(),
  rejectionReason: z.string().trim().max(300).nullable(),
  category: issueCategorySchema,
  urgency: urgencyLevelSchema,
  title: z.string().trim().max(120),
  description: z.string().trim().max(600),
  zoneCodeHint: z.string().trim().max(40).nullable(),
  floorHint: z.string().trim().max(60).nullable(),
  spotDetailHint: z.string().trim().max(160).nullable(),
});

export type VoiceToReportResponse = z.infer<typeof voiceToReportResponseSchema>;
