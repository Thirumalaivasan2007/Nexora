import type { MetadataRoute } from "next";

const siteUrl =
  process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "") ||
  "https://nexora-workspace-web.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/login", "/signup", "/privacy", "/terms", "/cookies", "/refund-policy", "/dpa", "/security-policy", "/licenses"],
      disallow: ["/workspace/", "/api/", "/invite/", "/onboarding"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
