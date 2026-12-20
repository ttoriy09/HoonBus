import type { MetadataRoute } from "next";

const siteUrl = "https://hooniverse-6dc53-22025.web.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: siteUrl,
      changeFrequency: "weekly",
      priority: 1
    }
  ];
}
