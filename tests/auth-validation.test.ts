import { describe, expect, it } from "vitest";
import { emailSchema, registrationPasswordSchema } from "@/lib/validations/auth";

describe("emailSchema", () => {
  it("accepts valid email addresses and normalizes casing/whitespace", () => {
    const parsed = emailSchema.parse("  Tariq.Islam+eco@Gmail.COM ");
    expect(parsed).toBe("tariq.islam+eco@gmail.com");
    expect(emailSchema.safeParse("member.123@cleancampus.test").success).toBe(true);
    expect(emailSchema.safeParse("user@sub.domain.co.uk").success).toBe(true);
  });

  it("rejects malformed emails, invalid domains, and numeric TLDs", () => {
    const invalidEmails = [
      "",
      "not-an-email",
      "user@",
      "@example.com",
      ".user@example.com",
      "user.@example.com",
      "user..name@example.com",
      "user@-example.com",
      "user@example-.com",
      "user@example.123",
      "user@example.c",
      "user@example..com",
      "user name@example.com",
    ];

    for (const value of invalidEmails) {
      expect(emailSchema.safeParse(value).success, value).toBe(false);
    }
  });
});

describe("registrationPasswordSchema", () => {
  it("accepts strong passwords meeting all rules", () => {
    expect(registrationPasswordSchema.safeParse("CleanCampus@2026").success).toBe(true);
  });

  it("rejects weak passwords missing any rule", () => {
    expect(registrationPasswordSchema.safeParse("Ab1!").success).toBe(false);
    expect(registrationPasswordSchema.safeParse("cleancampus@2026").success).toBe(false);
    expect(registrationPasswordSchema.safeParse("CLEANCAMPUS@2026").success).toBe(false);
    expect(registrationPasswordSchema.safeParse("CleanCampus@Pass").success).toBe(false);
    expect(registrationPasswordSchema.safeParse("CleanCampus2026").success).toBe(false);
    expect(registrationPasswordSchema.safeParse("CleanCampus @2026").success).toBe(false);
  });
});
