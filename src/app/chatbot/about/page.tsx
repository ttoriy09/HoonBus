import Link from "next/link";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "캐봇 소개", description: "캐봇은 기기 내 오픈소스 AI로 세계관, 캐릭터, 스토리, 대본과 영상 제작을 돕는 독립형 창작 AI 서비스입니다." };
export default function CaebotAboutPage() {
 return <main className="caebot-page caebot-about-page">
  <header className="caebot-header"><Link href="/" className="caebot-back">← 훈버스로 나가기</Link><div className="caebot-brand-lockup"><span className="caebot-brand-mark">✦</span><div><span className="caebot-eyebrow">ABOUT CAEBOT</span><h1>CAEBOT <small>창작 AI 서비스</small></h1><p>사용자 편의성을 위하여! 비용 걱정 없는 창작 환경 구축!</p></div></div><nav className="caebot-service-nav"><Link className="caebot-about-link" href="/updates/">업데이트 로그 ↗</Link><Link className="caebot-home-link" href="/">훈버스 홈 ↗</Link></nav></header>
  <section className="caebot-about-hero"><span className="caebot-eyebrow">IDEA · STORY · FRAME · VIDEO</span><h2>창작의 시작부터<br/><em>완성까지 한곳에서.</em></h2><p>캐봇은 단순한 질문·답변을 넘어 창작 기획, 세계관 정리, 캐릭터 개발, 대본과 스토리보드, 이미지 기반 영상 제작까지 연결하는 창작 AI 서비스입니다.</p><Link href="/chatbot/" className="caebot-start">창작 작업실 열기 →</Link></section>
  <section className="caebot-about-grid">
   <article><span>01 / CREATIVE CHAT</span><h2>창작 중심 대화</h2><p>시놉시스, 캐릭터 프로필, 세계관 바이블, 장면별 대본, 카메라 구도와 이미지 생성 프롬프트를 대화로 설계합니다. 대화방은 이 기기의 브라우저에 자동 저장됩니다.</p></article>
   <article><span>02 / FRAME TO VIDEO</span><h2>두 이미지 사이를 연결</h2><p>시작 이미지와 끝 이미지를 입력하면 RIFE 프레임 보간 모델이 중간 프레임을 추론하고, 브라우저에서 영상 파일로 인코딩합니다. 원본 이미지와 생성 프레임은 서버에 업로드하지 않습니다.</p></article>
   <article><span>03 / ON-DEVICE AI</span><h2>기기 하드웨어에서 실행</h2><p>언어 모델은 WebLLM, 영상 보간은 ONNX Runtime Web과 RIFE 오픈소스 모델을 사용합니다. 호환 브라우저와 GPU가 필요하며, 기기 성능·메모리·모델 다운로드 시간에 따라 처리 속도가 달라집니다.</p></article>
   <article><span>04 / PRIVACY & CONTROL</span><h2>사용자가 직접 관리</h2><p>채팅 기록은 현재 브라우저 저장소에 보관되며, 대화 내보내기와 삭제를 지원합니다. 브라우저 데이터 삭제 시 기록도 사라질 수 있고, 다른 기기와 자동 동기화되지는 않습니다.</p></article>
  </section>
  <section className="caebot-about-bottom"><h2>창작자의 작업 흐름을 하나로</h2><p>사용자 편의성을 위하여! 비용 걱정 없는 창작 환경 구축!</p><Link href="/frame-studio/" className="caebot-tool-link">프레임 투 비디오 시작 ↗</Link></section>
  <footer className="caebot-footer">CAEBOT · 훈버스와 별도 경로로 운영되는 창작 도구 서비스</footer>
 </main>;
}
