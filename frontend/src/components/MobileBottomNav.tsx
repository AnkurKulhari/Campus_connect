"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Bell, House, MessageCircle, Search, Users } from "lucide-react";

export function MobileBottomNav() {
  const path = usePathname();
  const { user, unreadMsgs, unreadNotifs } = useAuth();
  if (!user || ["/", "/login", "/forgot-password", "/register"].includes(path)) return null;

  const items = [
    { label: "Feed", href: "/home", icon: House },
    { label: "People", href: "/search", icon: Search },
    { label: "Clubs", href: "/clubs", icon: Users },
    { label: "Messages", href: "/messages", icon: MessageCircle, count: unreadMsgs },
    { label: "Alerts", href: "/notifications", icon: Bell, count: unreadNotifs },
  ];
  return <nav className="mobile-nav" aria-label="Main navigation">
    {items.map(({label, href, icon: Icon, count}) =>
      <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>
        <Icon size={20} aria-hidden />{label}{!!count && <b>{count}</b>}
      </Link>)}
  </nav>;
}
