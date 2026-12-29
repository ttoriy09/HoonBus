import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const siteUrl = "https://hooniverse-6dc53-22025.web.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const updated = new Date();
  return [
    { url: `${siteUrl}/`, lastModified: updated, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/intro/`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/terms/`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/privacy/`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/youth-safety/`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${siteUrl}/chatbot/`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/chatbot/about/`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/frame-studio/`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/image-studio/`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/updates/`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${siteUrl}/creator-earnings/`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/cherry-wiki/`, changeFrequency: "monthly", priority: 0.7 }
  ];
}
