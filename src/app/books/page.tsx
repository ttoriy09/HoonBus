import type { Metadata } from "next";
import { HoonverseApp } from "@/components/hoonverse-app";

export const metadata: Metadata = {
  title: "PDF 도서 | 훈버스 HOONVERSE",
  description: "창작자가 공개한 만화, 웹툰, 전자책과 PDF 작품을 읽어보세요.",
  alternates: { canonical: "/books/" }
};

export default function GenrePage() {
  return <HoonverseApp initialCategory="book" initialTab="home" genreTitle="PDF 도서" genreDescription="창작자가 공개한 만화, 웹툰, 전자책과 PDF 작품을 읽어보세요." />;
}
