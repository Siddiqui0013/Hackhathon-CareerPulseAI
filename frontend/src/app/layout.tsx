import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";
import { ProfileProvider } from "@/context/ProfileContext";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CareerPulse AI — Career Intelligence & Job Market Analytics",
  description:
    "Understand your market value. Discover your opportunities. Build a roadmap to your next career move.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-slate-950 text-slate-100 flex">
        <ProfileProvider>
          <Sidebar />
          <main className="flex-1 min-w-0 overflow-y-auto bg-[radial-gradient(ellipse_at_top_right,_rgba(79,70,229,0.12),_transparent_50%),radial-gradient(ellipse_at_bottom_left,_rgba(6,182,212,0.08),_transparent_50%)]">
            <div className="p-6 md:p-8">{children}</div>
          </main>
        </ProfileProvider>
      </body>
    </html>
  );
}
