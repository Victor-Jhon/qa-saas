import "./globals.css";
import AppShell from "./AppShell";
import Analytics from "./Analytics";

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://qahub-app.vercel.app";

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "QA Hub | Gestão e organização de testes de software",
    template: "%s | QA Hub",
  },
  description: "Organize projetos de QA, cenários de teste e execuções em um só lugar. Compartilhe projetos com sua equipe e acompanhe resultados e históricos.",
  applicationName: "QA Hub",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    siteName: "QA Hub",
    title: "QA Hub | Gestão e organização de testes de software",
    description: "Organize projetos de QA, cenários de teste e execuções em um só lugar.",
  },
  twitter: {
    card: "summary",
    title: "QA Hub | Gestão e organização de testes de software",
    description: "Organize projetos de QA, cenários de teste e execuções em um só lugar.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } } : {}),
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#080d16",
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body className="bg-[#080d16] text-slate-200">
        <Analytics />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
