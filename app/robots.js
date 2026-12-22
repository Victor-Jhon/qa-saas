const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://qahub-app.vercel.app";

export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard",
        "/projects",
        "/archived",
        "/project/",
        "/test/",
        "/login",
        "/auth/",
        "/set-password",
        "/api/",
      ],
    },
    sitemap: `${siteUrl.replace(/\/$/, "")}/sitemap.xml`,
    host: siteUrl,
  };
}
