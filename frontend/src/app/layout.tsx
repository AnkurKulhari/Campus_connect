import type { Metadata } from "next";
import "@fontsource-variable/dm-sans/index.css";
import "./globals.css";
import "./welcome.css";
import "./network.css";
import { AuthProvider } from "@/context/AuthContext";
import { Navbar } from "@/components/Navbar";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { CampusWall } from "@/components/AuthGuard";

export const metadata: Metadata = {
  title: { default: "Unitter", template: "%s | Unitter" },
  description: "Find friends, follow clubs and make plans between lectures.",
  applicationName: "Unitter",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          try {
            if (localStorage.getItem("unitter-theme") === "light") {
              document.documentElement.dataset.theme = "light";
            }
          } catch {
            console.warn("Theme preference unavailable. Using dark theme.");
          }
        ` }} />
      </head>
      <body>
        <AuthProvider>
          <Navbar />
          <main><CampusWall>{children}</CampusWall></main>
          <MobileBottomNav />
        </AuthProvider>
      </body>
    </html>
  );
}
