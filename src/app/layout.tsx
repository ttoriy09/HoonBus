import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HOONIVERSE | 훈버스",
  description: "창작자가 만드는 만화, 애니메이션, 영화와 음악의 세계",
  applicationName: "HOONIVERSE",
  verification: { google: "CiOCyWnlKsvVJUMimzFLh_OL_riFEJMbPvMIlfLlDEg" }
};

export const viewport: Viewport = {
  themeColor: "#0b0a1c",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
