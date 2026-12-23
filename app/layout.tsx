import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ContactDock } from "@/components/contact-dock";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "NDL Logistics",
    template: "%s · NDL Logistics",
  },
  description: "Fleet and trip management for NDL Logistics.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background font-sans text-foreground">
        {children}
        <ContactDock />
      </body>
    </html>
  );
}
