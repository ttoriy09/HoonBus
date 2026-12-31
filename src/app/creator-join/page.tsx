import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "크리에이터 모집 | 훈버스 HOONVERSE",
  description: "애니메이션, 영화, 만화, PDF 도서와 음악을 만드는 창작자를 위한 훈버스 크리에이터 참여 안내입니다.",
  alternates: { canonical: "/creator-join/" }
};

export default function CreatorJoinPage() {
  return (
    <main className="hv-intro-page">
      <header className="hv-intro-header">
        <Link href="/" className="hv-intro-brand"><span>✦</span> 훈버스 <b>HOONVERSE</b></Link>
        <Link href="/" className="hv-intro-back">홈으로 돌아가기 ↗</Link>
      </header>
      <section className="hv-intro-hero">
        <span className="hv-intro-kicker">HOONVERSE CREATOR RECRUITMENT</span>
        <h1>당신의 상상력을<br/><em>하나의 창작 세계로.</em></h1>
        <p>훈버스는 애니메이션, 영화, 숏카, PDF 도서·만화, 오리지널 음악을 만드는 창작자를 기다립니다. 작품을 공개하고, 나만의 채널에서 팬들과 소통해 보세요.</p>
        <Link href="/" className="hv-intro-cta">훈버스에서 시작하기 <span>→</span></Link>
        <div className="hv-intro-orbit"><div>H<span>✦</span></div><i>CREATE · SHARE · CONNECT</i></div>
      </section>
      <section className="hv-intro-section">
        <span className="hv-intro-kicker">WHO CAN CREATE</span>
        <h2>이런 창작자를 기다립니다</h2>
        <div className="hv-intro-grid">
          <article><b>✧</b><h3>애니메이션·영상</h3><p>직접 만든 애니메이션, 영화, 단편 영상과 숏폼 작품을 공유해 보세요.</p></article>
          <article><b>▤</b><h3>만화·디지털 도서</h3><p>창작 만화, 일러스트북, PDF 도서와 연재물을 소개해 보세요.</p></article>
          <article><b>♫</b><h3>음악·사운드</h3><p>직접 제작했거나 게시 권리를 보유한 오리지널 음악을 선보이세요.</p></article>
          <article><b>✦</b><h3>새로운 도전을 하는 창작자</h3><p>첫 작품을 준비하는 초보 창작자도 환영합니다. 완성도보다 창작과 소통을 중요하게 생각합니다.</p></article>
        </div>
      </section>
      <section className="hv-intro-section hv-intro-community">
        <span className="hv-intro-kicker">HOW TO JOIN</span>
        <h2>참여 방법</h2>
        <div className="hv-intro-pills"><span>1. 훈버스 계정 가입</span><span>2. MY 메뉴에서 채널 개설</span><span>3. 작품 업로드</span><span>4. 시청자와 소통</span></div>
        <p>가입 후 MY 메뉴에서 채널을 만들고, 작품 업로드 메뉴에서 공개 범위와 콘텐츠 정보를 설정할 수 있습니다. 저작권과 초상권 등 게시 권리를 확인한 작품만 등록해 주세요.</p>
      </section>
      <section className="hv-intro-safety">
        <span className="hv-intro-kicker">SAFE CREATION</span>
        <h2>안전하고 책임 있는 창작 활동</h2>
        <p>청소년 이용자는 연령에 맞는 보호 절차와 서비스 정책을 따라야 합니다. 미성년자의 유료 계약, 광고 수익 수령, 정산 또는 결제 관련 절차는 보호자와 함께 확인해야 합니다. 현재 훈버스의 광고 수익·결제·출금 기능은 활성화되어 있지 않습니다.</p>
        <Link href="/terms/">서비스 이용약관</Link> <Link href="/youth-safety/">청소년 보호방침</Link>
      </section>
      <footer className="hv-intro-footer">HOONVERSE · CREATORS WANTED</footer>
    </main>
  );
}
