"use client";

import React, { useState, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Post } from "@/types";
import { api, safeLink } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { CommentSection } from "./CommentSection";
import { ConfirmModal } from "./ConfirmModal";
import { ReportModal } from "./ReportModal";
import { ShareModal } from "./ShareModal";
import { FormattedContent } from "./FormattedContent";
import { formatTwitterTimestamp } from "@/lib/date";
import {
  Heart,
  MessageCircle,
  Share2,
  MoreVertical,
  Trash2,
  Flag,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Landmark,
} from "lucide-react";
import { LinkedinIcon } from "@/components/icons/LinkedinIcon";

export function PostCard({
  post,
  onPostDeleted,
}: {
  post: Post;
  onPostDeleted?: (postId: number) => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [liked, setLiked] = useState(post.is_liked_by_me);
  const [likeCount, setLikeCount] = useState(post.like_count);
  const [commentCount, setCommentCount] = useState(post.comment_count);
  const [showComments, setShowComments] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isLiking, setIsLiking] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [isReported, setIsReported] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);

  const handleCommentCountChange = useCallback((count: number) => {
    setCommentCount(count);
  }, []);

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      router.push("/login");
      return;
    }
    if (isLiking) return;

    // Optimistic UI update
    const previousLiked = liked;
    const previousCount = likeCount;
    setLiked(!liked);
    setLikeCount(liked ? likeCount - 1 : likeCount + 1);
    setIsLiking(true);

    try {
      const res = await api.likes.toggle(post.id);
      setLiked(res.liked);
      setLikeCount(res.like_count);
    } catch {
      setLiked(previousLiked);
      setLikeCount(previousCount);
    } finally {
      setIsLiking(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setDeleting(true);
    try {
      await api.posts.deletePost(post.id);
      if (onPostDeleted) onPostDeleted(post.id);
      setShowDeleteModal(false);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to delete post");
    } finally {
      setDeleting(false);
    }
  };


  if (isReported) {
    return (
      <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4 text-center dark:border-slate-800 dark:bg-slate-900/60 animate-in fade-in">
        <p className="text-xs text-slate-500 font-medium">
          🚩 You reported this post. It has been removed from your feed and flagged for review.
        </p>
      </div>
    );
  }

  return (
    <article className="rounded-3xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#131B2E] overflow-hidden transition-all hover:border-slate-300 dark:hover:border-slate-700">
      {/* Header */}
      <div className="flex items-center justify-between p-4 pb-3 relative z-30">
        {post.club_id && post.club_name ? (
          <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
            <Link
              href={`/clubs/${post.club_slug}`}
              className="relative flex h-10 w-10 shrink-0 select-none items-center justify-center rounded-xl bg-violet-600 font-bold text-white overflow-hidden shadow-2xs border border-violet-200/80 dark:border-violet-800/80"
              onContextMenu={(e) => e.preventDefault()}
            >
              {post.club_logo ? (
                <Image
                  src={post.club_logo}
                  alt={post.club_name}
                  fill
                  sizes="40px"
                  className="object-cover"
                />
              ) : (
                post.club_name.charAt(0).toUpperCase()
              )}
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <Link
                  href={`/clubs/${post.club_slug}`}
                  className="font-bold text-xs sm:text-sm text-slate-900 hover:text-violet-600 dark:text-slate-100 dark:hover:text-violet-400 transition truncate"
                >
                  {post.club_name}
                </Link>

                <span
                  title="Official Campus Society"
                  className="shrink-0 inline-flex items-center gap-1 rounded-md bg-purple-50 dark:bg-purple-950/70 px-1.5 py-0.2 text-[10px] font-bold text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60"
                >
                  <Landmark className="h-3 w-3" />
                  <span>Society</span>
                </span>

                <span className="text-slate-300 dark:text-slate-700 text-xs">•</span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                  {formatTwitterTimestamp(post.created_at)}
                </span>
              </div>

              {/* Subtitle with @slug & Author Credit */}
              <div className="flex items-center gap-1 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 min-w-0 truncate">
                {post.club_slug && (
                  <Link
                    href={`/clubs/${post.club_slug}`}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 shrink-0 font-mono"
                  >
                    @{post.club_slug}
                  </Link>
                )}
                <span className="text-slate-300 dark:text-slate-600 shrink-0">•</span>
                <span className="shrink-0">by</span>
                <Link
                  href={`/profile/${post.author.username}`}
                  className="font-medium text-slate-700 dark:text-slate-300 hover:underline truncate"
                >
                  {post.author.full_name}
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
            <Link
              href={`/profile/${post.author.username}`}
              className="relative flex h-10 w-10 shrink-0 select-none items-center justify-center rounded-full bg-blue-600 font-bold text-white overflow-hidden shadow-2xs ring-1 ring-slate-200/80 dark:ring-slate-700/80"
              onContextMenu={(e) => e.preventDefault()}
            >
              {post.author.profile_picture ? (
                <Image
                  src={post.author.profile_picture}
                  alt={post.author.username}
                  fill
                  sizes="40px"
                  className="object-cover"
                />
              ) : (
                post.author.full_name.charAt(0).toUpperCase()
              )}
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <Link
                  href={`/profile/${post.author.username}`}
                  className="font-bold text-xs sm:text-sm text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400 transition truncate"
                >
                  {post.author.full_name}
                </Link>

                {/* Verified Student Badge */}
                {post.author.is_id_verified && (
                  <span
                    title="Verified Student ID"
                    className="inline-flex items-center text-emerald-600 dark:text-emerald-400"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </span>
                )}

                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  @{post.author.username}
                </span>

                {/* Academic Badge */}
                {post.author.is_alumni || post.author.year === "Alumni" ? (
                  <span className="rounded-md bg-blue-50/70 dark:bg-blue-950/50 px-1.5 py-0.2 text-[9px] font-semibold text-blue-600 dark:text-blue-400 border border-blue-200/50 dark:border-blue-900/50">
                    Alumni
                  </span>
                ) : post.author.year ? (
                  <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 text-[9px] font-medium text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                    {post.author.year}
                  </span>
                ) : null}

                {/* LinkedIn Networking Link */}
                {safeLink(post.author.linkedin_url, "linkedin.com") && (
                  <a
                    href={safeLink(post.author.linkedin_url, "linkedin.com")}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Connect on LinkedIn"
                    className="text-slate-400 hover:text-[#0077b5] transition"
                  >
                    <LinkedinIcon className="h-3.5 w-3.5" />
                  </a>
                )}

                <span className="text-slate-300 dark:text-slate-700 text-xs">•</span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                  {formatTwitterTimestamp(post.created_at)}
                </span>
              </div>

              {post.author.branch && (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                    {post.author.branch.replace(/\(.*?\)/g, "").trim()}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Post Options Menu */}
        {user && (
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setMenuOpen(!menuOpen);
              }}
              className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition"
              aria-label="Post options"
            >
              <MoreVertical className="h-4 w-4" />
            </button>
            {menuOpen && (
              <>
                {/* Backdrop overlay to safely dismiss menu without triggering card or photo clicks */}
                <div
                  className="fixed inset-0 z-30"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setMenuOpen(false);
                  }}
                  onContextMenu={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setMenuOpen(false);
                  }}
                />

                {/* Dropdown Menu */}
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                  }}
                  className="absolute right-0 mt-1 w-36 rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900 z-40 animate-in fade-in zoom-in-95 duration-100"
                >
                  {user.username === post.author.username ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setMenuOpen(false);
                        setShowDeleteModal(true);
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        setMenuOpen(false);
                        setShowReportModal(true);
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition cursor-pointer"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Report Post</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Content - Click to view post detail */}
      {post.content && (
        <div
          onClick={() => router.push(`/posts/${post.id}`)}
          className="px-4 pb-3 text-slate-800 dark:text-slate-200 text-sm cursor-pointer leading-relaxed"
        >
          <FormattedContent text={post.content} />
        </div>
      )}

      {/* Media Attachments - Compact 1:1 Aspect Ratio on Timeline, Navigates to Post Page on Click */}
      {post.media && post.media.length > 0 && (
        <div className="px-4 pb-3">
          {post.media.length === 1 ? (
            <div
              onClick={() => router.push(`/posts/${post.id}`)}
              onContextMenu={(e) => e.preventDefault()}
              className="relative w-full max-w-[420px] mx-auto aspect-square rounded-2xl overflow-hidden bg-slate-950/5 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center justify-center cursor-pointer group select-none shadow-xs"
            >
              {post.media[0].media_type === "video" ? (
                <video
                  src={post.media[0].cloudinary_url}
                  controls
                  className="w-full h-full object-cover rounded-2xl select-none"
                />
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.media[0].cloudinary_url}
                    alt="Post attachment"
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    className="w-full h-full object-cover rounded-2xl group-hover:scale-[1.02] transition duration-300 pointer-events-none select-none"
                  />
                  {/* Invisible Protective Shield Overlay */}
                  <div
                    className="absolute inset-0 z-10"
                    onContextMenu={(e) => e.preventDefault()}
                  />
                </>
              )}
            </div>
          ) : (
            <div
              onClick={() => router.push(`/posts/${post.id}`)}
              onContextMenu={(e) => e.preventDefault()}
              className="relative w-full max-w-[420px] mx-auto aspect-square rounded-2xl overflow-hidden bg-slate-950/5 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center justify-center cursor-pointer group select-none shadow-xs"
            >
              {post.media[activeMediaIndex].media_type === "video" ? (
                <video
                  src={post.media[activeMediaIndex].cloudinary_url}
                  controls
                  className="w-full h-full object-cover rounded-2xl select-none"
                />
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={post.media[activeMediaIndex].cloudinary_url}
                    alt={`Photo ${activeMediaIndex + 1}`}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    className="w-full h-full object-cover rounded-2xl group-hover:scale-[1.02] transition duration-300 pointer-events-none select-none"
                  />
                  {/* Invisible Protective Shield Overlay */}
                  <div
                    className="absolute inset-0 z-10"
                    onContextMenu={(e) => e.preventDefault()}
                  />
                </>
              )}

              {/* Photo Counter Badge */}
              <div className="absolute top-3 right-3 z-20 flex items-center gap-1 rounded-full bg-slate-950/70 px-2.5 py-1 text-white text-[11px] font-bold tracking-wide backdrop-blur-md pointer-events-none border border-white/10 shadow-sm">
                <span>{activeMediaIndex + 1}</span>
                <span className="text-white/60">/</span>
                <span>{post.media.length}</span>
              </div>

              {/* Previous Slide Arrow */}
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveMediaIndex((prev) => (prev > 0 ? prev - 1 : post.media.length - 1));
                }}
                aria-label="Previous image"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/60 text-white backdrop-blur-md border border-white/10 opacity-80 hover:opacity-100 hover:scale-105 active:scale-95 transition shadow-md"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              {/* Next Slide Arrow */}
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveMediaIndex((prev) => (prev < post.media.length - 1 ? prev + 1 : 0));
                }}
                aria-label="Next image"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/60 text-white backdrop-blur-md border border-white/10 opacity-80 hover:opacity-100 hover:scale-105 active:scale-95 transition shadow-md"
              >
                <ChevronRight className="h-5 w-5" />
              </button>

              {/* Indicator Dots */}
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 pointer-events-none">
                {post.media.map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      idx === activeMediaIndex
                        ? "w-5 bg-white shadow-sm"
                        : "w-1.5 bg-white/50"
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Footer / Action Counts & Twitter-style Timestamp */}
      <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500">
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleLike}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-semibold transition cursor-pointer select-none outline-hidden focus:outline-hidden ${
              liked
                ? "text-rose-600 dark:text-rose-500 bg-rose-50/70 dark:bg-rose-950/40"
                : "hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800/60 dark:hover:text-rose-400"
            }`}
          >
            <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
            <span>{likeCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowComments(!showComments)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-semibold transition cursor-pointer select-none outline-hidden focus:outline-hidden ${
              showComments
                ? "bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"
                : "hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800/60 dark:hover:text-blue-400"
            }`}
          >
            <MessageCircle className="h-4 w-4" />
            <span>{commentCount}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowShareModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-semibold hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800/60 dark:hover:text-blue-400 transition cursor-pointer select-none outline-hidden focus:outline-hidden"
            title="Share post"
          >
            <Share2 className="h-4 w-4" />
            <span>Share</span>
          </button>
        </div>

        {/* Twitter-style Timestamp in bottom right corner parallel to action buttons */}
        <Link
          href={`/posts/${post.id}`}
          title={new Date(post.created_at).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
          className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium transition"
        >
          {formatTwitterTimestamp(post.created_at)}
        </Link>
      </div>

      {/* Inline Comment Section Toggle */}
      {showComments && (
        <CommentSection
          postId={post.id}
          postAuthorUsername={post.author.username}
          onCommentCountChange={handleCommentCountChange}
        />
      )}

      {/* Share Post Modal */}
      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        post={post}
      />

      {/* Custom Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={showDeleteModal}
        title="Delete Post?"
        message="Are you sure you want to delete this post? This cannot be undone and any attached media will be permanently deleted."
        confirmText="Delete"
        isLoading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setShowDeleteModal(false)}
      />

      {/* Community Report Modal */}
      <ReportModal
        postId={post.id}
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        onReported={() => {
          setIsReported(true);
        }}
      />
    </article>
  );
}
