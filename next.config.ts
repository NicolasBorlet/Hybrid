import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components (Next.js 16): enables the `use cache` directive together
  // with cacheLife / cacheTag / revalidateTag. This is the data-level cache we
  // use to respect Strava's rate limits (spec §2.2): pages render dynamically
  // (SSR) on every request, but external API reads are served from a short-
  // lived cache instead of re-hitting the API on every page load.
  cacheComponents: true,
};

export default nextConfig;
