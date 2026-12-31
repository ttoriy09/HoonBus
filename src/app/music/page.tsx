import type { Metadata } from "next";
import { HoonverseApp } from "@/components/hoonverse-app";

export const metadata: Metadata = {
  title: "뮤직온 | 훈버스 HOONVERSE",
  description: "훈버스 크리에이터의 오리지널 음악과 사운드를 감상해 보세요.",
  alternates: { canonical: "/music/" }
};

export default function GenrePage() {
  return <HoonverseApp initialCategory="music" initialTab="music" genreTitle="뮤직온" genreDescription="훈버스 크리에이터의 오리지널 음악과 사운드를 감상해 보세요." />;
}
