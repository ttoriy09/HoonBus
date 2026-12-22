import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/intro/", "/terms/", "/privacy/"],
        disallow: ["/reset-password/"]
      },
      {
        userAgent: "Googlebot",
        allow: "/"
      }
    ],
    sitemap: "https://hooniverse-6dc53-22025.web.app/sitemap.xml",
    host: "https://hooniverse-6dc53-22025.web.app"
  };
}
