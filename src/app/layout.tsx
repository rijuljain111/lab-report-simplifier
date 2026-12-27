import type { Metadata } from "next";
import "./globals.css";
import { ByokKeyBar } from "@/components/ByokKeyBar";

export const metadata: Metadata = {
  title: "LabBhasha | Vernacular Medical Report Simplifier",
  description:
    "Upload a blood test photo or PDF and translate complex lab terms into plain Hindi, Gujarati, Hinglish, or English with clear questions for your doctor.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-cyan-500/30 selection:text-cyan-200">
        {children}
        <ByokKeyBar />
      </body>
    </html>
  );
}
