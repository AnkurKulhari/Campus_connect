import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    const backend = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const url = new URL(backend);
    if (process.env.VERCEL_ENV === "preview" && url.hostname === "campusconnect-production-d75bdcf7.up.railway.app") {
      console.warn("Preview API disabled. Configure NEXT_PUBLIC_API_URL with a staging backend.");
      return [];
    }
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
      throw new Error("Configure an HTTPS campus API URL.");
    }
    return [
      {
        source: "/api/proxy/:path*",
        destination: `${url.origin}/:path*`,
      },
    ];
  },
};

export default nextConfig;
