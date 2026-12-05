import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ConvexClientProvider } from "@/components/convex-client-provider";
import { LoadingScreen } from "@/components/loading-screen";
import { Logo } from "@/components/logo";
import "./globals.css";

/** The one typeface, served from this site. The stylesheet picks it up through --font-jakarta. */
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

export const metadata: Metadata = {
  title: "Skippy OS",
  applicationName: "Skippy OS",
  description: "Second brain, project manager and life task manager.",
  // One person's private dashboard at a public address: keep it out of search engines.
  robots: { index: false, follow: false, nocache: true },
  // Lets an iPhone keep it on the Home Screen as an app, which is also what allows notifications there.
  appleWebApp: { capable: true, title: "Skippy OS", statusBarStyle: "default" },
  // Records are full of dates and numbers that are not phone numbers.
  formatDetection: { telephone: false, date: false, address: false, email: false },
};

// The icons are files beside this one: favicon.ico, icon.svg and apple-icon.png. scripts/make-icons.mjs draws them.

/** The browser's own chrome takes the page's colour, in light and in dark. */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1a19" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // The Convex address is public: the browser connects to it directly.
  const convexUrl = process.env.CONVEX_URL;
  return (
    <html lang="en" className={`h-full antialiased ${jakarta.variable}`}>
      <body className="min-h-full">
        {convexUrl ? (
          <ClerkProvider telemetry={false}>
            <ConvexClientProvider url={convexUrl} fallback={<LoadingScreen />}>
              {children}
            </ConvexClientProvider>
          </ClerkProvider>
        ) : (
          <Shell>
            Not configured: <code className="font-mono text-sm">CONVEX_URL</code> is missing.
          </Shell>
        )}
      </body>
    </html>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <h1>
        <Logo size="lg" />
      </h1>
      <p className="mt-6 text-base leading-7">{children}</p>
    </main>
  );
}
