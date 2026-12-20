import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { Navbar } from "@/components/Navbar";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { CampusWall } from "@/components/AuthGuard";
import { ClientOnly } from "@/components/ClientOnly";

export const metadata: Metadata = {
  title: "CampusConnect | College Social Network",
  description: "Exclusive social network for verified college students.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var t = localStorage.getItem('campusconnect_theme');
                  if (t === 'light') {
                    document.documentElement.classList.remove('dark');
                  } else {
                    document.documentElement.classList.add('dark');
                  }
                } catch (e) {
                  document.documentElement.classList.add('dark');
                }

              })();
            `,
          }}
        />
      </head>
      <body
        className="min-h-full flex flex-col bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0F172A] dark:text-[#F8FAFC]"
        suppressHydrationWarning
      >
        <AuthProvider>
          <ClientOnly>
            <ThemeProvider>
              <Navbar />
              <main className="flex-1 pb-16 lg:pb-0"><CampusWall>{children}</CampusWall></main>
              <MobileBottomNav />
            </ThemeProvider>
          </ClientOnly>
        </AuthProvider>
      </body>
    </html>
  );
}
