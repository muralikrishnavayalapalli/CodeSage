import { Suspense } from "react";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { StoreProvider } from "@/components/providers/store-provider";

const figtree = localFont({
  src: "./fonts/figtree.woff2",
  weight: "300 900",
  variable: "--font-figtree",
});

export const metadata: Metadata = {
  title: "CodeSage: ask questions about any code project",
  description:
    "CodeSage searches a code project and answers with the file and the lines.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={figtree.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var key='codesage-theme';var saved=localStorage.getItem(key);var theme=saved==='light'||saved==='dark'?saved:(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');document.documentElement.dataset.theme=theme;document.documentElement.dataset.sidebar=localStorage.getItem('codesage-sidebar')==='closed'?'closed':'open'}catch(e){document.documentElement.dataset.theme='dark'}})();`,
          }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <Suspense
          fallback={
            <div
              className="flex min-h-screen items-center justify-center bg-[var(--background)] text-sm text-[var(--muted)]"
              role="status"
            >
              Loading CodeSage…
            </div>
          }
        >
          <StoreProvider>{children}</StoreProvider>
        </Suspense>
      </body>
    </html>
  );
}
