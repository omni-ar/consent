import type { MetadataRoute } from "next";

/** sitemap.xml (§21 item 3): the public pages only. */
export default function sitemap(): MetadataRoute.Sitemap {
  const site = process.env.SITE_URL ?? "http://localhost:3000";
  const updated = new Date("2026-12-11T00:00:00.000Z");
  return [
    {
      url: `${site}/`,
      lastModified: updated,
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${site}/contact`,
      lastModified: updated,
      changeFrequency: "yearly",
      priority: 0.5,
    },
    {
      url: `${site}/privacy`,
      lastModified: updated,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];
}
