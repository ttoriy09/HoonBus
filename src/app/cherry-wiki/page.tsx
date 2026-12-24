import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "벚꽃위키",
  description: "창작자와 창작 작품을 기록하고 소개하는 창작 전문 위키, 벚꽃위키."
};

export default function CherryWikiPage() {
  return (
    <main className="hv-page-shell">
      <section className="hv-section hv-wiki-landing">
        <span className="hv-eyebrow">HOONVERSE SISTER PROJECT</span>
        <h1>🌸 벚꽃위키</h1>
        <p className="hv-wiki-lead">창작의 기록을 모으는 창작 전문 위키</p>
        <p>벚꽃위키는 창작 애니메이션, 독립 영화, 웹툰·만화, 창작 음악, 캐릭터, 세계관, 제작 스튜디오와 창작 프로젝트를 체계적으로 기록하고 소개하기 위한 훈버스의 자매 프로젝트입니다.</p>
        <div className="hv-wiki-topics">
          <article><b>창작 작품</b><span>애니메이션 · 영화 · 웹툰 · 소설 · 음악</span></article>
          <article><b>창작 세계관</b><span>캐릭터 · 설정 · 시리즈 · 가상 세계</span></article>
          <article><b>창작자와 제작사</b><span>작가 · 스튜디오 · 제작 과정 · 프로젝트</span></article>
          <article><b>자료와 기록</b><span>작품 연혁 · 공개 정보 · 참고 자료</span></article>
        </div>
        <div className="hv-wiki-notice">
          <b>별도 위키 서비스 준비 중</b>
          <p>현재 훈버스에는 벚꽃위키 소개 페이지와 자매 사이트 안내가 등록되어 있습니다. 독립 위키의 실제 주소와 문서 편집 기능은 서비스 주소 및 운영 정책이 확정된 뒤 연결됩니다.</p>
        </div>
        <div className="hv-hero-actions">
          <Link className="hv-button hv-primary" href="/">훈버스로 돌아가기</Link>
          <Link className="hv-button" href="/intro/">훈버스 소개</Link>
        </div>
      </section>
    </main>
  );
}
