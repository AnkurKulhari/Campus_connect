"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/lib/api";
import { Club } from "@/types";
import {
  Landmark,
  Search,
  Plus,
  Users,
  Loader2,
  AlertCircle,
  ChevronRight,
} from "lucide-react";

const CATEGORIES = [
  { id: "all", label: "All Societies" },
  { id: "Technical", label: "Technical & Coding" },
  { id: "Cultural", label: "Cultural & Arts" },
  { id: "Sports", label: "Sports & Athletics" },
  { id: "Literary", label: "Literary & Debating" },
  { id: "Social", label: "Social & Welfare" },
  { id: "Departmental", label: "Departmental" },
];

export default function ClubsPage() {
  const { user } = useAuth();

  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  const isEligibleToRegister =
    user?.is_id_verified &&
    (user?.year === "3rd Year" || user?.year === "4th Year");

  const fetchClubs = async (cat: string, q: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.clubs.list(cat, q, 1, 50);
      setClubs(data.clubs);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError("Failed to load clubs and societies. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchClubs(selectedCategory, searchQuery);
    }, 250);
    return () => clearTimeout(timer);
  }, [selectedCategory, searchQuery]);

  return (
    <>
      <div className="min-h-screen pb-16">
        <div>
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center gap-3">
              <h1 className="page-title">Clubs</h1>
              <Link href="/clubs/register" className="press">Register a club</Link>
            </div>
            {/* Search and Filters Bar */}
            <div className="mt-6 flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by society name, handle (@csi_ipec), or motto..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 min-h-[42px]"
                />
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition cursor-pointer min-h-[38px] ${
                      selectedCategory === cat.id
                        ? "bg-blue-600 text-white shadow-xs"
                        : "bg-slate-100 hover:bg-slate-200  text-slate-600 "
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          {error && (
            <div className="mb-6 rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-3 text-xs text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <Loader2 className="h-8 w-8 animate-spin text-blue-500 mb-3" />
              <p className="text-xs font-medium">Loading campus societies...</p>
            </div>
          ) : clubs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 mb-4">
                <Landmark className="h-7 w-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                No societies found
              </h3>
              <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                {searchQuery || selectedCategory !== "all"
                  ? "Try adjusting your search query or category filter."
                  : "No official societies registered in this directory yet."}
              </p>
              {isEligibleToRegister && (
                <div className="mt-6">
                  <Link
                    href="/clubs/register"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Register Your Society</span>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {clubs.map((club) => (
                <Link
                  key={club.id}
                  href={`/clubs/${club.slug}`}
                  className="group relative directory-card flex flex-col justify-between p-5"
                >
                  <div>
                    {/* Header: Logo, Badges */}
                    <div className="flex items-start gap-3.5">
                      <div className="relative flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white font-extrabold text-lg overflow-hidden ring-1 ring-black/5 shadow-xs">
                        {club.logo_url ? (
                          <Image
                            src={club.logo_url}
                            alt={club.name}
                            fill
                            sizes="52px"
                            className="object-cover"
                          />
                        ) : (
                          club.name.charAt(0).toUpperCase()
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200/50">
                            {club.category}
                          </span>
                          {club.is_verified && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600">

                              <span>Verified</span>
                            </span>
                          )}
                        </div>

                        {/* Official Club Name */}
                        <h2 className="mt-1.5 text-sm font-bold text-slate-900 group-hover:text-blue-600 transition truncate">
                          {club.name}
                        </h2>
                        <p className="text-[11px] font-mono text-slate-400 truncate">
                          @{club.slug}
                        </p>
                      </div>
                    </div>

                    {/* Tagline / Bio */}
                    {club.tagline && (
                      <p className="mt-3 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {club.tagline}
                      </p>
                    )}
                  </div>

                  {/* Footer metadata */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      <span>{club.members_count} team {club.members_count === 1 ? "member" : "members"}</span>
                    </div>

                    <div className="flex items-center gap-1 font-semibold text-blue-600 group-hover:translate-x-0.5 transition">
                      <span>View</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
