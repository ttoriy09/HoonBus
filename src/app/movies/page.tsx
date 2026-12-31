import type { Metadata } from "next";
import { HoonverseApp } from "@/components/hoonverse-app";

export const metadata: Metadata = {
  title: "창작 영화 | 훈버스 HOONVERSE",
  description: "단편·장편·실험 영상 등 다양한 창작 영화를 만나보세요.",
  alternates: { canonical: "/movies/" }
};

export default function GenrePage() {
  return <HoonverseApp initialCategory="movie" initialTab="home" genreTitle="창작 영화" genreDescription="단편·장편·실험 영상 등 다양한 창작 영화를 만나보세요." />;
}
