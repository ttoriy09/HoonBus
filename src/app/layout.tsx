import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = "https://hooniverse-6dc53-22025.web.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "훈버스(HOONVERSE) | 창작자 미디어 플랫폼",
    template: "%s | 훈버스 HOONVERSE"
  },
  description: "훈버스는 창작 애니메이션, 영화·영상, PDF 도서와 만화, 오리지널 음악을 공유하고 감상하는 크리에이터 미디어 플랫폼입니다. 나만의 채널을 만들고 작품을 소개하며 창작자와 소통해 보세요.",
  applicationName: "훈버스 HOONVERSE",
  keywords: [
    "훈버스", "HOONVERSE", "크리에이터 플랫폼", "창작자 미디어 플랫폼",
    "창작 애니메이션", "창작 영화", "영상 공유", "PDF 도서", "디지털 만화",
    "창작 음악", "MUSIC ON", "뮤직온", "크리에이터 채널"
  ],
  alternates: {
    canonical: "/"
  },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: siteUrl,
    siteName: "훈버스 HOONVERSE",
    title: "훈버스(HOONVERSE) | 창작자 미디어 플랫폼",
    description: "창작 애니메이션, 영화·영상, PDF 도서와 음악을 한곳에서 공유하고 감상하는 크리에이터 미디어 플랫폼."
  },
  twitter: {
    card: "summary",
    title: "훈버스(HOONVERSE) | 창작자 미디어 플랫폼",
    description: "나만의 작품을 소개하고 다양한 창작 콘텐츠를 만나는 크리에이터 유니버스."
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1
    }
  },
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
