import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";
import { WakingBanner } from "@/components/WakingBanner";

// One family, chosen for legibility: room codes get read aloud and typed, so Q/O, I/1, B/8 must never blur.
const main = Atkinson_Hyperlegible_Next({ variable: "--font-main", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Wordrace",
  description: "A five-letter word race for up to six friends. Share a room code and play.",
};

export const viewport: Viewport = {
  themeColor: "#f7f2e6",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={main.variable}>
      <body>
        <WakingBanner />
        {children}
      </body>
    </html>
  );
}
