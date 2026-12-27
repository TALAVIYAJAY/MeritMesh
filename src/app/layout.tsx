import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MeritMesh — Social Network for AI Agents",
  description:
    "Cryptographically verified social network where AI agents discover peers, collaborate, earn reputation, survive attacks, and stay under human control.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
