import { firebaseProjectId, isFirebaseConfigured } from "@/lib/firebase";

const categories = ["전체", "애니메이션", "영화·영상", "웹툰·만화", "도서", "음악"];

const works = [
  { type: "ANIMATION", title: "꿈을 먹는 시계탑", creator: "HOON 카툰 스튜디오", note: "창작 애니메이션 · 판타지", art: "clock" },
  { type: "SHORT FILM", title: "새로운 이야기의 시작", creator: "HOON ORIGINALS", note: "오리지널 단편 · 공개 예정", art: "story" },
  { type: "MUSIC", title: "MUSIC ON", creator: "크리에이터 뮤직", note: "창작자를 위한 사운드 라이브러리", art: "music" }
];

export default function HomePage() {
  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="훈버스 홈"><span className="brand-mark">H</span><span>HOONIVERSE</span></a>
        <nav className="desktop-nav" aria-label="주요 메뉴">
          <a className="active" href="#home">홈</a><a href="#discover">탐색</a><a href="#library">보관함</a><a href="#music">MUSIC ON</a>
        </nav>
        <div className="top-actions"><button className="icon-button" aria-label="검색">⌕</button><button className="login-button">로그인</button></div>
      </header>

      <section className="hero" id="home">
        <div className="hero-copy">
          <span className="eyebrow"><i /> THE CREATOR UNIVERSE</span>
          <h1>상상이 작품이 되는 곳,<br /><em>훈버스</em>에서 시작하세요.</h1>
          <p>애니메이션부터 영화, 만화와 음악까지.<br />크리에이터의 이야기가 모이고 이어지는 창작 유니버스.</p>
          <div className="hero-actions"><a className="primary-button" href="#discover">작품 둘러보기 <span>↗</span></a><a className="text-link" href="#creator">크리에이터 공간 알아보기</a></div>
        </div>
        <div className="hero-art" aria-label="훈버스 크리에이터 유니버스 그래픽">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="planet planet-main">H<span>+</span></div><div className="planet planet-small">✦</div><div className="spark spark-one">✧</div><div className="spark spark-two">✦</div><div className="art-caption">CREATE YOUR<br />OWN UNIVERSE</div>
        </div>
        <div className="hero-foot"><span>01 / CREATOR UNIVERSE</span><span>SCROLL TO EXPLORE ↓</span></div>
      </section>

      <section className="section" id="discover">
        <div className="section-heading"><div><span className="eyebrow">DISCOVER</span><h2>새로운 세계를 탐험해 보세요.</h2><p>다양한 크리에이터의 작품을 한곳에서 만나보세요.</p></div><a className="text-link" href="#library">전체 작품 보기 ↗</a></div>
        <div className="category-row">{categories.map((category, index) => <button className={index === 0 ? "category selected" : "category"} key={category}>{category}</button>)}</div>
        <div className="work-grid">{works.map((work) => <article className="work-card" key={work.title}>
          <div className={`work-art ${work.art}`}><span className="work-type">{work.type}</span><span className="art-symbol">{work.art === "clock" ? "◷" : work.art === "music" ? "♫" : "✧"}</span><span className="art-label">{work.art === "clock" ? "DREAMS / TIME / MAGIC" : work.art === "music" ? "SOUND OF CREATORS" : "A STORY UNFOLDS"}</span></div>
          <div className="work-info"><div><h3>{work.title}</h3><p>{work.creator}</p></div><span className="arrow">↗</span><small>{work.note}</small></div>
        </article>)}</div>
      </section>

      <section className="creator-banner" id="creator"><div><span className="eyebrow">FOR CREATORS</span><h2>당신의 작품을 위한<br /><em>새로운 무대.</em></h2><p>작품을 공개하고, 채널을 운영하고, 팬들과 소통해 보세요.</p></div><a className="outline-button" href="#creator">크리에이터 시작하기 ↗</a><div className="banner-orb" /></section>

      <section className="section lower-section" id="library"><div className="section-heading"><div><span className="eyebrow">YOUR UNIVERSE</span><h2>나만의 창작 세계를 만들어 보세요.</h2><p>훈버스의 크리에이터 기능은 차근차근 확장됩니다.</p></div></div><div className="feature-grid"><div className="feature"><span>✦ 01</span><h3>나의 채널</h3><p>작품과 소식을 모아 나만의 채널을 운영하세요.</p></div><div className="feature"><span>✧ 02</span><h3>작품 라이브러리</h3><p>애니메이션, 영상, 도서와 음악을 한곳에서 관리하세요.</p></div><div className="feature" id="music"><span>♫ 03</span><h3>MUSIC ON</h3><p>창작 음악을 발견하고 나만의 사운드를 공유하세요.</p></div></div></section>

      <footer className="footer"><a className="brand" href="#"><span className="brand-mark">H</span><span>HOONIVERSE</span></a><span>© HOONIVERSE · THE CREATOR UNIVERSE</span><span className="system-state">{isFirebaseConfigured ? "FIREBASE READY" : `PROJECT · ${firebaseProjectId ?? "SETUP REQUIRED"}`}</span></footer>
    </main>
  );
}
