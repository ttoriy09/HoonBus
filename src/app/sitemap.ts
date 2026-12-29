import type { MetadataRoute } from "next";

export const dynamic = "force-static";

const siteUrl = "https://hooniverse-6dc53-22025.web.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const updated = new Date();
  return [
    { url: `${siteUrl}/`, lastModified: updated, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/intro/`, lastModified: updated, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/terms/`, lastModified: updated, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/privacy/`, lastModified: updated, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/youth-safety/`, lastModified: updated, changeFrequency: "yearly", priority: 0.4 },
    { url: `${siteUrl}/chatbot/`, lastModified: updated, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/chatbot/about/`, lastModified: updated, changeFrequency: "monthly", priority: 0.6 },
    { url: `${siteUrl}/frame-studio/`, lastModified: updated, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/image-studio/`, lastModified: updated, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/updates/`, lastModified: updated, changeFrequency: "weekly", priority: 0.5 },
    { url: `${siteUrl}/creator-earnings/`, lastModified: updated, changeFrequency: "monthly", priority: 0.7 },
    { url: `${siteUrl}/cherry-wiki/`, lastModified: updated, changeFrequency: "monthly", priority: 0.7 }
  ];
}
