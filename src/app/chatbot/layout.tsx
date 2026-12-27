import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "캐봇 AI 대화",
  description: "훈버스 캐봇은 창작 세계관 설정을 바탕으로 대화하는 무료 오픈소스 기기 로컬 AI 서비스입니다.",
  alternates: { canonical: "/chatbot/" },
  robots: { index: true, follow: true }
};

export default function CaebotLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
