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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-neutral-50 text-neutral-900 flex">
        <ProfileProvider>
          <Sidebar />
          <main className="flex-1 min-w-0 overflow-y-auto bg-neutral-50">
            <div className="px-6 py-7 md:px-10 md:py-8">{children}</div>
          </main>
        </ProfileProvider>
      </body>
    </html>
  );
}
