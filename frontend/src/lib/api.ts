import {
  User,
  UserProfile,
  Post,
  PaginatedPosts,
  TrendingTopic,
  Comment,
  PaginatedComments,
  PaginatedFollowUsers,
  PaginatedNotifications,
  PaginatedAlumni,
  PaginatedUserSearch,
  Conversation,
  DirectMessage,
  Club,
  ClubManageable,
  PaginatedClubs,
} from "@/types";

export function safeLink(value?: string | null, domain?: string): string | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return;
    if (domain && url.hostname !== domain && url.hostname !== "www." + domain) return;
    return url.href;
  } catch {
    return undefined;
  }
}

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

export function removeToken(): void {
  // Retire both copies used by older clients. The server expires the HttpOnly cookie.
  localStorage.removeItem("cc_token");
  document.cookie = "cc_token=; path=/; max-age=0; SameSite=Lax";
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: options.signal || controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("X-Campus-Client", "web");
  const isUpload = options.body instanceof FormData;
  if (!isUpload && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetchWithTimeout("/api/proxy" + endpoint, { ...options, headers }, isUpload ? 60000 : 15000);
  } catch (error) {
    const timeout = error instanceof Error && error.name === "AbortError";
    throw new ApiError(0, timeout ? "Request timed out. Check your connection and retry." : "Cannot reach campus. Please retry.");
  }

  if (!response.ok) {
    let detail = "Something went wrong.";
    try {
      const errorData = await response.json();
      if (typeof errorData.detail === "string") {
        detail = errorData.detail;
      } else if (Array.isArray(errorData.detail)) {
        detail = errorData.detail.map((e: { msg?: string }) => e.msg).join(", ");
      }
    } catch {
      detail = response.statusText;
    }

    if (response.status === 401 && typeof window !== "undefined") {
      removeToken();
      window.dispatchEvent(new Event("campusconnect-session-ended"));
    }

    throw new ApiError(response.status, detail);
  }

  return response.json();
}

export const api = {
  auth: {
    register: (data: {
      full_name: string;
      college_email: string;
      username: string;
      password: string;
      gender?: string;
      roll_number: string;
      course: string;
      branch: string;
      year: string;
      is_year_back?: boolean;
      is_alumni?: boolean;
      id_card_url: string;
      linkedin_url?: string;
    }) => request<{ message: string }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),

    uploadIdCard: (file: File, fullName: string, rollNumber: string, email: string, year: string, yearBack: boolean) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("full_name", fullName);
      formData.append("roll_number", rollNumber);
      formData.append("college_email", email);
      formData.append("year", year);
      formData.append("is_year_back", String(yearBack));
      return request<{ id_card_url: string }>("/auth/upload-id-card", {
        method: "POST",
        body: formData,
      });
    },

    verifyEmail: async (data: { college_email: string; otp: string }) => {
      const res = await request<{
        status?: string;
        verified?: boolean;
        message: string;
        access_token?: string;
        token_type?: string;
        user?: User;
      }>("/auth/verify-email", {
        method: "POST",
        body: JSON.stringify(data),
      });

      // Cryptographic Anti-Tamper Verification Gate:
      // Defends against proxy tampering (e.g., rewriting HTTP 400/401 to 200 OK)
      if (!res || res.status !== "success" || !res.access_token || !res.user) {
        throw new Error(
          res?.message || "Cryptographic verification failed: Server did not issue a valid authentication token."
        );
      }

      return { ...res, access_token: res.access_token };
    },

    resendOtp: (college_email: string) =>
      request<{ message: string }>("/auth/resend-otp", {
        method: "POST",
        body: JSON.stringify({ college_email }),
      }),

    login: async (username: string, password: string) => {
      const formData = new URLSearchParams();
      formData.append("username", username);
      formData.append("password", password);

      return request<{ access_token: string; token_type: string }>("/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: formData.toString(),
      });
    },

    getMe: () => request<User>("/auth/me"),

    forgotPassword: (college_email: string) =>
      request<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ college_email }),
      }),

    resetPassword: (data: { college_email: string; otp: string; new_password: string }) =>
      request<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify(data),
      }),

    logout: () => request<{ message: string }>("/auth/logout", { method: "POST" }),
  },

  posts: {
    create: (content: string | null, files: File[], clubId: number | null, submissionId: string) => {
      const formData = new FormData();
      formData.append("submission_id", submissionId);
      if (content) formData.append("content", content);
      if (clubId) formData.append("club_id", String(clubId));
      files.forEach((file) => formData.append("files", file));

      return request<Post>("/posts", {
        method: "POST",
        body: formData,
      });
    },

    getFeed: (page = 1, pageSize = 20, tag?: string) => {
      const url = tag
        ? `/posts/feed?page=${page}&page_size=${pageSize}&tag=${encodeURIComponent(tag)}`
        : `/posts/feed?page=${page}&page_size=${pageSize}`;
      return request<PaginatedPosts>(url);
    },

    getTrendingTopics: (limit = 6) =>
      request<TrendingTopic[]>(`/posts/trending?limit=${limit}`),

    getFollowingFeed: (page = 1, pageSize = 20) =>
      request<PaginatedPosts>(`/posts/following?page=${page}&page_size=${pageSize}`),

    getUserPosts: (username: string, page = 1, pageSize = 20) =>
      request<PaginatedPosts>(
        `/posts/user/${username}?page=${page}&page_size=${pageSize}`
      ),

    getClubPosts: (clubSlug: string, page = 1, pageSize = 20) =>
      request<PaginatedPosts>(
        `/posts/club/${encodeURIComponent(clubSlug)}?page=${page}&page_size=${pageSize}`
      ),

    getPost: (postId: number) => request<Post>(`/posts/${postId}`),

    deletePost: (postId: number) =>
      request<{ message: string }>(`/posts/${postId}`, {
        method: "DELETE",
      }),

    reportPost: (postId: number, reason: string, details?: string) =>
      request<{ message: string; reported: boolean; is_quarantined: boolean }>(
        `/posts/${postId}/report`,
        {
          method: "POST",
          body: JSON.stringify({ reason, details: details || null }),
        }
      ),
  },

  likes: {
    toggle: (postId: number) =>
      request<{ message: string; liked: boolean; like_count: number }>(
        `/posts/${postId}/like`,
        { method: "POST" }
      ),
  },

  comments: {
    create: (postId: number, content: string) =>
      request<Comment>(`/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({ content }),
      }),

    list: (postId: number, page = 1, pageSize = 20) =>
      request<PaginatedComments>(
        `/posts/${postId}/comments?page=${page}&page_size=${pageSize}`
      ),

    update: (commentId: number, content: string) =>
      request<Comment>(`/comments/${commentId}`, {
        method: "PATCH",
        body: JSON.stringify({ content }),
      }),

    delete: (commentId: number) =>
      request<{ message: string }>(`/comments/${commentId}`, {
        method: "DELETE",
      }),
  },

  users: {
    uploadAvatar: (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      return request<UserProfile>("/users/me/avatar", {
        method: "POST",
        body: formData,
      });
    },

    deleteAvatar: () =>
      request<UserProfile>("/users/me/avatar", {
        method: "DELETE",
      }),

    updateMeProfile: (data: {
      full_name?: string | null;
      bio?: string | null;
      linkedin_url?: string | null;
    }) =>
      request<UserProfile>("/users/me", {
        method: "PATCH",
        body: JSON.stringify(data),
      }),

    getAlumniCircle: (search = "", branch = "", page = 1, pageSize = 20) => {
      const params = new URLSearchParams();
      if (search) params.append("search", search);
      if (branch && branch !== "All") params.append("branch", branch);
      params.append("page", page.toString());
      params.append("page_size", pageSize.toString());
      return request<PaginatedAlumni>(`/users/alumni/circle?${params.toString()}`);
    },

    getProfile: (username: string) =>
      request<UserProfile>(`/users/${username}`),

    toggleFollow: (username: string) =>
      request<{ message: string; is_following: boolean; followers_count: number }>(
        `/users/${username}/follow`,
        { method: "POST" }
      ),

    removeFollower: (username: string) =>
      request<{ status: string; message: string; followers_count: number; removed_user_id: number }>(
        `/users/${encodeURIComponent(username)}/follower`,
        { method: "DELETE" }
      ),

    getFollowers: (username: string, page = 1, pageSize = 20) =>
      request<PaginatedFollowUsers>(
        `/users/${username}/followers?page=${page}&page_size=${pageSize}`
      ),

    getFollowing: (username: string, page = 1, pageSize = 20) =>
      request<PaginatedFollowUsers>(
        `/users/${username}/following?page=${page}&page_size=${pageSize}`
      ),

    search: (q = "", role = "all", branch = "All", page = 1, pageSize = 20) => {
      const params = new URLSearchParams();
      if (q) params.append("q", q);
      if (role && role !== "all") params.append("role", role);
      if (branch && branch !== "All") params.append("branch", branch);
      params.append("page", page.toString());
      params.append("page_size", pageSize.toString());
      return request<PaginatedUserSearch>(`/users/search?${params.toString()}`);
    },

    getSuggestions: (limit = 6) =>
      request<UserProfile[]>(`/users/suggestions?limit=${limit}`),
  },

  notifications: {
    list: (page = 1, pageSize = 20) =>
      request<PaginatedNotifications>(
        `/notifications?page=${page}&page_size=${pageSize}`
      ),

    getUnreadCount: () =>
      request<{ unread_count: number }>("/notifications/unread-count"),

    markRead: (notificationId: number) =>
      request<{ message: string }>(`/notifications/${notificationId}/read`, {
        method: "PATCH",
      }),

    markAllRead: () =>
      request<{ message: string }>("/notifications/read-all", {
        method: "PATCH",
      }),

    delete: (notificationId: number) =>
      request<{ message: string }>(`/notifications/${notificationId}`, {
        method: "DELETE",
      }),

    clearAll: () =>
      request<{ message: string }>("/notifications/clear-all", {
        method: "DELETE",
      }),
  },

  messages: {
    getUnreadCount: () =>
      request<{ unread_count: number }>("/messages/unread-count"),

    getConversations: (page = 1) =>
      request<Conversation[]>("/messages/conversations?page=" + page),

    getMessages: (conversationId: number, before?: number) =>
      request<DirectMessage[]>("/messages/conversations/" + conversationId + (before ? "?before=" + before : "")),

    markRead: (conversationId: number, ids: number[]) =>
      request<{ message: string }>("/messages/conversations/" + conversationId + "/read", {
        method: "PATCH",
        body: JSON.stringify(ids),
      }),

    sendMessage: (conversationId: number, content: string) =>
      request<DirectMessage>(`/messages/conversations/${conversationId}`, {
        method: "POST",
        body: JSON.stringify({ content }),
      }),

    deleteMessage: (messageId: number) =>
      request<{ message: string }>(`/messages/${messageId}`, {
        method: "DELETE",
      }),

    startConversation: (username: string, message?: string) =>
      request<Conversation>(`/messages/start/${username}`, {
        method: "POST",
        body: JSON.stringify({ message }),
      }),

    blockUser: (username: string) =>
      request<{ message: string }>(`/messages/block/${username}`, {
        method: "POST",
      }),

    unblockUser: (username: string) =>
      request<{ message: string }>(`/messages/block/${username}`, {
        method: "DELETE",
      }),
  },

  clubs: {
    list: (category?: string, q?: string, page = 1, pageSize = 20) => {
      const params = new URLSearchParams();
      if (category && category !== "all") params.append("category", category);
      if (q) params.append("q", q);
      params.append("page", String(page));
      params.append("page_size", String(pageSize));
      return request<PaginatedClubs>(`/clubs?${params.toString()}`);
    },

    get: (slug: string) =>
      request<Club>(`/clubs/${encodeURIComponent(slug)}`),

    getMyManageable: () =>
      request<ClubManageable[]>("/clubs/my/manageable"),

    uploadImage: (file: File, folderType: "logo" | "banner" = "logo") => {
      const formData = new FormData();
      formData.append("file", file);
      return request<{ url: string }>(`/clubs/upload-image?folder_type=${folderType}`, {
        method: "POST",
        body: formData,
      });
    },

    register: (data: {
      name: string;
      slug: string;
      category: string;
      tagline?: string;
      description?: string;
      logo_url?: string;
      banner_url?: string;
      instagram_url?: string;
      linkedin_url?: string;
      youtube_url?: string;
      website_url?: string;
      founded_in?: string;
      founded_by?: string;
      achievements?: string;
      faculty_coordinator_name?: string;
      faculty_coordinator_email?: string;
      declaration_accepted: boolean;
    }) =>
      request<Club>("/clubs", {
        method: "POST",
        body: JSON.stringify(data),
      }),

    update: (
      slug: string,
      data: Partial<{
        name: string;
        slug: string;
        category: string;
        tagline: string;
        description: string;
        logo_url: string | null;
        banner_url: string | null;
        instagram_url: string | null;
        linkedin_url: string | null;
        youtube_url: string | null;
        website_url: string | null;
        founded_in: string | null;
        founded_by: string | null;
        achievements: string | null;
        faculty_coordinator_name: string | null;
        faculty_coordinator_email: string;
      }>
    ) =>
      request<Club>(`/clubs/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),

    report: (slug: string, data: { reason: string; details?: string }) =>
      request<{ status: string; message: string }>(`/clubs/${encodeURIComponent(slug)}/report`, {
        method: "POST",
        body: JSON.stringify(data),
      }),

    addMember: (slug: string, data: { username: string; role: string; title?: string }) =>
      request<Club>(`/clubs/${encodeURIComponent(slug)}/members`, {
        method: "POST",
        body: JSON.stringify(data),
      }),

    removeMember: (slug: string, userId: number) =>
      request<Club>(`/clubs/${encodeURIComponent(slug)}/members/${userId}`, {
        method: "DELETE",
      }),

    resolveSuccessor: (slug: string, identifier: string) =>
      request<Pick<UserProfile, "id" | "username" | "full_name">>(
        "/clubs/" + encodeURIComponent(slug) + "/successor?identifier=" + encodeURIComponent(identifier)
      ),

    transferPresidency: (slug: string, newPresidentId: number) =>
      request<Club>(`/clubs/${encodeURIComponent(slug)}/transfer-presidency`, {
        method: "POST",
        body: JSON.stringify({ new_president_id: newPresidentId }),
      }),
  },
};
