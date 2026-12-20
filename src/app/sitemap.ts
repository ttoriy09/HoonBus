import type { MetadataRoute } from "next";

// Static export requires metadata routes to be explicitly static.
export const dynamic = "force-static";

const siteUrl = "https://hooniverse-6dc53-22025.web.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: siteUrl,
      changeFrequency: "weekly",
      priority: 1
    },
    {
      url: `${siteUrl}/terms/`,
      changeFrequency: "yearly",
      priority: 0.3
    },
    {
      url: `${siteUrl}/privacy/`,
      changeFrequency: "yearly",
      priority: 0.3
    }
  ];
}
