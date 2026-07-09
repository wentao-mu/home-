import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "车辆检测线流水管理系统",
  description: "车辆检测线收入、支出和流水管理"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
