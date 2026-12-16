import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { WakingBanner } from "@/components/WakingBanner";

// One family for everything: narrow heavy cuts for blocks and numbers, normal width for text.
const brico = Bricolage_Grotesque({ variable: "--font-brico", subsets: ["latin"], axes: ["wdth", "opsz"] });

export const metadata: Metadata = {
  title: "Wordrace",
  description: "A five-letter word race for up to six friends. Share a room code and play.",
};

export const viewport: Viewport = {
  themeColor: "#2440d8",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={brico.variable}>
      <body>
        <WakingBanner />
        {children}
      </body>
    </html>
  );
}
