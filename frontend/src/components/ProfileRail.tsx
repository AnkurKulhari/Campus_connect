"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Avatar } from "./Navbar";

export function ProfileRail() {
  const { user, unreadMsgs, unreadNotifs } = useAuth();
  const path = usePathname();
  if (!user) return null;
  return (
    <aside className="rail panel">
      <Link href={"/profile/" + user.username} className="identity">
        <Avatar person={user} />
        <h2>{user.full_name}</h2>
        <small>@{user.username}</small>
        <span>View profile</span>
      </Link>
      <nav aria-label="Your network">
        <Link href="/home" aria-current={path === "/home" ? "page" : undefined}>Feed</Link>
        <Link href="/messages">Messages {unreadMsgs > 0 && <b>{unreadMsgs}</b>}</Link>
        <Link href="/notifications">Notifications {unreadNotifs > 0 && <b>{unreadNotifs}</b>}</Link>
        <Link href="/search">Find people</Link>
        <Link href="/clubs">Clubs</Link>
        <Link href="/alumni">Alumni</Link>
      </nav>
    </aside>
  );
}
