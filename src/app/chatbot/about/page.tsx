import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "캐봇 소개",
  description: "훈버스 캐봇은 창작 세계관을 탐험하고 설정을 정리하는 기기 로컬 AI 대화 서비스입니다."
};

export default function CaebotAboutPage() {
  return (
    <main className="caebot-page caebot-about-page">
      <header className="caebot-header">
        <Link href="/chatbot/" className="caebot-back">← 캐봇으로</Link>
        <div><span className="caebot-eyebrow">ABOUT CAEBOT</span><h1>✦ 캐봇 소개</h1><p>창작자의 세계를 이해하고 함께 탐험하는 로컬 AI 대화 도우미</p></div>
        <span className="caebot-local-tag">HOONVERSE AI</span>
      </header>
      <section className="caebot-about-content">
        <article><span>01 · PURPOSE</span><h2>창작 세계관을 위한 대화 공간</h2><p>캐봇은 훈버스의 애니메이션, 영화, 만화, 소설 등 창작 작품의 인물·장소·사건·설정을 바탕으로 아이디어를 정리하고 질문을 주고받는 실험적 AI 서비스입니다.</p></article>
        <article><span>02 · ON-DEVICE AI</span><h2>무료 오픈소스 모델의 기기 내 실행</h2><p>WebLLM과 Qwen 계열 모델을 활용해 지원되는 브라우저에서 추론을 수행합니다. 첫 실행에는 모델 다운로드가 필요하며, 기기 성능과 WebGPU 지원 여부에 따라 사용이 제한될 수 있습니다.</p></article>
        <article><span>03 · PRIVACY</span><h2>대화와 첨부 자료</h2><p>현재 대화는 브라우저 메모리에서 처리하며 서버에 대화 내역을 저장하지 않습니다. 텍스트 파일 첨부는 기기에서 읽어 현재 대화 문맥에 넣습니다. 대화 기록 UI는 출시 예정이며, 저장 기능이 실제 제공되기 전에는 기록이 보존된다고 안내하지 않습니다.</p></article>
        <article><span>04 · LIMITS</span><h2>공식 설정은 창작자가 결정합니다</h2><p>캐봇의 응답은 틀릴 수 있습니다. 제공되지 않은 설정은 추측으로 채우지 않도록 설계했지만, 결과를 공식 설정으로 확정하기 전에 창작자가 검토해야 합니다.</p></article>
        <Link href="/chatbot/" className="caebot-start caebot-about-cta">캐봇 시작하기 →</Link>
      </section>
    </main>
  );
}
