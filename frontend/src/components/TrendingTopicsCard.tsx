"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { TrendingTopic } from "@/types";

export function TrendingTopicsCard({ onSelect }: { onSelect?: () => void }) {
  const [topics, setTopics] = useState<TrendingTopic[]>([]);

  useEffect(() => {
    let active = true;
    api.posts.getTrendingTopics(6).then(data => {
      if (active) setTopics(data.filter(topic => topic.post_count > 0));
    }).catch(error => console.warn("Trending topics unavailable", error));
    return () => { active = false; };
  }, []);

  if (!topics.length) return null;
  return (
    <section className="panel">
      <h2>Trending</h2>
      {topics.map(topic => <Link className="trend" key={topic.tag} href={"/home?tag=" + encodeURIComponent(topic.tag)} onClick={onSelect}>
        <span className="truncate">#{topic.tag}</span><small className="shrink-0">{topic.post_count} {topic.post_count === 1 ? "post" : "posts"}</small>
      </Link>)}
    </section>
  );
}
