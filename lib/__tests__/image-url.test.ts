import { describe, expect, it } from "vitest";
import {
  getResponsiveImageProps,
  IMAGE_PRESETS,
  optimizeImageUrl,
} from "@/lib/image-url";

const SAMPLE_CLOUDINARY_URL =
  "https://res.cloudinary.com/demo/image/upload/v1710000000/cleancampus/reports/a.jpg";

describe("IMAGE_PRESETS", () => {
  it("defines the expected fixed widths", () => {
    expect(IMAGE_PRESETS).toEqual({
      avatar: 96,
      thumb: 200,
      card: 640,
      lightbox: 1440,
    });
  });
});

describe("optimizeImageUrl", () => {
  it("applies transforms for all presets and logs a concise summary", () => {
    const avatar = optimizeImageUrl(SAMPLE_CLOUDINARY_URL, "avatar");
    const thumb = optimizeImageUrl(SAMPLE_CLOUDINARY_URL, "thumb");
    const card = optimizeImageUrl(SAMPLE_CLOUDINARY_URL, "card");
    const lightbox = optimizeImageUrl(SAMPLE_CLOUDINARY_URL, "lightbox");

    expect(avatar).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_96,dpr_auto/v1710000000/cleancampus/reports/a.jpg",
    );
    expect(thumb).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_200,dpr_auto/v1710000000/cleancampus/reports/a.jpg",
    );
    expect(card).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640,dpr_auto/v1710000000/cleancampus/reports/a.jpg",
    );
    expect(lightbox).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_1440,dpr_auto/v1710000000/cleancampus/reports/a.jpg",
    );

    console.log(
      [
        "[image-url presets]",
        `avatar:   ${avatar}`,
        `thumb:    ${thumb}`,
        `card:     ${card}`,
        `lightbox: ${lightbox}`,
      ].join("\n"),
    );
  });

  it("clamps optional width overrides strictly to integers in [32, 2048]", () => {
    expect(optimizeImageUrl(SAMPLE_CLOUDINARY_URL, "card", { width: 10 })).toContain(
      ",w_32,dpr_auto/",
    );
    expect(optimizeImageUrl(SAMPLE_CLOUDINARY_URL, "card", { width: 9999 })).toContain(
      ",w_2048,dpr_auto/",
    );
    expect(optimizeImageUrl(SAMPLE_CLOUDINARY_URL, "card", { width: 320.7 })).toContain(
      ",w_321,dpr_auto/",
    );
  });

  it("preserves query strings and nested paths without version segments", () => {
    const url =
      "https://res.cloudinary.com/demo/image/upload/cleancampus/avatars/u1.png?v=42";
    expect(optimizeImageUrl(url, "avatar")).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_96,dpr_auto/cleancampus/avatars/u1.png?v=42",
    );
  });

  it("preserves signed Cloudinary URLs unchanged", () => {
    const signedUrl =
      "https://res.cloudinary.com/demo/image/upload/s--AbCdEf12--/v1/cleancampus/a.jpg";
    expect(optimizeImageUrl(signedUrl, "card")).toBe(signedUrl);
  });

  it("is strictly idempotent and does not stack duplicate auto transforms", () => {
    const once = optimizeImageUrl(SAMPLE_CLOUDINARY_URL, "card");
    const twice = optimizeImageUrl(once, "card");
    expect(twice).toBe(once);

    const preTransformed =
      "https://res.cloudinary.com/demo/image/upload/c_fill,w_480,f_auto,q_auto/v1/cleancampus/a.jpg";
    expect(optimizeImageUrl(preTransformed, "thumb")).toBe(preTransformed);
  });

  it("does not transform spoofed hostnames or non-image Cloudinary resources", () => {
    const spoofed =
      "https://res.cloudinary.com.evil.com/demo/image/upload/v1/a.jpg";
    const videoUrl =
      "https://res.cloudinary.com/demo/video/upload/v1/cleancampus/clip.mp4";

    expect(optimizeImageUrl(spoofed, "card")).toBe(spoofed);
    expect(optimizeImageUrl(videoUrl, "card")).toBe(videoUrl);
  });

  it("passes through local, S3/R2, Google avatar, blob:, and data:image/ URLs untouched", () => {
    const cases = [
      "/api/uploads/file/reports/a.webp",
      "https://my-bucket.s3.us-east-1.amazonaws.com/reports/a.jpg?X-Amz-Signature=abc",
      "https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c",
      "blob:https://cleancampus.edu/550e8400-e29b-41d4-a716-446655440000",
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
    ];

    for (const url of cases) {
      expect(optimizeImageUrl(url, "card")).toBe(url);
    }
  });

  it("sanitizes dangerous schemes and handles empty inputs safely", () => {
    expect(optimizeImageUrl("javascript:alert(1)", "card")).toBe("");
    expect(optimizeImageUrl("  JAVASCRIPT:alert(1)  ", "card")).toBe("");
    expect(optimizeImageUrl("vbscript:msgbox(1)", "card")).toBe("");
    expect(optimizeImageUrl("data:text/html,<script>alert(1)</script>", "card")).toBe("");
    expect(optimizeImageUrl("//evil.com/image/upload/a.jpg", "card")).toBe("");
    expect(optimizeImageUrl(null, "card")).toBe("");
    expect(optimizeImageUrl(undefined, "card")).toBe("");
    expect(optimizeImageUrl("   ", "card")).toBe("");
  });
});

describe("getResponsiveImageProps", () => {
  it("generates lazy-loaded props with 1x/2x srcSet for unsigned Cloudinary URLs", () => {
    const props = getResponsiveImageProps(
      "https://res.cloudinary.com/demo/image/upload/v1/cleancampus/a.jpg",
      "card",
    );

    expect(props).toEqual({
      src: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640,dpr_auto/v1/cleancampus/a.jpg",
      srcSet:
        "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640,dpr_auto/v1/cleancampus/a.jpg 640w, https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_1280,dpr_auto/v1/cleancampus/a.jpg 1280w",
      sizes: "(max-width: 640px) 100vw, 640px",
      loading: "lazy",
      decoding: "async",
    });
  });

  it("caps 2x srcSet width at 2048 for lightbox preset", () => {
    const props = getResponsiveImageProps(SAMPLE_CLOUDINARY_URL, "lightbox");
    expect(props.srcSet).toContain("1440w");
    expect(props.srcSet).toContain("w_2048,dpr_auto");
    expect(props.srcSet).toContain("2048w");
  });

  it("sets eager loading and high fetchPriority when priority is true", () => {
    const props = getResponsiveImageProps(SAMPLE_CLOUDINARY_URL, "thumb", {
      priority: true,
    });
    expect(props.loading).toBe("eager");
    expect(props.fetchPriority).toBe("high");
    expect(props.decoding).toBe("async");
  });

  it("omits srcSet and sizes for non-Cloudinary or signed URLs", () => {
    const localProps = getResponsiveImageProps(
      "/api/uploads/file/reports/a.webp",
      "thumb",
    );
    expect(localProps).toEqual({
      src: "/api/uploads/file/reports/a.webp",
      loading: "lazy",
      decoding: "async",
    });

    const signedProps = getResponsiveImageProps(
      "https://res.cloudinary.com/demo/image/upload/s--AbCdEf12--/v1/a.jpg",
      "card",
    );
    expect(signedProps.srcSet).toBeUndefined();
    expect(signedProps.sizes).toBeUndefined();
  });
});
