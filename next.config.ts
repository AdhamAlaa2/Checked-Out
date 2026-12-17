import type { NextConfig } from "next";

const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return "localhost";
  }
})();

// Local `supabase start` serves storage from 127.0.0.1. Next 16 refuses to
// optimise private-IP upstreams (SSRF guard); allow it ONLY for that case.
const isLocalSupabase = supabaseHost === "127.0.0.1" || supabaseHost === "localhost";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    dangerouslyAllowLocalIP: isLocalSupabase,
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" },
      ...(isLocalSupabase
        ? [{ protocol: "http" as const, hostname: supabaseHost, port: "54321", pathname: "/storage/v1/object/public/**" }]
        : []),
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }],
      },
    ];
  },
};

export default nextConfig;
