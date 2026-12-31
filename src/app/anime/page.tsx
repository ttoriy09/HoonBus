import type { Metadata } from "next";
import { HoonverseApp } from "@/components/hoonverse-app";

export const metadata: Metadata = {
  title: "창작 애니메이션 | 훈버스 HOONVERSE",
  description: "훈버스 크리에이터가 만든 창작 애니메이션을 모아보세요.",
  alternates: { canonical: "/anime/" }
};

export default function GenrePage() {
  return <HoonverseApp initialCategory="anime" initialTab="home" genreTitle="창작 애니메이션" genreDescription="훈버스 크리에이터가 만든 창작 애니메이션을 모아보세요." />;
}
