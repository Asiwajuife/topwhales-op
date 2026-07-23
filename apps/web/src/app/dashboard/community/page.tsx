"use client";

import { useEffect, useState } from "react";
import { Heart, MessageCircle, Send, Trash2 } from "lucide-react";
import { api, CommunityPost, CommunityComment, getCurrentUserId } from "@/lib/api";
import { Card, Skeleton, FOCUS_RING } from "@/components/ui";

type Tab = "feed" | "chat";

export default function CommunityPage() {
  const [tab, setTab] = useState<Tab>("feed");

  return (
    <div className="p-8 max-w-3xl animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Community</h1>
          <p className="text-xs text-gray-500 mt-1">Shared across every workspace — say hi.</p>
        </div>
        <div className="flex gap-2">
          <TabButton active={tab === "feed"} onClick={() => setTab("feed")}>
            Feed
          </TabButton>
          <TabButton active={tab === "chat"} onClick={() => setTab("chat")}>
            Chat
          </TabButton>
        </div>
      </div>

      {tab === "feed" ? <Feed /> : <ChatComingSoon />}
    </div>
  );
}

function Feed() {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const currentUserId = getCurrentUserId();

  function load() {
    setLoading(true);
    api.community
      .listPosts()
      .then((page) => setPosts(page.items))
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function submitPost() {
    const body = draft.trim();
    if (!body) return;
    setPosting(true);
    setError(null);
    try {
      const post = await api.community.createPost(body);
      setPosts((prev) => [{ ...post, _count: { comments: 0, likes: 0 }, likedByMe: false }, ...prev]);
      setDraft("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPosting(false);
    }
  }

  async function toggleLike(post: CommunityPost) {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? { ...p, likedByMe: !p.likedByMe, _count: { ...p._count, likes: p._count.likes + (p.likedByMe ? -1 : 1) } }
          : p,
      ),
    );
    try {
      if (post.likedByMe) await api.community.unlikePost(post.id);
      else await api.community.likePost(post.id);
    } catch {
      load();
    }
  }

  async function deletePost(id: string) {
    if (!confirm("Delete this post? This cannot be undone.")) return;
    await api.community.deletePost(id);
    setPosts((prev) => prev.filter((p) => p.id !== id));
  }

  return (
    <div>
      <Card className="p-4 mb-6">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Share something with the community..."
          rows={3}
          maxLength={2000}
          className={`w-full resize-none rounded-lg border border-gray-200 p-3 text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 ${FOCUS_RING}`}
        />
        <div className="flex justify-end mt-2">
          <button
            onClick={submitPost}
            disabled={posting || !draft.trim()}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
          >
            <Send size={13} /> Post
          </button>
        </div>
      </Card>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

      <div className="grid gap-3">
        {loading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[110px]" />)}
        {!loading && posts.length === 0 && (
          <p className="text-sm text-gray-500">No posts yet — be the first to say something.</p>
        )}
        {!loading &&
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              isOwn={post.author.id === currentUserId}
              currentUserId={currentUserId}
              onToggleLike={() => toggleLike(post)}
              onDelete={() => deletePost(post.id)}
            />
          ))}
      </div>
    </div>
  );
}

function PostCard({
  post,
  isOwn,
  currentUserId,
  onToggleLike,
  onDelete,
}: {
  post: CommunityPost;
  isOwn: boolean;
  currentUserId: string | null;
  onToggleLike: () => void;
  onDelete: () => void;
}) {
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [loadedComments, setLoadedComments] = useState(false);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentCount, setCommentCount] = useState(post._count.comments);

  async function toggleComments() {
    const next = !showComments;
    setShowComments(next);
    if (next && !loadedComments) {
      setLoadingComments(true);
      try {
        const page = await api.community.listComments(post.id);
        setComments(page.items);
        setLoadedComments(true);
      } finally {
        setLoadingComments(false);
      }
    }
  }

  async function submitComment() {
    const body = commentDraft.trim();
    if (!body) return;
    const comment = await api.community.createComment(post.id, body);
    setComments((prev) => [...prev, comment]);
    setCommentDraft("");
    setCommentCount((c) => c + 1);
  }

  async function deleteComment(id: string) {
    await api.community.deleteComment(id);
    setComments((prev) => prev.filter((c) => c.id !== id));
    setCommentCount((c) => c - 1);
  }

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <Avatar name={post.author.name} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-900">{post.author.name}</span>
            <span className="text-xs text-gray-400">{formatRelativeTime(post.createdAt)}</span>
          </div>
          <p className="text-sm text-gray-800 mt-1 whitespace-pre-wrap break-words">{post.body}</p>

          <div className="flex items-center gap-2 mt-3">
            <PillButton active={post.likedByMe} icon={Heart} onClick={onToggleLike}>
              {post._count.likes > 0 ? post._count.likes : ""} Like
            </PillButton>
            <PillButton active={showComments} icon={MessageCircle} onClick={toggleComments}>
              {commentCount > 0 ? commentCount : ""} Comment
            </PillButton>
            {isOwn && (
              <button
                onClick={onDelete}
                className={`ml-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-gray-400 hover:text-red-600 transition-colors duration-150 cursor-pointer ${FOCUS_RING}`}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>

          {showComments && (
            <div className="mt-3 pl-3 border-l-2 border-gray-100 space-y-3">
              {loadingComments && <Skeleton className="h-10" />}
              {!loadingComments &&
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2">
                    <Avatar name={c.author.name} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-900">{c.author.name}</span>
                        <span className="text-[11px] text-gray-400">{formatRelativeTime(c.createdAt)}</span>
                      </div>
                      <p className="text-xs text-gray-700 whitespace-pre-wrap break-words">{c.body}</p>
                    </div>
                    {c.author.id === currentUserId && (
                      <button
                        onClick={() => deleteComment(c.id)}
                        className={`text-gray-300 hover:text-red-600 cursor-pointer ${FOCUS_RING}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
              <div className="flex items-center gap-2">
                <input
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submitComment();
                  }}
                  placeholder="Write a comment..."
                  maxLength={1000}
                  className={`flex-1 rounded-full border border-gray-200 px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 ${FOCUS_RING}`}
                />
                <button
                  onClick={submitComment}
                  disabled={!commentDraft.trim()}
                  className={`rounded-full p-1.5 bg-brand-600 text-white disabled:opacity-50 cursor-pointer ${FOCUS_RING}`}
                >
                  <Send size={12} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function ChatComingSoon() {
  return (
    <Card className="p-10 text-center">
      <p className="text-sm text-gray-500">Real-time chat is coming soon.</p>
    </Card>
  );
}

function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const dims = size === "sm" ? "w-6 h-6 text-[10px]" : "w-8 h-8 text-sm";
  return (
    <div className={`${dims} rounded-full bg-brand-600 text-white font-semibold flex items-center justify-center shrink-0`}>
      {name[0]?.toUpperCase() ?? "?"}
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`text-xs px-3 py-1.5 rounded-full border transition-colors duration-150 cursor-pointer ${FOCUS_RING} ${
        active ? "bg-brand-600/15 border-brand-600/40 text-brand-700" : "border-gray-200 text-gray-600 hover:text-gray-900"
      }`}
    >
      {children}
    </button>
  );
}

function PillButton({
  active,
  icon: Icon,
  onClick,
  children,
}: {
  active: boolean;
  icon: any;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs border transition-colors duration-150 cursor-pointer ${FOCUS_RING} ${
        active ? "bg-brand-600/15 border-brand-600/40 text-brand-700" : "border-gray-200 text-gray-600 hover:text-gray-900"
      }`}
    >
      <Icon size={13} />
      {children}
    </button>
  );
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.round(diffMin / 60);
  if (diffHour < 24) return `${diffHour}h ago`;
  const diffDay = Math.round(diffHour / 24);
  return `${diffDay}d ago`;
}
