const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://qahub-app.vercel.app";

export default function sitemap() {
  return [
    {
      url: `${siteUrl.replace(/\/$/, "")}/`,
      changeFrequency: "monthly",
      priority: 1,
    },
  ];
}
