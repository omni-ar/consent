import type { MetadataRoute } from "next";

/** robots.txt (§21 item 2): the public site is indexable; the console and APIs aren't. */
export default function robots(): MetadataRoute.Robots {
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/console", "/api/"] }],
    sitemap: `${site}/sitemap.xml`,
  };
}
