import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const ui = localFont({
  src: "../public/fonts/SawarabiGothic-Regular.ttf",
  variable: "--font-ui",
  display: "swap",
  weight: "400",
});

const mono = localFont({
  src: "../public/fonts/SpaceMono-Regular.ttf",
  variable: "--font-mono-face",
  display: "swap",
  weight: "400",
});

export const metadata: Metadata = {
  title: "カタチ — キーキャップジェネレーター",
  description:
    "FDM向けのパラメトリック・キーキャップ。Cherry / OEM / DSA / XDA / SA をブラウザで調整し、水密なSTLを書き出します。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${ui.variable} ${mono.variable} h-full`}>
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
