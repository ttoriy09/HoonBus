import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "훈버스 소개 | 창작 애니메이션·영화·숏카·음악 플랫폼",
  description: "훈버스(HOONVERSE)의 서비스 소개. 창작 애니메이션, 영화, 숏카, PDF 도서와 만화, 오리지널 음악을 공유하고 크리에이터 채널에서 소통하는 방법을 알아보세요.",
  alternates: { canonical: "/intro/" },
  openGraph: {
    title: "훈버스 소개 | 창작자 미디어 플랫폼",
    description: "애니메이션, 영화, 숏카, PDF 도서와 음악을 공유하고 채널에서 소통하는 창작자 플랫폼 훈버스(HOONVERSE)를 소개합니다.",
    url: "https://hooniverse-6dc53-22025.web.app/intro/",
    siteName: "훈버스 HOONVERSE",
    locale: "ko_KR",
    type: "website"
  }
};

export default function IntroPage() {
  return (
    <main className="hv-intro-page">
      <header className="hv-intro-header">
        <Link href="/" className="hv-intro-brand"><span>✦</span> 훈버스 <b>HOONVERSE</b></Link>
        <Link href="/" className="hv-intro-back">훈버스 시작하기 ↗</Link>
      </header>
      <section className="hv-intro-hero">
        <span className="hv-intro-kicker">THE CREATOR SOCIAL UNIVERSE</span>
        <h1>창작이 콘텐츠가 되고,<br/><em>소통이 새로운 세계가 되는 곳.</em></h1>
        <p>훈버스는 창작자와 팬이 작품을 중심으로 만나고 연결되는 창작 소셜 미디어 플랫폼입니다. 이미 게시한 작품도 처음부터 다시 등록할 필요 없이 기존 작품의 수정본으로 교체할 수 있어, 작품 이력과 소통을 이어갈 수 있습니다.</p>
        <Link href="/" className="hv-intro-cta">훈버스 둘러보기 <span>→</span></Link>
        <div className="hv-intro-orbit"><div>H<span>✦</span></div><i>CREATORS · STORIES · COMMUNITY</i></div>
      </section>
      <section className="hv-intro-section">
        <span className="hv-intro-kicker">ONE UNIVERSE, MANY STORIES</span>
        <h2>다양한 창작 콘텐츠를 한곳에서</h2>
        <div className="hv-intro-grid">
          <article><b>✧</b><h3>창작 애니메이션</h3><p>상상력으로 만든 오리지널 애니메이션과 시리즈를 감상하세요.</p></article>
          <article><b>▣</b><h3>창작 영화</h3><p>크리에이터의 시선으로 완성한 영상 작품을 만나보세요.</p></article>
          <article><b>▤</b><h3>PDF 도서와 만화</h3><p>디지털 책과 만화를 편리한 뷰어로 읽어보세요.</p></article>
          <article><b>♫</b><h3>MUSIC ON</h3><p>창작자가 만든 오리지널 음악과 사운드를 들어보세요.</p></article>
          <article><b>▶</b><h3>숏카</h3><p>짧은 세로형 영상도 일반 작품 업로드에서 등록하고 채널 작품 목록에서 함께 관리하세요.</p></article>
        </div>
      </section>
      <section className="hv-intro-section hv-intro-community">
        <span className="hv-intro-kicker">CREATOR × COMMUNITY</span>
        <h2>작품 감상에서 창작자와의 소통, 수정본 관리까지</h2>
        <p>채널 구독, 댓글, 커뮤니티 게시물, 작품 공유 기능을 통해 창작자와 시청자가 함께 이야기를 만들어 갑니다. 숏카 피드에서는 하트, 싫어요, 댓글, 신고, 리믹스와 음원 재생, 관련 동영상 탐색을 이용할 수 있습니다. 작품을 업데이트할 때는 기존 작품을 삭제하고 다시 올리는 대신 수정 파일로 교체해 작품 ID와 댓글, 조회수, 공유 링크를 유지할 수 있습니다. 수정 파일은 운영자 재검토 후 다시 공개됩니다.</p>
        <div className="hv-intro-pills"><span>작품·숏카 통합 업로드</span><span>숏카 전용 피드</span><span>기존 작품 수정본 교체</span><span>크리에이터 채널</span><span>구독과 팔로우</span><span>댓글과 커뮤니티</span><span>작품 발견</span></div>
      </section>
      <section className="hv-intro-safety">
        <span className="hv-intro-kicker">SAFER CREATOR SPACE</span>
        <h2>안전하고 책임 있는 창작 공간을 지향합니다.</h2>
        <p>훈버스는 저작권 존중, 콘텐츠 신고와 운영자 검토, 청소년 보호 기능을 단계적으로 강화하고 있습니다. 키즈 크리에이터 계정은 운영자 검증을 통과해야 하며, 승인된 계정은 아동용 표시 콘텐츠만 업로드할 수 있고 게시 전 검수를 받습니다. 안전 기능은 계속 개선 중이며, 모든 콘텐츠의 안전성을 완벽하게 보장한다는 의미는 아닙니다.</p>
        <Link href="/terms/">서비스 이용약관</Link><Link href="/privacy/">개인정보 처리방침</Link>
      </section>
      <footer className="hv-intro-footer">HOONVERSE · 크리에이터와 팬이 함께 만드는 창작 소셜 미디어</footer>
    </main>
  );
}
