"use client";

import React, { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Post, ClubManageable } from "@/types";
import { checkImageSafety } from "@/lib/nsfw";
import { compressImage } from "@/lib/imageCompressor";
import {
  Image as ImageIcon,
  X,
  Loader2,
  Sparkles,
  GraduationCap,
  Check,
  AlertCircle,
  Tag,
  Landmark,
  ChevronDown,
} from "lucide-react";

const POPULAR_TAGS = [
  "#Hackathon",
  "#Placements",
  "#Notes",
  "#Events",
  "#Projects",
  "#Society",
];

export function CreatePostBox({
  onPostCreated,
  fixedClub,
}: {
  onPostCreated?: (post: Post) => void;
  fixedClub?: ClubManageable;
}) {
  const { user } = useAuth();
  const [content, setContent] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Club identity switcher states
  const [manageableClubs, setManageableClubs] = useState<ClubManageable[]>([]);
  const submission = useRef<{ content: string; files: File[]; club?: number; id: string } | null>(null);
  const [chosenClub, setSelectedClub] = useState<ClubManageable | null>(null);
  const selectedClub = fixedClub ?? chosenClub;
  const [showIdentityMenu, setShowIdentityMenu] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSubmitTimeRef = useRef<number>(0);

  useEffect(() => {
    if (fixedClub) return;
    if (!user || !user.is_id_verified) return;
    api.clubs
      .getMyManageable()
      .then((clubs) => setManageableClubs(clubs))
      .catch((err) => console.warn("Cannot load club identities", err));
  }, [user, fixedClub]);

  if (!user) return null;

  if (user.is_alumni || user.year === "Alumni") {
    return (
      <div className="rounded-3xl border border-blue-100 bg-blue-50/50 p-4 dark:border-blue-900/40 dark:bg-[#131B2E] shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Alumni Circle Mode</span>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                Read-Only
              </span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              Welcome back, graduate! As an alumnus, your account has browse and networking access. Publishing new posts is reserved for currently enrolled students.
            </p>
          </div>
          <a
            href="/alumni"
            className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition shadow-xs"
          >
            Alumni Circle →
          </a>
        </div>
      </div>
    );
  }

  // Check whether tag is present in content
  const isTagActive = (tag: string) => {
    const escapedTag = tag.replace("#", "");
    const regex = new RegExp(`(^|\\s)#${escapedTag}\\b`, "i");
    return regex.test(content);
  };

  // Toggle tag on or off in the textarea
  const handleTagToggle = (tag: string) => {
    const escapedTag = tag.replace("#", "");
    const regex = new RegExp(`(^|\\s)#${escapedTag}\\b`, "i");

    if (regex.test(content)) {
      // Remove tag
      const updated = content
        .replace(regex, " ")
        .replace(/\s{2,}/g, " ")
        .trim();
      setContent(updated);
    } else {
      // Append tag
      const updated = content.trim() ? `${content.trim()} ${tag}` : tag;
      setContent(updated);
    }

    if (error) setError(null);
    textareaRef.current?.focus();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;

    const selectedFiles = Array.from(e.target.files);
    if (files.length + selectedFiles.length > 5) {
      setError("You can attach up to 5 files per post.");
      return;
    }

    // Process and compress images client-side before upload to prevent timeouts
    const processedFiles: File[] = [];
    for (const f of selectedFiles) {
      if (f.type.startsWith("image/")) {
        const compressed = await compressImage(f);
        // Pre-flight NSFW check using client-side NSFWJS
        const safety = await checkImageSafety(compressed);
        if (safety.isExplicit) {
          setError(
            safety.reason ||
              `Photo '${f.name}' was rejected by CampusConnect safety filters.`
          );
          if (fileInputRef.current) fileInputRef.current.value = "";
          return;
        }
        processedFiles.push(compressed);
      } else {
        processedFiles.push(f);
      }
    }

    const newFiles = [...files, ...processedFiles];
    setFiles(newFiles);

    // Generate previews
    const newPreviews = processedFiles.map((file) => URL.createObjectURL(file));
    setPreviews((prev) => [...prev, ...newPreviews]);
  };

  const removeFile = (index: number) => {
    URL.revokeObjectURL(previews[index]);
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setPreviews((prev) => prev.filter((_, i) => i !== index));
  };

  // Check if content consists ONLY of hashtags
  const textWithoutTags = content.replace(/#\w+/g, "").trim();
  const hasOnlyTags = content.trim().length > 0 && textWithoutTags.length === 0;
  const isPostEmpty = !content.trim() && files.length === 0;
  const isInvalidHashtagOnly = hasOnlyTags && files.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPostEmpty) return;

    const now = Date.now();
    if (isSubmitting || now - lastSubmitTimeRef.current < 3000) return;
    lastSubmitTimeRef.current = now;

    if (isInvalidHashtagOnly) {
      setError("Please add a question or description — posts cannot consist only of hashtags.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const previous = submission.current;
      if (!previous || previous.content !== content || previous.files !== files || previous.club !== selectedClub?.id) {
        submission.current = { content, files, club: selectedClub?.id, id: crypto.randomUUID() };
      }
      const newPost = await api.posts.create(
        content.trim() || null,
        files,
        selectedClub?.id ?? null,
        submission.current!.id
      );
      submission.current = null;
      setContent("");
      setFiles([]);
      previews.forEach((p) => URL.revokeObjectURL(p));
      setPreviews([]);
      if (onPostCreated) onPostCreated(newPost);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to publish post.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-slate-800 dark:bg-[#131B2E] transition">
      <form onSubmit={handleSubmit}>
        {/* Fixed Society Indicator (when inside club page) */}
        {fixedClub ? (
          <div className="relative mb-3.5 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Publishing as:
              </span>
              <div className="inline-flex items-center gap-2 rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800 px-3 py-1.5 text-xs font-bold text-violet-800 dark:text-violet-200 shadow-2xs">
                <div className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[9px] text-white font-bold overflow-hidden">
                  {fixedClub.logo_url ? (
                    <Image
                      src={fixedClub.logo_url}
                      alt={fixedClub.name}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <Landmark className="h-2.5 w-2.5 text-white" />
                  )}
                </div>
                <span>{fixedClub.name}</span>
                <span className="text-[10px] font-semibold text-violet-500 dark:text-violet-400 font-mono">
                  @{fixedClub.slug}
                </span>
              </div>
            </div>
          </div>
        ) : manageableClubs.length > 0 ? (
          <div className="relative mb-3.5 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Publishing as:
              </span>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowIdentityMenu(!showIdentityMenu)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition shadow-2xs cursor-pointer"
                >
                  <div className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[9px] text-white font-bold overflow-hidden">
                    {selectedClub ? (
                      selectedClub.logo_url ? (
                        <Image
                          src={selectedClub.logo_url}
                          alt={selectedClub.name}
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <Landmark className="h-2.5 w-2.5 text-white" />
                      )
                    ) : user.profile_picture ? (
                      <Image
                        src={user.profile_picture}
                        alt={user.full_name}
                        fill
                        className="object-cover"
                      />
                    ) : (
                      user.full_name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <span>
                    {selectedClub ? selectedClub.name : `${user.full_name} (Personal)`}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {showIdentityMenu && (
                  <div className="absolute right-0 top-full mt-1.5 z-30 w-72 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131B2E] p-1.5 shadow-xl animate-in fade-in duration-100">
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Switch Author Identity
                    </div>

                    {/* Personal Profile Option */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClub(null);
                        setShowIdentityMenu(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                        selectedClub === null
                          ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-bold"
                          : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <div className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] text-white font-bold overflow-hidden">
                          {user.profile_picture ? (
                            <Image
                              src={user.profile_picture}
                              alt={user.full_name}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            user.full_name.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="truncate">
                          <p className="truncate font-bold">{user.full_name}</p>
                          <p className="text-[10px] text-slate-400 font-normal">Personal Student Profile</p>
                        </div>
                      </div>
                      {selectedClub === null && <Check className="h-4 w-4 text-blue-600 shrink-0" />}
                    </button>

                    {/* Manageable Clubs */}
                    {manageableClubs.map((c) => {
                      const isSelected = selectedClub?.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedClub(c);
                            setShowIdentityMenu(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition mt-0.5 cursor-pointer ${
                            isSelected
                              ? "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300 font-bold"
                              : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <div className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-[10px] text-white font-bold overflow-hidden">
                              {c.logo_url ? (
                                <Image
                                  src={c.logo_url}
                                  alt={c.name}
                                  fill
                                  className="object-cover"
                                />
                              ) : (
                                <Landmark className="h-3 w-3 text-white" />
                              )}
                            </div>
                            <div className="truncate">
                              <p className="truncate font-bold">{c.name}</p>
                              <p className="text-[10px] text-slate-400 font-normal">@{c.slug} • {c.role.replace("_", " ")}</p>
                            </div>
                          </div>
                          {isSelected && <Check className="h-4 w-4 text-violet-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex gap-3.5">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 font-bold text-white overflow-hidden shadow-xs">
            {selectedClub ? (
              selectedClub.logo_url ? (
                <Image
                  src={selectedClub.logo_url}
                  alt={selectedClub.name}
                  fill
                  sizes="44px"
                  className="object-cover"
                />
              ) : (
                <Landmark className="h-5 w-5 text-white" />
              )
            ) : user.profile_picture ? (
              <Image
                src={user.profile_picture}
                alt={user.full_name}
                fill
                sizes="44px"
                className="object-cover"
              />
            ) : (
              user.full_name.charAt(0).toUpperCase()
            )}
          </div>

          <div className="flex-1">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/60 p-3 shadow-2xs">
              <textarea
                ref={textareaRef}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (error) setError(null);
                }}
                placeholder={
                  selectedClub
                    ? `Share updates, event announcements, or achievements for ${selectedClub.name}...`
                    : "What's happening on campus? Share projects, ask seniors, or announce events..."
                }
                rows={3}
                maxLength={1000}
                className="w-full resize-none border-0 bg-transparent p-0 text-sm text-slate-900 placeholder-slate-400 focus:ring-0 focus:outline-none dark:text-white dark:placeholder-slate-500"
              />

              {/* Quick Topic Tags Helper - Interactive Toggles */}
              <div className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-slate-800">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                    <Tag className="h-3 w-3" />
                    <span>Topics:</span>
                  </span>
                  {POPULAR_TAGS.map((tag) => {
                    const active = isTagActive(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleTagToggle(tag)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition cursor-pointer select-none ${
                          active
                            ? "bg-blue-600 text-white shadow-xs font-semibold"
                            : "bg-slate-200/70 text-slate-700 hover:bg-slate-300/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Validation Notice: Post cannot consist solely of hashtags */}
                {isInvalidHashtagOnly && (
                  <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 px-2.5 py-1 text-[11px] text-amber-700 dark:text-amber-300 animate-in fade-in duration-150">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      Please add a message, question, or media — posts cannot consist only of hashtags.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Image Preview Grid */}
            {previews.length > 0 && (
              <div className="mt-3 grid grid-cols-3 sm:grid-cols-5 gap-2">
                {previews.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800"
                  >
                    <Image
                      src={src}
                      alt="Upload preview"
                      fill
                      className="object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-white hover:bg-black transition"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 p-2 text-xs text-rose-600 dark:text-rose-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Action Bar */}
            <div className="mt-3 flex items-center justify-between pt-1">
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={files.length >= 5 || isSubmitting}
                  className="flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 transition disabled:opacity-40"
                >
                  <ImageIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Media ({files.length}/5)</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-[11px] text-slate-400">
                  {content.length}/1000
                </span>
                <button
                  type="submit"
                  disabled={isPostEmpty || isInvalidHashtagOnly || isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 hover:bg-blue-700 px-6 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Posting...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Post</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
