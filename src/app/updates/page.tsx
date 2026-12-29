import Link from "next/link";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "캐봇 업데이트 로그", description: "캐봇 창작 AI 서비스의 기능 추가와 변경 사항을 확인하세요." };
const entries = [
 { date: "2026.12.29", version: "v2.0.0", title: "창작 AI 작업실로 개편", items: ["채팅 중심 레이아웃과 기기 내 대화 기록 저장", "세계관·캐릭터·시놉시스·대본·스토리보드 창작 도구", "RIFE 4.9 기반 이미지 2장 프레임 보간 작업실 추가", "독립형 소개 페이지와 업데이트 로그 신설"] },
 { date: "2026.12.27", version: "v1.1.0", title: "로컬 언어 모델 실험 기능", items: ["WebLLM 기반 Qwen2.5 0.5B 모델 실행", "PDF·TXT·MD·CSV·JSON·XML 자료 첨부 지원"] },
 { date: "2026.12.21", version: "v1.0.0", title: "캐봇 서비스 공개", items: ["훈버스 창작 세계관 대화 도우미 페이지", "기기 내 오픈소스 모델 실행 구조"] }
];
export default function UpdatesPage() {
 return <main className="caebot-page caebot-updates-page"><header className="caebot-header"><Link href="/chatbot/" className="caebot-back">← 캐봇 작업실</Link><div className="caebot-brand-lockup"><span className="caebot-brand-mark">✦</span><div><span className="caebot-eyebrow">RELEASE NOTES</span><h1>업데이트 로그</h1><p>캐봇의 새로운 기능과 개선 사항</p></div></div><Link href="/chatbot/about/" className="caebot-about-link">서비스 소개 ↗</Link></header><section className="caebot-updates-content"><div className="caebot-about-hero"><span className="caebot-eyebrow">CHANGELOG</span><h2>창작 도구의<br/><em>진화 기록.</em></h2><p>기능의 실제 제공 범위와 실험적 기능을 구분해 기록합니다.</p></div>{entries.map((entry) => <article className="caebot-update-entry" key={entry.version}><div><span>{entry.date}</span><b>{entry.version}</b></div><h2>{entry.title}</h2><ul>{entry.items.map((item) => <li key={item}>{item}</li>)}</ul></article>)}<p className="caebot-update-footnote">※ 브라우저·기기별 지원 범위가 다를 수 있습니다. 영상 보간 모델은 첫 실행 시 별도 다운로드가 필요합니다.</p></section><footer className="caebot-footer">CAEBOT · 업데이트 로그</footer></main>;
}
