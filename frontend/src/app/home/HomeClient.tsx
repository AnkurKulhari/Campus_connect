"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Avatar } from "@/components/Navbar";
import { ProfileRail } from "@/components/ProfileRail";
import { TrendingTopicsCard } from "@/components/TrendingTopicsCard";
import { Post, UserProfile } from "@/types";
import { api } from "@/lib/api";
import { PostCard } from "@/components/PostCard";
import { CreatePostBox } from "@/components/CreatePostBox";
import { Loader2 } from "lucide-react";

const CAMPUS_PILLS = [
  { id: "all", label: "All" },
  { id: "cse", label: "CSE & IT", tag: "cse" },
  { id: "ece", label: "ECE", tag: "ece" },
  { id: "me_ce", label: "ME & Civil", tag: "mechanical" },
  { id: "placements", label: "Placements", tag: "placements" },
  { id: "hackathon", label: "Hackathons", tag: "hackathon" },
];

function HomeFeedContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tagParam = searchParams.get("tag");

  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"campus" | "following">("campus");
  const [posts, setPosts] = useState<Post[]>([]);
  const [suggestions, setSuggestions] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const feedRequest = useRef(0);
  const fetchPosts = useCallback((pageNum: number) => {
    const request = ++feedRequest.current;
    const feed = activeTab === "following"
      ? api.posts.getFollowingFeed(pageNum, 15)
      : api.posts.getFeed(pageNum, 15, tagParam || undefined);
    feed.then((data) => {
      if (request !== feedRequest.current) return;
      setPosts((prev) => pageNum === 1 ? data.posts : [...prev, ...data.posts]);
      setHasNext(data.has_next);
      setPage(pageNum);
    }).catch((error) => {
      console.warn("Feed unavailable", error);
    }).finally(() => {
      if (request === feedRequest.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    });
  }, [activeTab, tagParam]);

  useEffect(() => {
    fetchPosts(1);
  }, [fetchPosts]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api.users.getSuggestions(5).then(data => {
      if (active) setSuggestions(data);
    }).catch(error => console.warn("Follow suggestions unavailable", error));
    return () => { active = false; };
  }, [user]);

  const handlePostCreated = (newPost: Post) => {
    setPosts((prev) => [newPost, ...prev.filter((p) => p.id !== newPost.id)]);
  };

  const handlePostDeleted = (postId: number) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const handleSuggestionFollow = async (targetUsername: string) => {
    try {
      const res = await api.users.toggleFollow(targetUsername);
      setSuggestions((prev) =>
        prev.map((s) =>
          s.username === targetUsername
            ? { ...s, is_following: res.is_following }
            : s
        )
      );
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to toggle follow");
    }
  };

  if (!user) return null;
  return (
    <div className="dashboard">
      <ProfileRail />
      <section className="timeline">
        <div className="feed-head">
          <h1>Feed</h1>
          <div className="switcher" aria-label="Feed options">
            <button aria-pressed={activeTab === "campus"} onClick={() => setActiveTab("campus")}>For you</button>
            <button aria-pressed={activeTab === "following"} onClick={() => { setActiveTab("following"); router.replace("/home"); }}>Following</button>
          </div>
        </div>
        {activeTab === "campus" && (
          <nav className="topics" aria-label="Filter by topic">
            {CAMPUS_PILLS.map(({ id, tag, label }) => (
              <Link key={id} href={tag ? "/home?tag=" + tag : "/home"} aria-current={(tag ?? null) === tagParam ? "page" : undefined}>{label}</Link>
            ))}
          </nav>
        )}
        {tagParam ? <Link href="/home" className="filter">#{tagParam} ×</Link> : <CreatePostBox onPostCreated={handlePostCreated} />}
        {loading ? <Loader2 className="animate-spin mx-auto" aria-label="Loading posts"/> : !posts.length ?
          <div className="panel empty">
            <h2>{tagParam ? "No posts with this tag yet" : activeTab === "following" ? "Nothing from your follows yet" : "No posts yet"}</h2>
            {activeTab === "following" ? <Link href="/search">Find people to follow</Link> :
              <p>{tagParam ? "Try another topic." : "Share something to get things started."}</p>}
          </div>
          : posts.map(post => <PostCard key={post.id} post={post} onPostDeleted={handlePostDeleted}/>)}
        {hasNext && <button className="press paper self-center" disabled={loadingMore} onClick={() => { setLoadingMore(true); fetchPosts(page + 1); }}>
          {loadingMore ? "Loading…" : "Load more"}
        </button>}
      </section>
      <aside className="discover">
        {suggestions.length > 0 && <section className="panel">
          <div className="section-title"><h2>People to follow</h2><Link href="/search">All</Link></div>
          {suggestions.map(person => <div className="peer" key={person.username}>
            <Link href={"/profile/" + person.username}><Avatar person={person}/><span>{person.full_name}<small>@{person.username}</small></span></Link>
            <button aria-pressed={person.is_following} onClick={() => handleSuggestionFollow(person.username)}>{person.is_following ? "Following" : "Follow"}</button>
          </div>)}
        </section>}
        <TrendingTopicsCard onSelect={() => setActiveTab("campus")} />
        <Link className="club-link" href="/clubs">Explore clubs <span aria-hidden>↗</span></Link>
      </aside>
    </div>
  );
}

export default function HomeClient() {
  return (
    <>
      <Suspense
        fallback={
          <div className="flex justify-center py-20 text-slate-400">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          </div>
        }
      >
        <HomeFeedContent />
      </Suspense>
    </>
  );
}
