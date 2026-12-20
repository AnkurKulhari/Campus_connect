"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { LandingPage } from "@/components/LandingPage";

export default function RootPage() {
  const { user } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (user) router.replace("/home");
  }, [user, router]);

  return user ? null : <LandingPage />;
}
