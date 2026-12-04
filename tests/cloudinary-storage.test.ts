import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InvalidImageSourceError, resolveStoredImageBytes } from "@/lib/ai";
import { prisma } from "@/lib/db";
import {
  buildCloudinaryDeliveryUrls,
  signCloudinaryParams,
  uploadImageAsset,
} from "@/lib/storage";

// Minimal valid 12-byte JPEG header bytes for magic-byte detection
const SAMPLE_JPEG_BYTES = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

const ENV_KEYS = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "CLOUDINARY_FOLDER_PREFIX",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_PUBLIC_URL",
  "VERCEL",
] as const;

describe("cloudinary storage integration", () => {
  const originalEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  it("computes Cloudinary SHA-1 signatures over sorted non-empty params", () => {
    const sig = signCloudinaryParams(
      {
        timestamp: "1700000000",
        folder: "cleancampus/posts",
        public_id: "user1-1700000000-abcd",
        empty_param: "",
      },
      "my-secret",
    );

    const expected = createHash("sha1")
      .update(
        "folder=cleancampus/posts&public_id=user1-1700000000-abcd&timestamp=1700000000my-secret",
      )
      .digest("hex");

    expect(sig).toBe(expected);
  });

  it("builds f_auto,q_auto and c_fill,w_480,f_auto,q_auto delivery URLs", () => {
    const urls = buildCloudinaryDeliveryUrls(
      "https://res.cloudinary.com/cleancampus-cloud/image/upload/v1733000000/cleancampus/posts/abc.jpg",
    );

    expect(urls.url).toBe(
      "https://res.cloudinary.com/cleancampus-cloud/image/upload/f_auto,q_auto/v1733000000/cleancampus/posts/abc.jpg",
    );
    expect(urls.thumbUrl).toBe(
      "https://res.cloudinary.com/cleancampus-cloud/image/upload/c_fill,w_480,f_auto,q_auto/v1733000000/cleancampus/posts/abc.jpg",
    );
  });

  it("uploads once to Cloudinary signed REST API and derives thumbUrl via transformation", async () => {
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";
    process.env.CLOUDINARY_API_KEY = "123456";
    process.env.CLOUDINARY_API_SECRET = "super-secret";
    process.env.CLOUDINARY_FOLDER_PREFIX = "cleancampus";

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          secure_url:
            "https://res.cloudinary.com/demo-cloud/image/upload/v1733000001/cleancampus/reports/u1-123.jpg",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    const result = await uploadImageAsset({
      bytes: SAMPLE_JPEG_BYTES,
      mimeType: "image/jpeg",
      folder: "reports",
      userId: "user/123",
      thumbBytes: SAMPLE_JPEG_BYTES,
      thumbMimeType: "image/jpeg",
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchSpy.mock.calls[0]!;
    expect(endpoint).toBe(
      "https://api.cloudinary.com/v1_1/demo-cloud/image/upload",
    );
    expect(init?.method).toBe("POST");

    const formData = init?.body as FormData;
    expect(formData.get("api_key")).toBe("123456");
    expect(formData.get("folder")).toBe("cleancampus/reports");
    const publicId = String(formData.get("public_id"));
    expect(publicId).toMatch(/^user123-\d+-[0-9a-f]{8}$/);
    const timestamp = String(formData.get("timestamp"));
    expect(formData.get("signature")).toBe(
      signCloudinaryParams(
        {
          folder: "cleancampus/reports",
          public_id: publicId,
          timestamp,
        },
        "super-secret",
      ),
    );

    expect(result).toEqual({
      url: "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto/v1733000001/cleancampus/reports/u1-123.jpg",
      thumbUrl:
        "https://res.cloudinary.com/demo-cloud/image/upload/c_fill,w_480,f_auto,q_auto/v1733000001/cleancampus/reports/u1-123.jpg",
    });
  });

  it("falls back to Prisma StoredAsset in production when Cloudinary and S3 are unset", async () => {
    process.env.VERCEL = "1";
    const upsertSpy = vi
      .spyOn(prisma.storedAsset, "upsert")
      .mockResolvedValueOnce({} as never);

    const result = await uploadImageAsset({
      bytes: SAMPLE_JPEG_BYTES,
      mimeType: "image/jpeg",
      folder: "avatars",
      userId: "user-9",
    });

    expect(upsertSpy).toHaveBeenCalledTimes(1);
    expect(result.url).toMatch(/^\/api\/uploads\/file\/avatars\/user-9\/.+\.jpg$/);
    expect(result.thumbUrl).toBe(result.url);
  });

  it("allows configured Cloudinary HTTPS URLs in resolveStoredImageBytes and blocks untrusted hosts", async () => {
    process.env.CLOUDINARY_CLOUD_NAME = "demo-cloud";

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(SAMPLE_JPEG_BYTES, {
        status: 200,
        headers: { "Content-Type": "image/jpeg" },
      }),
    );

    const resolved = await resolveStoredImageBytes(
      "https://res.cloudinary.com/demo-cloud/image/upload/f_auto,q_auto/v1/cleancampus/posts/test.jpg",
    );
    expect(resolved.mimeType).toBe("image/jpeg");
    expect(resolved.bytes).toEqual(SAMPLE_JPEG_BYTES);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    await expect(
      resolveStoredImageBytes(
        "https://res.cloudinary.com/other-cloud/image/upload/v1/cleancampus/posts/test.jpg",
      ),
    ).rejects.toBeInstanceOf(InvalidImageSourceError);

    await expect(
      resolveStoredImageBytes(
        "http://res.cloudinary.com/demo-cloud/image/upload/v1/cleancampus/posts/test.jpg",
      ),
    ).rejects.toBeInstanceOf(InvalidImageSourceError);

    await expect(
      resolveStoredImageBytes("https://evil.example/ssrf.jpg"),
    ).rejects.toBeInstanceOf(InvalidImageSourceError);

    await expect(
      resolveStoredImageBytes(
        "https://res.cloudinary.com/demo-cloud/image/upload/../other/test.jpg",
      ),
    ).rejects.toBeInstanceOf(InvalidImageSourceError);
  });
});
