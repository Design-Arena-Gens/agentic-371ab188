import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Network Insight Dashboard",
  description: "Discover rich intelligence about your connection and benchmark DNS latency in real time."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
