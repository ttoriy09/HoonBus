import type { Metadata } from "next";
export const metadata: Metadata = {
 title: "CAEBOT | 독립 창작 AI 작업실",
 description: "기기 내 오픈소스 AI로 세계관, 캐릭터, 스토리, 스토리보드와 이미지 기반 영상 제작을 돕는 창작 서비스입니다.",
 alternates: { canonical: "/chatbot/" }, robots: { index: true, follow: true }
};
export default function CaebotLayout({ children }: Readonly<{ children: React.ReactNode }>) { return children; }
