import { CommunityPostDetailView } from "@/components/community/CommunityPostDetailView";

export default async function CommunityPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CommunityPostDetailView postId={id} />;
}
