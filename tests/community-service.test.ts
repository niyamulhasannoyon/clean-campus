import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONTACT_LEAK_ERROR_MESSAGE,
  validateCommentContent,
} from "@/lib/community-moderation";
import { serializeFeedPost } from "@/lib/post-serializer";

const mockTx = vi.hoisted(() => ({
  cleaningReport: {
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    update: vi.fn(),
  },
  postLike: {
    deleteMany: vi.fn(),
    create: vi.fn(),
  },
  postSave: {
    deleteMany: vi.fn(),
    create: vi.fn(),
  },
  postComment: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  notification: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  adminAuditLog: {
    create: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) =>
      cb(mockTx),
    ),
    cleaningReport: mockTx.cleaningReport,
    postComment: mockTx.postComment,
  },
}));

import {
  CommunityServiceError,
  createPostComment,
  deletePostComment,
  editPostComment,
  togglePostLike,
} from "@/lib/community-service";

const memberViewer = {
  userId: "user-member-1",
  role: "MEMBER" as const,
  departmentOrHall: "CSE / Hall-1",
  isSuspended: false,
  commentBannedUntil: null,
};

const pendingStaffViewer = {
  userId: "user-staff-pending",
  role: "STAFF" as const,
  departmentOrHall: "Sanitation Team",
  isSuspended: false,
  commentBannedUntil: null,
};

describe("comment leak & profanity filter", () => {
  it("rejects Bangladesh phone numbers, Bengali digits, emails, URLs, and handles", () => {
    const leaks = [
      "Call me at 01712345678",
      "Number +880 1812-345678",
      "আমার নম্বর ০১৭১২৩৪৫৬৭৮",
      "Email me rahim.dhaka@gmail.com",
      "Visit https://wa.me/8801712345678",
      "Check fb.com/scrapbuyer",
      "DM me @rahim_scrap",
      "WhatsApp me for pickup",
    ];

    for (const text of leaks) {
      const res = validateCommentContent(text);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe("CONTACT_LEAK");
        expect(res.message).toBe(CONTACT_LEAK_ERROR_MESSAGE);
      }
    }
  });

  it("rejects profanity in English and Bengali", () => {
    const resEn = validateCommentContent("You are an asshole");
    expect(resEn.ok).toBe(false);
    if (!resEn.ok) expect(resEn.code).toBe("PROFANITY");

    const resBn = validateCommentContent("একদম হারামি লোক");
    expect(resBn.ok).toBe(false);
    if (!resBn.ok) expect(resBn.code).toBe("PROFANITY");
  });

  it("allows clean campus feedback comments", () => {
    const res1 = validateCommentContent(
      "Overflowing near AC-2 Room 204 corridor, please clear before afternoon classes.",
    );
    expect(res1.ok).toBe(true);

    const res2 = validateCommentContent("ডাস্টবিনটি দ্রুত পরিষ্কার করা দরকার।");
    expect(res2.ok).toBe(true);
  });
});

describe("like toggle idempotency & counter integrity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("likes a post, increments counter once, and handles concurrent P2002 idempotently", async () => {
    mockTx.cleaningReport.findUnique
      .mockResolvedValueOnce({
        id: "post-1",
        reporterId: "reporter-99",
        status: "OPEN",
        isHidden: false,
        likeCount: 4,
      })
      .mockResolvedValueOnce({
        id: "post-1",
        reporterId: "reporter-99",
        status: "OPEN",
        isHidden: false,
        likeCount: 5,
      });
    mockTx.cleaningReport.findUniqueOrThrow.mockResolvedValueOnce({
      likeCount: 5,
    });

    mockTx.postLike.deleteMany.mockResolvedValue({ count: 0 });
    mockTx.postLike.create
      .mockResolvedValueOnce({ id: "like-1" })
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError("Unique constraint", {
          code: "P2002",
          clientVersion: "6.19.3",
        }),
      );
    mockTx.cleaningReport.update.mockResolvedValueOnce({ likeCount: 5 });
    mockTx.notification.findFirst.mockResolvedValueOnce(null);
    mockTx.notification.create.mockResolvedValueOnce({ id: "notif-1" });

    const first = await togglePostLike({
      postId: "post-1",
      viewer: memberViewer,
    });
    expect(first).toEqual({ liked: true, likeCount: 5 });
    expect(mockTx.cleaningReport.update).toHaveBeenCalledTimes(1);

    // Concurrent duplicate request hitting P2002 returns liked: true without double incrementing
    const concurrent = await togglePostLike({
      postId: "post-1",
      viewer: memberViewer,
    });
    expect(concurrent).toEqual({ liked: true, likeCount: 5 });
    expect(mockTx.cleaningReport.update).toHaveBeenCalledTimes(1);
  });

  it("unlikes a post and clamps counter at >= 0", async () => {
    mockTx.cleaningReport.findUnique.mockResolvedValueOnce({
      id: "post-1",
      reporterId: "reporter-99",
      status: "OPEN",
      isHidden: false,
      likeCount: 0,
    });
    mockTx.postLike.deleteMany.mockResolvedValueOnce({ count: 1 });
    mockTx.cleaningReport.update.mockResolvedValueOnce({ likeCount: 0 });

    const res = await togglePostLike({
      postId: "post-1",
      viewer: memberViewer,
    });
    expect(res).toEqual({ liked: false, likeCount: 0 });
  });
});

describe("comment rules, counter integrity, and permission matrix", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows PENDING staff to comment and increments CleaningReport.commentCount", async () => {
    mockTx.cleaningReport.findUnique.mockResolvedValueOnce({
      id: "post-1",
      reporterId: "reporter-99",
      status: "OPEN",
      isHidden: false,
    });
    mockTx.postComment.findMany.mockResolvedValueOnce([]);
    mockTx.postComment.create.mockResolvedValueOnce({
      id: "c-1",
      postId: "post-1",
      authorId: pendingStaffViewer.userId,
      parentId: null,
      body: "On my way to clean this floor.",
      status: "VISIBLE",
      likeCount: 0,
      editedAt: null,
      createdAt: new Date(),
      author: {
        id: pendingStaffViewer.userId,
        fullName: "Kamal Hasan",
        role: "STAFF",
        staffProfile: { employeeCode: "CLN-12", verificationStatus: "PENDING" },
      },
    });
    mockTx.cleaningReport.update.mockResolvedValueOnce({ commentCount: 1 });
    mockTx.notification.create.mockResolvedValueOnce({ id: "notif-c1" });

    const res = await createPostComment({
      postId: "post-1",
      viewer: pendingStaffViewer,
      body: "On my way to clean this floor.",
    });

    expect(res.commentCount).toBe(1);
    expect(res.comment.author.displayName).toBe("Kamal H.");
    expect(res.comment.author.isApprovedStaff).toBe(false);
  });

  it("enforces 1-level reply depth and collapses duplicate spam", async () => {
    mockTx.cleaningReport.findUnique.mockResolvedValueOnce({
      id: "post-1",
      reporterId: "reporter-99",
      status: "OPEN",
      isHidden: false,
    });
    mockTx.postComment.findUnique.mockResolvedValueOnce({
      id: "reply-1",
      postId: "post-1",
      parentId: "top-1",
      authorId: "other-user",
      status: "VISIBLE",
    });

    await expect(
      createPostComment({
        postId: "post-1",
        viewer: memberViewer,
        body: "Nested reply",
        parentId: "reply-1",
      }),
    ).rejects.toThrowError(/one level/i);

    mockTx.cleaningReport.findUnique.mockResolvedValueOnce({
      id: "post-1",
      reporterId: "reporter-99",
      status: "OPEN",
      isHidden: false,
    });
    mockTx.postComment.findMany.mockResolvedValueOnce([
      { body: "Same text twice" },
    ]);

    await expect(
      createPostComment({
        postId: "post-1",
        viewer: memberViewer,
        body: "Same text twice",
      }),
    ).rejects.toThrowError(/already posted/i);
  });

  it("enforces 10-minute edit window and report-owner delete permission", async () => {
    mockTx.postComment.findUnique.mockResolvedValueOnce({
      id: "c-old",
      postId: "post-1",
      authorId: memberViewer.userId,
      status: "VISIBLE",
      createdAt: new Date(Date.now() - 11 * 60 * 1000),
      post: { reporterId: "reporter-99" },
    });

    await expect(
      editPostComment({
        commentId: "c-old",
        viewer: memberViewer,
        body: "Edited too late",
      }),
    ).rejects.toThrowError(/10 minutes/i);

    // Report owner deletes someone else's comment + 2 child replies -> commentCount decrements by 3
    mockTx.postComment.findUnique.mockResolvedValueOnce({
      id: "c-top",
      postId: "post-1",
      authorId: "other-author",
      status: "VISIBLE",
      post: { reporterId: memberViewer.userId, commentCount: 5 },
    });
    mockTx.postComment.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 2 });
    mockTx.cleaningReport.update.mockResolvedValueOnce({ commentCount: 2 });

    const del = await deletePostComment({
      commentId: "c-top",
      viewer: memberViewer,
    });
    expect(del.commentCount).toBe(2);
  });

  it("blocks suspended users (read-only) and comment-banned users", async () => {
    const suspended = { ...memberViewer, isSuspended: true };
    await expect(
      togglePostLike({ postId: "post-1", viewer: suspended }),
    ).rejects.toBeInstanceOf(CommunityServiceError);

    const banned = {
      ...memberViewer,
      commentBannedUntil: new Date(Date.now() + 60 * 60 * 1000),
    };
    await expect(
      createPostComment({ postId: "post-1", viewer: banned, body: "Hello" }),
    ).rejects.toThrowError(/restricted/i);
  });
});

describe("privacy-safe feed serializer", () => {
  it("strips phone/email PII while keeping campus building zone, floor & before/after photos", () => {
    const now = new Date();
    const dto = serializeFeedPost(
      {
        id: "post-1",
        reporterId: "reporter-1",
        zoneId: "zone-ac1",
        zone: {
          id: "zone-ac1",
          code: "AC-1",
          nameEn: "Academic Building 1",
          nameBn: "একাডেমিক ভবন ১",
          type: "ACADEMIC",
          isActive: true,
          sortOrder: 1,
        },
        floor: "3rd Floor",
        spotDetail: "Near Room 304 corridor",
        category: "PLASTIC_BOTTLES",
        urgency: "URGENT",
        title: "Plastic bottles overflowing bin",
        description: "Bin near Room 304 needs urgent emptying.",
        beforePhotos: ["/uploads/a.jpg"],
        afterPhotos: ["/uploads/b.jpg"],
        assignedStaffId: "staff-1",
        assignedStaff: {
          id: "staff-1",
          fullName: "Kamal Uddin",
        },
        acceptedAt: now,
        completionNote: "Bin emptied and cleaned",
        completedAt: now,
        reopenReason: null,
        status: "COMPLETED",
        likeCount: 3,
        commentCount: 1,
        createdAt: now,
        updatedAt: now,
        reporter: {
          id: "reporter-1",
          fullName: "Farhana Rahman",
          avatarUrl: null,
          departmentOrHall: "CSE / Hall-1",
          ratingAvg: 4.8,
          ratingCount: 12,
        },
        likes: [],
        saves: [{ id: "save-1" }],
      },
      pendingStaffViewer,
    );

    const json = JSON.stringify(dto);
    expect(dto.reporter.displayName).toBe("Farhana R.");
    expect(dto.zone.code).toBe("AC-1");
    expect(dto.floor).toBe("3rd Floor");
    expect(dto.afterPhotos).toEqual(["/uploads/b.jpg"]);
    expect(dto.assignedStaffName).toBe("Kamal U.");
    expect(dto.viewerHasSaved).toBe(true);
    expect(json).not.toContain("phone");
    expect(json).not.toContain("email");
  });
});
