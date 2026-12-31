"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { FormEvent } from "react";
import {
  collection, doc, getDoc, getDocs, limit, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where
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
  outputKey?: string | null;
  errorCode?: string | null;
  createdAt?: { seconds: number };
  attemptCount?: number;
};

const uploadEndpoint = process.env.NEXT_PUBLIC_AI_VIDEO_UPLOAD_URL?.replace(/\/$/, "") ?? "";

export default function AiVideoPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [channels, setChannels] = useState<ChannelOption[]>([]);
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [downloadUrls, setDownloadUrls] = useState<Record<string, string>>({});
  const [channelId, setChannelId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [inputRightsConfirmed, setInputRightsConfirmed] = useState(false);
  const [publishingId, setPublishingId] = useState("");
  const [kidsCreator, setKidsCreator] = useState(false);

  useEffect(() => {
    if (!auth) { setAuthReady(true); return; }
    return onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setChannels([]);
      setJobs([]);
      if (!nextUser || !db) return;
      try {
        const [channelSnap, profileSnap] = await Promise.all([
          getDocs(query(collection(db, "channels"), where("ownerUid", "==", nextUser.uid), limit(30))),
          getDoc(doc(db, "users", nextUser.uid)),
        ]);
        const owned = channelSnap.docs.map((entry) => ({ id: entry.id, ...entry.data() } as ChannelOption));
        setChannels(owned);
        if (owned[0]) setChannelId(owned[0].id);
        setKidsCreator(profileSnap.data()?.kidsAccountStatus === "approved");
      } catch {
        setNotice("채널 정보를 불러오지 못했습니다. Firestore 권한과 연결 상태를 확인해 주세요.");
      }
    });
  }, []);

  useEffect(() => {
    if (!user || !db) return;
    const jobsQuery = query(collection(db, "aiVideoJobs"), where("ownerUid", "==", user.uid), limit(40));
    return onSnapshot(jobsQuery, (snapshot) => {
      const items = snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() } as VideoJob));
      items.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
      setJobs(items);
    }, () => setNotice("AI 영상 작업 목록을 불러오지 못했습니다. Firestore 규칙을 확인해 주세요."));
  }, [user]);

  useEffect(() => {
    if (!user || !uploadEndpoint) return;
    const pending = jobs.filter((job) => job.status === "completed" && job.outputKey && !downloadUrls[job.id]);
    pending.forEach(async (job) => {
      try {
        const token = await user.getIdToken();
        const response = await fetch(uploadEndpoint + "/download-url", {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ key: job.outputKey }),
        });
        if (!response.ok) return;
        const payload = await response.json() as { url?: string };
        if (payload.url) setDownloadUrls((current) => ({ ...current, [job.id]: payload.url! }));
      } catch {
        // A signed preview link can be requested again after a later state change or page refresh.
      }
    });
  }, [jobs, user, downloadUrls]);

  useEffect(() => {
    if (!imageFile) { setImagePreview(""); return; }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const activeJobs = useMemo(() => jobs.filter((job) => job.status === "queued" || job.status === "processing").length, [jobs]);

  async function submitGeneration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db) return setNotice("로그인 후 이용할 수 있습니다.");
    if (!prompt.trim() || prompt.trim().length > 1200) return setNotice("프롬프트를 1~1,200자로 입력해 주세요.");
    if (imageFile && !inputRightsConfirmed) return setNotice("첨부 이미지의 저작권·초상권 등 이용 권리를 먼저 확인해 주세요.");
    if (!uploadEndpoint) return setNotice("AI 영상 업로드 서버 주소가 아직 설정되지 않았습니다.");
    if (imageFile && (!["image/jpeg", "image/png", "image/webp"].includes(imageFile.type) || imageFile.size > 10 * 1024 * 1024)) {
      return setNotice("시작 이미지는 JPG, PNG, WebP 형식이며 10MB 이하여야 합니다.");
    }
    if (activeJobs >= 2) return setNotice("동시에 대기/생성할 수 있는 작업은 2개까지입니다. 기존 작업이 끝난 뒤 다시 요청해 주세요.");
    setBusy(true);
    setNotice("작업을 등록하고 있습니다.");
    try {
      let inputImageKey: string | null = null;
      if (imageFile) {
        const token = await user.getIdToken();
        const response = await fetch(uploadEndpoint + "/uploads", {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": imageFile.type },
          body: imageFile,
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.error || `image-upload-${response.status}`);
        }
        const payload = await response.json() as { key?: string };
        if (!payload.key || !payload.key.startsWith(`ai-video-input/${user.uid}/`)) throw new Error("invalid-upload-response");
        inputImageKey = payload.key;
      }
      const jobRef = doc(collection(db, "aiVideoJobs"));
      const usageRef = doc(db, "aiVideoUsage", user.uid);
      await runTransaction(db, async (transaction) => {
        const usageSnapshot = await transaction.get(usageRef);
        const activeCount = Number(usageSnapshot.data()?.activeJobs ?? 0);
        if (activeCount >= 2) throw new Error("active-job-limit");
        transaction.set(usageRef, { activeJobs: activeCount + 1, updatedAt: serverTimestamp() }, { merge: true });
        transaction.set(jobRef, {
        ownerUid: user.uid,
        mode: inputImageKey ? "image-to-video" : "text-to-video",
        model: "Wan2.2-TI2V-5B",
        prompt: prompt.trim(),
        inputImageKey,
        status: "queued",
        progress: 0,
        outputKey: null,
        outputUrl: null,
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
      setImageFile(null);
      setInputRightsConfirmed(false);
      setRightsConfirmed(false);
      setNotice("생성 작업이 대기열에 등록되었습니다. GPU 워커가 실행 중일 때 순서대로 처리됩니다.");
    } catch (error) {
      const code = error instanceof Error ? error.message : "unknown";
      setNotice(`작업 등록에 실패했습니다: ${code}`);
    } finally {
      setBusy(false);
    }
  }

  async function publishJob(job: VideoJob, destination: "shorts" | "anime") {
    if (!user || !db || !job.outputKey || !channelId) {
      setNotice("게시할 영상과 내 채널을 먼저 확인해 주세요.");
      return;
    }
    if (!rightsConfirmed) {
      setNotice("게시 전 저작권·초상권 등 권리 확인 항목에 동의해 주세요.");
      return;
    }
    const selectedChannel = channels.find((item) => item.id === channelId);
    if (!selectedChannel) return setNotice("본인 소유 채널을 선택해 주세요.");
    setPublishingId(job.id);
    try {
      const profile = await getDoc(doc(db, "users", user.uid));
      const isKids = profile.data()?.kidsAccountStatus === "approved";
      const moderationNote = isKids
        ? "키즈 크리에이터 작품은 별도 운영자 검수 후 공개됩니다."
        : "AI 생성 영상입니다. 운영자 검수 후 공개됩니다.";
      const title = job.prompt.trim().slice(0, 80) || "AI 생성 영상";
      if (destination === "shorts") {
        const shortRef = doc(collection(db, "shorts"));
        const storagePath = "";
        const videoURL = `${uploadEndpoint}/public/shorts/${shortRef.id}`;
        await setDoc(shortRef, {
          title,
          caption: job.prompt.slice(0, 500),
          videoURL,
          storagePath,
          ownerUid: user.uid,
          ownerName: user.displayName || "크리에이터",
          channelId: selectedChannel.id,
          channelName: selectedChannel.name,
          musicTitle: "",
          musicURL: "",
          remixOfId: "",
          hoonverseOriginal: false,
          kidsSafe: isKids,
          moderationStatus: "manual_review",
          moderationNote,
          aiUsed: true,
          aiVideoJobId: job.id,
          aiVideoOutputKey: job.outputKey,
          createdAt: serverTimestamp(),
        });
      } else {
        const workRef = doc(collection(db, "works"));
        const storagePath = `r2://${job.outputKey}`;
        const videoURL = `${uploadEndpoint}/public/works/${workRef.id}`;
        await setDoc(workRef, {
          title,
          description: job.prompt.slice(0, 500),
          category: "anime",
          permalinkCode: workRef.id.slice(-8).toUpperCase(),
          channelId: selectedChannel.id,
          channelName: selectedChannel.name,
          ownerUid: user.uid,
          ownerName: user.displayName || "크리에이터",
          fileUrl: videoURL,
          storagePath,
          fileType: "video/mp4",
          youtubeId: "",
          thumbnailURL: "",
          remixOfId: "",
          visibility: "public",
          kidsSafe: isKids,
          hoonverseOriginal: false,
          published: false,
          aiUsed: true,
          moderationStatus: "manual_review",
          moderationNote,
          copyrightDeclaration: "creator-confirmed",
          copyrightReviewStatus: "precheck-pending",
          copyrightReviewNote: "창작자 권리 확인 완료. 운영자 검수 대기 중입니다.",
          aiVideoJobId: job.id,
          aiVideoOutputKey: job.outputKey,
          createdAt: serverTimestamp(),
        });
      }
      await setDoc(doc(db, "aiVideoJobs", job.id), { publishState: "submitted", updatedAt: serverTimestamp() }, { merge: true });
      setRightsConfirmed(false);
      setNotice(destination === "shorts"
        ? "숏카 게시물이 운영자 검수 대기 상태로 등록되었습니다."
        : "창작 애니 작품이 운영자 검수 대기 상태로 등록되었습니다.");
    } catch (error) {
      const code = error instanceof Error ? error.message : "unknown";
      setNotice(`게시 등록에 실패했습니다: ${code}. 채널 소유권과 Firestore 규칙을 확인해 주세요.`);
    } finally {
      setPublishingId("");
    }
  }

  if (!authReady) return <main className="hv-ai-video-page"><p>훈버스 계정을 확인하고 있습니다…</p></main>;

  return (
    <main className="hv-ai-video-page">
      <header className="hv-ai-video-header">
        <Link href="/" className="hv-ai-video-back">← 훈버스 홈</Link>
        <span className="hv-ai-video-eyebrow">HOONVERSE CREATOR LAB</span>
        <h1>AI 비디오 스튜디오</h1>
        <p>Wan 2.2 오픈 모델로 텍스트 또는 시작 이미지에서 창작 영상을 만들어 보세요.</p>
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
              <label className="hv-ai-video-label">영상 설명 프롬프트<textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={1200} rows={5} placeholder="예: 귀여운 작은 여우가 봄날 벚꽃길을 천천히 걷는다. 파스텔 색감, 부드러운 카메라 이동, 따뜻한 TV 애니메이션 분위기." required /></label>
              <div className="hv-ai-video-upload">
                <label className="hv-ai-video-label">시작 이미지 (선택사항 · 첨부하면 Image-to-Video)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setImageFile(event.target.files?.[0] ?? null)} /></label>
                {imagePreview && <img src={imagePreview} alt="시작 이미지 미리보기" />}
                {imageFile && <label className="hv-ai-video-rights"><input type="checkbox" checked={inputRightsConfirmed} onChange={(event) => setInputRightsConfirmed(event.target.checked)} /> 첨부한 이미지에 대한 이용 권한이 있으며, 타인의 사진·개인정보를 허락 없이 사용하지 않았습니다.</label>}
              </div>
              <p className="hv-ai-video-hint">이미지를 첨부하지 않으면 Text-to-Video로 생성합니다. 현재는 단일 GPU 작업만 처리하며 무료 GPU 사용량에 따라 대기 시간이 달라집니다.</p>
              <button className="hv-ai-video-button primary" disabled={busy || !prompt.trim()}>{busy ? "작업 등록 중…" : "✦ AI 영상 생성 요청"}</button>
            </form>
          </section>

          <section className="hv-ai-video-panel">
            <div className="hv-ai-video-panel-title"><div><span>MY VIDEO LIBRARY</span><h2>내 AI 영상 보관함</h2></div><small>{jobs.length}개 작업</small></div>
            {jobs.length === 0 ? <p className="hv-ai-video-empty">아직 생성한 영상이 없습니다. 첫 번째 영상을 만들어 보세요.</p> : (
              <div className="hv-ai-video-jobs">
                {jobs.map((job) => (
                  <article className="hv-ai-video-job" key={job.id}>
                    <div className="hv-ai-video-job-head">
                      <b>{job.mode === "image-to-video" ? "이미지 기반 생성" : "텍스트 기반 생성"}</b>
                      <span data-status={job.status}>{job.status === "queued" ? "대기 중" : job.status === "processing" ? "생성 중" : job.status === "completed" ? "완료" : job.status === "failed" ? "실패" : "취소됨"}</span>
                    </div>
                    <p>{job.prompt}</p>
                    {(job.status === "queued" || job.status === "processing") && <div className="hv-ai-video-progress"><i style={{ width: `${Math.max(5, Math.min(100, job.progress ?? 5))}%` }} /></div>}
                    {job.status === "failed" && <small className="hv-ai-video-error">오류 코드: {job.errorCode || "generation_failed"} · GPU 워커가 다시 실행된 뒤 재요청할 수 있습니다.</small>}
                    {job.status === "completed" && job.outputKey && (
                      <>
                        {downloadUrls[job.id] ? <><video src={downloadUrls[job.id]} controls playsInline preload="metadata" /><a className="hv-ai-video-download" href={downloadUrls[job.id]} target="_blank" rel="noreferrer">임시 영상 링크 열기 ↗</a></> : <p className="hv-ai-video-hint">보안 미리보기 링크를 준비하고 있습니다…</p> }
                        <div className="hv-ai-video-publish">
                          <label className="hv-ai-video-label">게시할 내 채널<select value={channelId} onChange={(event) => setChannelId(event.target.value)}><option value="">채널 선택</option>{channels.map((channel) => <option value={channel.id} key={channel.id}>{channel.name}</option>)}</select></label>
                          <label className="hv-ai-video-rights"><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} /> 입력 이미지와 프롬프트, 생성 결과에 대해 필요한 이용 권리를 확인했으며 타인의 권리를 침해하지 않습니다.</label>
                          <div className="hv-ai-video-actions">
                            <button type="button" className="hv-ai-video-button" disabled={publishingId === job.id || !channelId || !rightsConfirmed || !downloadUrls[job.id]} onClick={() => publishJob(job, "shorts")}>숏카 게시</button>
                            <button type="button" className="hv-ai-video-button" disabled={publishingId === job.id || !channelId || !rightsConfirmed} onClick={() => publishJob(job, "anime")}>창작 애니 게시</button>
                          </div>
                          <small>게시물은 기본적으로 비공개 검수 대기 상태이며 운영자 승인 후 공개됩니다{kidsCreator ? " (키즈 계정 별도 검수 적용)" : ""}.</small>
                        </div>
                      </>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {notice && <div className="hv-ai-video-notice" role="status">{notice}</div>}
      <footer className="hv-ai-video-footer">Model: Wan2.2-TI2V-5B · Apache-2.0 · GPU availability is not guaranteed</footer>
    </main>
  );
}
