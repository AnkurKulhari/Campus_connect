"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { AccountPage } from "@/components/AccountPage";

export default function LoginPage() {
  const { user, login, isLoading } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && user) {
      router.replace("/home");
    }
  }, [user, isLoading, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const data = await api.auth.login(username.trim(), password);
      await login(data.access_token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AccountPage title="Welcome back." subtitle="Sign in to Unitter to pick up where you left off.">
      {error && <p className="notice" role="alert">{error}</p>}
      <form onSubmit={handleSubmit}>
        <label>Username, email or roll number
          <input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" required />
        </label>
        <label>Password
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <Link className="justify-self-end text-sm" href="/forgot-password">Forgot password?</Link>
        <button type="submit" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="footnote">New here? <Link href="/register">Create an account</Link></p>
    </AccountPage>
  );
}
