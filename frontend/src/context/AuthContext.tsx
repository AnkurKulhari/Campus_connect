"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { User } from "@/types";
import { api, ApiError, removeToken } from "@/lib/api";
import { useRouter } from "next/navigation";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (token: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  unreadMsgs: number;
  unreadNotifs: number;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const generation = useRef(0);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    const seq = ++generation.current;
    const currentUser = await api.auth.getMe();
    if (seq === generation.current) setUser(currentUser);
  }, []);

  useEffect(() => {
    let active = true;
    const clear = () => {
      generation.current++;
      setUser(null);
      setUnreadMsgs(0);
      setUnreadNotifs(0);
    };
    window.addEventListener("unitter-session-ended", clear);
    removeToken();
    refreshUser().catch((err) => {
      if (!(err instanceof ApiError && err.status === 401)) console.warn("Session check failed", err);
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
      window.removeEventListener("unitter-session-ended", clear);
    };
  }, [refreshUser]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const update = async () => {
      if (document.hidden) return;
      const [messages, notifications] = await Promise.allSettled([
        api.messages.getUnreadCount(), api.notifications.getUnreadCount(),
      ]);
      if (!active) return;
      if (messages.status === "fulfilled") setUnreadMsgs(messages.value.unread_count);
      else console.warn("Message count unavailable", messages.reason);
      if (notifications.status === "fulfilled") setUnreadNotifs(notifications.value.unread_count);
      else console.warn("Notification count unavailable", notifications.reason);
    };
    update();
    const timer = setInterval(update, 45000);
    window.addEventListener("unitter-unread-update", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("unitter-unread-update", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [user]);

  const login = async (token: string) => {
    if (!token) throw new Error("Sign-in was not completed. Please retry.");
    await refreshUser();
  };

  const logout = async () => {
    try {
      await api.auth.logout();
      removeToken();
      window.dispatchEvent(new Event("unitter-session-ended"));
      router.replace("/login");
    } catch {
      alert("Sign out failed. Check your connection and retry.");
    }
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refreshUser, unreadMsgs, unreadNotifs }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
