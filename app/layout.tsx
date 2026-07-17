import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Attend | 欠席管理",
  description: "欠席状況と残り日数を、迷わず確認できる欠席管理システム",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
