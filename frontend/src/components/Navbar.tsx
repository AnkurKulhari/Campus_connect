"use client";

import React, { useEffect, useState, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { UserProfile } from "@/types";
import { Bell, MessageCircle, Search } from "lucide-react";
import { api } from "@/lib/api";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

export function Avatar({ person }: { person: { full_name: string; profile_picture?: string | null } }) {
  return <span className="avatar">
    {person.profile_picture ? <Image src={person.profile_picture} alt="" fill sizes="72px" className="object-cover" /> : person.full_name.slice(0,1).toUpperCase()}
  </span>;
}

export function Navbar() {
  const { user, logout, unreadMsgs: unreadMsgsCount, unreadNotifs: unreadCount } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserProfile[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Live search preview
  useEffect(() => {
    if (!user || !searchFocused || searchQuery.trim().length < 2) {
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await api.users.search(searchQuery.trim(), "all", "All", 1, 4);
        setSearchResults(res.users);
      } catch (error) {
        console.warn("People search unavailable", error);
        setSearchResults([]);
      } finally {
        setIsSearching(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchQuery, searchFocused, user]);

  // Close search on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menu.current && !menu.current.contains(e.target as Node)) menu.current.open = false;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchFocused(false);
    router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  if (!user || ["/", "/login", "/register", "/forgot-password"].includes(pathname)) return null;

  return (
    <header className="topbar">
      <div className="toolbar">
        <Brand href="/home" />
        <div className="people-search" ref={searchContainerRef}>
          <form onSubmit={handleSearchSubmit} role="search">
            <Search size={18} />
            <input type="search" placeholder="Search people" aria-label="Search people" value={searchQuery}
              onFocus={() => setSearchFocused(true)} onKeyDown={e => { if (e.key === "Escape") setSearchFocused(false); }}
              onChange={e => setSearchQuery(e.target.value)} />
          </form>
          {searchFocused && searchQuery.trim().length >= 2 && (
            <div className="flyout" onClick={() => setSearchFocused(false)}>
              {isSearching ? <span>Searching…</span> : searchResults.map(person => (
                <Link key={person.username} href={"/profile/" + person.username}><Avatar person={person}/>{person.full_name}</Link>
              ))}
              <Link href={"/search?q=" + encodeURIComponent(searchQuery.trim())}>See all results</Link>
            </div>
          )}
        </div>
        <nav aria-label="Navigation" className="primary">
          <Link href="/home" aria-current={pathname === "/home" ? "page" : undefined}>Feed</Link>
          <Link href="/clubs" aria-current={pathname.startsWith("/clubs") ? "page" : undefined}>Clubs</Link>
          <Link href="/alumni" aria-current={pathname === "/alumni" ? "page" : undefined}>Alumni</Link>
        </nav>
        <div className="utilities">
          <Link href="/messages" aria-label="Messages"><MessageCircle size={22}/>{unreadMsgsCount > 0 && <b>{unreadMsgsCount}</b>}</Link>
          <Link href="/notifications" aria-label="Notifications"><Bell size={21}/>{unreadCount > 0 && <b>{unreadCount}</b>}</Link>
        </div>
        <details ref={menu} className="account-menu" onKeyDown={e => { if (e.key === "Escape" && menu.current) menu.current.open = false; }}>
          <summary aria-label="Account"><Avatar person={user}/></summary>
          <div className="flyout" onClick={() => { if (menu.current) menu.current.open = false; }}>
            <Link href={"/profile/" + user.username}>My profile</Link>
            <Link href="/search">Find people</Link>
            <Link href="/alumni">Alumni</Link>
            <ThemeToggle />
            <button onClick={logout}>Sign out</button>
          </div>
        </details>
      </div>
    </header>
  );
}
