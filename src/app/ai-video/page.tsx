"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { FormEvent } from "react";
import {
  collection, doc, getDocs, limit, onSnapshot, query, runTransaction, serverTimestamp, where
} from "firebase/firestore";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth, db } from "@/lib/firebase";

type ChannelOption = { id: string; name: string; ownerUid: string };
type VideoJob = {
  id: string;
  ownerUid: string;
  mode: "text-to-video" | "image-to-video";
  prompt: string;
  status: "queued" | "processing" | "completed" | "failed" | "cancelled";
  progress?: number;
  outputDrivePath?: string | null;
  outputDriveUrl?: string | null;
  errorCode?: string | null;
  createdAt?: { seconds: number };
};

export default function AiVideoPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!auth) { setAuthReady(true); return; }
    return onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setJobs([]);
    });
  }, []);

  useEffect(() => {
    if (!user || !db) return;
    const jobsQuery = query(collection(db, "aiVideoJobs"), where("ownerUid", "==", user.uid), limit(40));
    return onSnapshot(jobsQuery, (snapshot) => {
      const items = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() } as VideoJob));
      items.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setJobs(items);
    }, () => setNotice("AI 영상 작업 목록을 불러오지 못했습니다. Firestore 권한을 확인해 주세요."));
  }, [user]);

  const activeJobs = useMemo(() => jobs.filter((job) => job.status === "queued" || job.status === "processing").length, [jobs]);

  async function submitGeneration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db) return setNotice("로그인 후 이용할 수 있습니다.");
    if (!prompt.trim() || prompt.trim().length > 1200) return setNotice("프롬프트를 1~1,200자로 입력해 주세요.");
    if (activeJobs >= 2) return setNotice("동시에 대기/생성할 수 있는 작업은 2개까지입니다.");
    setBusy(true);
    setNotice("작업을 등록하고 있습니다.");
    try {
      const jobRef = doc(collection(db, "aiVideoJobs"));
      const usageRef = doc(db, "aiVideoUsage", user.uid);
      await runTransaction(db, async (transaction) => {
        const usageSnapshot = await transaction.get(usageRef);
        const activeCount = Number(usageSnapshot.data()?.activeJobs ?? 0);
        if (activeCount >= 2) throw new Error("active-job-limit");
        transaction.set(usageRef, { activeJobs: activeCount + 1, updatedAt: serverTimestamp() }, { merge: true });
        transaction.set(jobRef, {
          ownerUid: user.uid,
          mode: "text-to-video",
          model: "Wan2.2-TI2V-5B",
          prompt: prompt.trim(),
          inputImageKey: null,
          status: "queued",
          progress: 0,
          outputKey: null,
          outputUrl: null,
          outputDrivePath: null,
          outputDriveUrl: null,
          errorCode: null,
          attemptCount: 0,
          workerId: null,
          publishState: "private",
          activeCountReleased: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      setPrompt("");
      setNotice("생성 작업이 대기열에 등록되었습니다. 무료 Colab GPU 워커가 실행 중일 때 처리됩니다.");
    } catch (error) {
      const code = error instanceof Error ? error.message : "unknown";
      setNotice(`작업 등록에 실패했습니다: ${code}`);
    } finally {
      setBusy(false);
    }
  }

  if (!authReady) return <main className="hv-ai-video-page"><p>훈버스 계정을 확인하고 있습니다…</p></main>;

  return (
    <main className="hv-ai-video-page">
      <header className="hv-ai-video-header">
        <Link href="/" className="hv-ai-video-back">← 훈버스 홈</Link>
        <span className="hv-ai-video-eyebrow">HOONVERSE CREATOR LAB</span>
        <h1>AI 비디오 스튜디오</h1>
        <p>Wan 2.2 오픈 모델로 텍스트에서 창작 영상을 만드는 무료 우선 실험 기능입니다.</p>
      </header>

      {!user ? (
        <section className="hv-ai-video-panel">
          <h2>로그인이 필요합니다</h2>
          <p>훈버스에 로그인한 뒤 AI 영상 생성 기능을 이용할 수 있습니다.</p>
          <Link className="hv-ai-video-button primary" href="/">훈버스 홈에서 로그인하기</Link>
        </section>
      ) : (
        <>
          <section className="hv-ai-video-panel">
            <div className="hv-ai-video-panel-title"><div><span>CREATE</span><h2>새 영상 만들기</h2></div><small>대기 중 {activeJobs}개</small></div>
            <form onSubmit={submitGeneration}>
              <label className="hv-ai-video-label">영상 설명 프롬프트
                <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={1200} rows={5} placeholder="예: 귀여운 작은 여우가 봄날 벚꽃길을 천천히 걷는다. 파스텔 색감, 부드러운 카메라 이동, 따뜻한 TV 애니메이션 분위기." required />
              </label>
              <p className="hv-ai-video-hint">현재 무료 우선 1차 버전은 텍스트 기반 생성(T2V)부터 지원합니다. 이미지 기반 생성(I2V)은 Google Drive 파일 선택·권한 연결을 안전하게 구현한 뒤 추가합니다.</p>
              <button className="hv-ai-video-button primary" disabled={busy || !prompt.trim()}>{busy ? "작업 등록 중…" : "✦ AI 영상 생성 요청"}</button>
            </form>
          </section>

          <section className="hv-ai-video-panel">
            <div className="hv-ai-video-panel-title"><div><span>MY VIDEO LIBRARY</span><h2>내 AI 영상 보관함</h2></div><small>{jobs.length}개 작업</small></div>
            {jobs.length === 0 ? <p className="hv-ai-video-empty">아직 생성한 영상이 없습니다.</p> : (
              <div className="hv-ai-video-jobs">
                {jobs.map((job) => (
                  <article className="hv-ai-video-job" key={job.id}>
                    <div className="hv-ai-video-job-head">
                      <b>텍스트 기반 생성</b>
                      <span data-status={job.status}>{job.status === "queued" ? "대기 중" : job.status === "processing" ? "생성 중" : job.status === "completed" ? "완료" : job.status === "failed" ? "실패" : "취소됨"}</span>
                    </div>
                    <p>{job.prompt}</p>
                    {(job.status === "queued" || job.status === "processing") && <div className="hv-ai-video-progress"><i style={{ width: `${Math.max(5, Math.min(100, job.progress ?? 5))}%` }} /></div>}
                    {job.status === "failed" && <small className="hv-ai-video-error">오류 코드: {job.errorCode || "generation_failed"} · 무료 GPU가 할당되지 않았거나 메모리가 부족할 수 있습니다.</small>}
                    {job.status === "completed" && (
                      <div className="hv-ai-video-hint">
                        <b>Google Drive 저장 완료</b>
                        <p>저장 위치: {job.outputDrivePath || "HOONVERSE/AI Videos 폴더"}</p>
                        <a className="hv-ai-video-download" href={job.outputDriveUrl || "https://drive.google.com/drive/my-drive"} target="_blank" rel="noreferrer">Google Drive 열기 ↗</a>
                        <p>파일을 확인한 뒤 내려받고, 훈버스의 기존 업로드 메뉴에서 숏카 또는 창작 애니로 등록해 주세요. 자동 게시 기능은 비공개 파일 공유와 보안 검증을 마친 후 연결합니다.</p>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {notice && <div className="hv-ai-video-notice" role="status">{notice}</div>}
      <footer className="hv-ai-video-footer">Model: Wan2.2-TI2V-5B · Apache-2.0 · 무료 GPU 제공 여부 및 저장 용량은 보장되지 않습니다.</footer>
    </main>
  );
}
