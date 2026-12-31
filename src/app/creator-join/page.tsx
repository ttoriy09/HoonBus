import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "크리에이터 제1기 모집 | 훈버스 HOONVERSE",
  description: "애니메이션, 창작 영화, 웹툰·만화, 음악, 디지털 도서를 만드는 첫 번째 훈버스 크리에이터를 모집합니다.",
  alternates: { canonical: "/creator-join/" }
};

const fields = [
  ["✦", "애니메이션·영상", "직접 만든 애니메이션, 단편 영화, 숏폼과 영상 작품"],
  ["▤", "웹툰·만화·도서", "창작 만화, 일러스트북, PDF 도서와 연재 작품"],
  ["♫", "음악·사운드", "직접 제작했거나 게시 권리를 보유한 오리지널 음악"],
  ["✧", "새로운 도전을 하는 창작자", "첫 작품을 준비하는 초보 창작자도 환영합니다."]
];

export default function CreatorJoinPage() {
  return (
    <main className="hv-intro-page hv-creator-join-page">
      <header className="hv-intro-header">
        <Link href="/" className="hv-intro-brand"><span>✦</span> 훈버스 <b>HOONVERSE</b></Link>
        <Link href="/" className="hv-intro-back">홈으로 돌아가기 ↗</Link>
      </header>
      <section className="hv-intro-hero">
        <span className="hv-intro-kicker">HOONVERSE · CREATOR RECRUITMENT 01</span>
        <h1>당신의 상상이<br/><em>훈버스의 첫 번째 별이 됩니다!</em></h1>
        <p>훈버스의 시작을 함께할 제1기 크리에이터를 모집합니다. 별도의 신청서 제출 없이 계정을 만든 뒤 MY 메뉴에서 채널을 개설하고 첫 작품을 올리면 창작 활동을 시작할 수 있습니다.</p>
        <Link href="/?join=creator" className="hv-intro-cta">계정 만들고 크리에이터 시작하기 <span>→</span></Link>
        <div className="hv-intro-orbit"><div>H<span>✦</span></div><i>CREATE · SHARE · CONNECT</i></div>
      </section>
      <section className="hv-intro-section">
        <span className="hv-intro-kicker">OPEN TO CREATORS</span>
        <h2>모집 분야</h2>
        <div className="hv-intro-grid">
          {fields.map(([icon, title, desc]) => <article key={title}><b>{icon}</b><h3>{title}</h3><p>{desc}</p></article>)}
        </div>
      </section>
      <section className="hv-intro-section hv-intro-community">
        <span className="hv-intro-kicker">HOW TO JOIN</span>
        <h2>참여 방법</h2>
        <div className="hv-intro-pills"><span>1. 훈버스 계정 가입</span><span>2. MY 메뉴에서 채널 개설</span><span>3. 작품 업로드</span><span>4. 시청자와 소통</span></div>
        <p>현재 제1기 모집은 별도 심사형 신청서가 아닌 크리에이터 시작 안내입니다. 계정 가입 → MY 메뉴에서 채널 개설 → 작품 업로드 순서로 진행해 주세요. 본인이 만들었거나 게시 권리를 보유한 작품만 등록해 주세요.</p>
      </section>
      <section className="hv-intro-safety">
        <span className="hv-intro-kicker">SAFE CREATION</span>
        <h2>안전한 창작 활동을 약속합니다</h2>
        <p>청소년 창작자도 연령에 맞는 보호 절차와 서비스 정책을 준수하며 참여할 수 있습니다. 보호자 동의나 확인이 필요한 절차는 보호자와 함께 진행해 주세요. 미성년자의 유료 계약, 광고·협찬, 결제, 수익 수령 및 정산은 보호자의 확인과 참여가 필요합니다.</p>
        <p>현재 훈버스의 창작자 광고 수익·결제·출금 기능은 활성화되어 있지 않습니다. 제1기 모집은 가입과 창작 활동을 위한 안내이며, 수익이나 노출을 보장하지 않습니다.</p>
        <Link href="/terms/">서비스 이용약관</Link> · <Link href="/youth-safety/">청소년 보호방침</Link>
      </section>
      <footer className="hv-intro-footer">HOONVERSE · CREATOR RECRUITMENT 01</footer>
    </main>
  );
}
