import type { Metadata } from "next";
// The fonts are part of the app, so they also show where Google Fonts is blocked
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./globals.css";
import { AppProvider } from "@/frontend/components/providers/AppProvider";

export const metadata: Metadata = {
  title: "PySuite — Tickets, docs and code",
  description:
    "Plan sprints, track tickets across custom workflows, link blockers, ship releases, write docs, and review code in one place.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="font-sans antialiased bg-surface text-ink">
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
