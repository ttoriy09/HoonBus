import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = "https://hooniverse-6dc53-22025.web.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "훈버스(HOONVERSE) | 창작자 미디어 플랫폼",
    template: "%s | 훈버스 HOONVERSE"
  },
  description: "훈버스(HOONVERSE)는 창작자를 위한 미디어 플랫폼입니다. 애니메이션과 영화, 숏카 영상, PDF 도서와 디지털 만화, 오리지널 음악을 채널에서 공유하고 감상할 수 있습니다. 숏카는 일반 작품 업로드와 통합되며 채널 작품 목록, 하트·싫어요·댓글·신고·리믹스·음원 기능을 제공합니다. 키즈 크리에이터 계정은 운영자 검증 후 아동용 표시 콘텐츠만 업로드할 수 있습니다. 기존 작품은 수정본 파일로 교체해 작품 ID와 댓글, 조회수, 공유 링크를 유지할 수 있습니다. 뮤직온(MUSIC ON)에서 창작 음악도 만나보세요.",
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
    description: "훈버스(HOONVERSE)에서 창작 애니메이션과 영화·영상, 숏카, PDF 도서와 디지털 만화, 오리지널 음악을 공유하고 감상해 보세요. 채널 작품과 숏카를 함께 관리하고 창작자와 소통하는 크리에이터 미디어 플랫폼입니다."
  },
  twitter: {
    card: "summary",
    title: "훈버스(HOONVERSE) | 창작자 미디어 플랫폼",
    description: "나만의 채널에서 애니메이션, 영화·영상, 숏카, PDF 도서와 만화, 오리지널 음악을 소개하고 다양한 창작자의 콘텐츠를 감상하며 소통하는 크리에이터 미디어 플랫폼, 훈버스(HOONVERSE)."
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
  verification: {
    google: "CiOCyWnlKsvVJUMimzFLh_OL_riFEJMbPvMIlfLlDEg",
    other: { "naver-site-verification": "3113d39350d53c7e2673733eeee73b8e1b51ca95" }
  }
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
