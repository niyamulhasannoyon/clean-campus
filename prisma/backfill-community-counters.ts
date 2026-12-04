import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.$transaction(async (tx) => {
    const updatedLikes = await tx.$executeRaw`
      UPDATE "CleaningReport" cr
      SET "likeCount" = COALESCE(sub.cnt, 0)
      FROM (
        SELECT "postId", COUNT(*)::int AS cnt
        FROM "PostLike"
        GROUP BY "postId"
      ) sub
      WHERE cr.id = sub."postId" AND cr."likeCount" IS DISTINCT FROM sub.cnt;
    `;

    const resetZeroLikes = await tx.$executeRaw`
      UPDATE "CleaningReport" cr
      SET "likeCount" = 0
      WHERE cr."likeCount" <> 0
        AND NOT EXISTS (SELECT 1 FROM "PostLike" pl WHERE pl."postId" = cr.id);
    `;

    const updatedComments = await tx.$executeRaw`
      UPDATE "CleaningReport" cr
      SET "commentCount" = COALESCE(sub.cnt, 0)
      FROM (
        SELECT "postId", COUNT(*)::int AS cnt
        FROM "PostComment"
        WHERE status = 'VISIBLE'
        GROUP BY "postId"
      ) sub
      WHERE cr.id = sub."postId" AND cr."commentCount" IS DISTINCT FROM sub.cnt;
    `;

    const resetZeroComments = await tx.$executeRaw`
      UPDATE "CleaningReport" cr
      SET "commentCount" = 0
      WHERE cr."commentCount" <> 0
        AND NOT EXISTS (
          SELECT 1 FROM "PostComment" pc
          WHERE pc."postId" = cr.id AND pc.status = 'VISIBLE'
        );
    `;

    const updatedCommentLikes = await tx.$executeRaw`
      UPDATE "PostComment" pc
      SET "likeCount" = COALESCE(sub.cnt, 0)
      FROM (
        SELECT "commentId", COUNT(*)::int AS cnt
        FROM "CommentLike"
        GROUP BY "commentId"
      ) sub
      WHERE pc.id = sub."commentId" AND pc."likeCount" IS DISTINCT FROM sub.cnt;
    `;

    const resetZeroCommentLikes = await tx.$executeRaw`
      UPDATE "PostComment" pc
      SET "likeCount" = 0
      WHERE pc."likeCount" <> 0
        AND NOT EXISTS (SELECT 1 FROM "CommentLike" cl WHERE cl."commentId" = pc.id);
    `;

    return {
      updatedLikes,
      resetZeroLikes,
      updatedComments,
      resetZeroComments,
      updatedCommentLikes,
      resetZeroCommentLikes,
    };
  });

  console.log("Community counter backfill completed:", result);
}

main()
  .catch((error) => {
    console.error("Backfill error:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
