"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
type Recommendation = { id: string; title: string; channelName: string; thumbnailURL?: string; viewsCount?: number };
type Props = { src: string; title: string; poster?: string; recommendations?: Recommendation[]; onSelectRecommendation?: (id: string) => void; onBrowse?: () => void; kidsMode?: boolean };
function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const seconds = Math.floor(value);
  return seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
export default function HoonverseVideoPlayer({ src, title, poster, recommendations = [], onSelectRecommendation, onBrowse, kidsMode = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const adTimerRef = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false), [currentTime, setCurrentTime] = useState(0), [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1), [muted, setMuted] = useState(false), [playbackRate, setPlaybackRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false), [controlsVisible, setControlsVisible] = useState(true), [ended, setEnded] = useState(false);
  const [preRollActive, setPreRollActive] = useState(!kidsMode), [adSeconds, setAdSeconds] = useState(10), [needsUserPlay, setNeedsUserPlay] = useState(false);

  function clearAdTimer() {
    if (adTimerRef.current !== null) { window.clearInterval(adTimerRef.current); adTimerRef.current = null; }
  }
  async function startMainVideo() {
    const video = videoRef.current;
    if (!video) return;
    setPreRollActive(false);
    try { await video.play(); setNeedsUserPlay(false); }
    catch { setNeedsUserPlay(true); setPlaying(false); }
  }
  function skipAd() {
    if (adSeconds > 5) return;
    clearAdTimer();
    void startMainVideo();
  }

  useEffect(() => {
    const video = videoRef.current; if (!video) return;
    const syncTime = () => setCurrentTime(video.currentTime || 0);
    const syncDuration = () => setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    const onPlay = () => { setPlaying(true); setEnded(false); setNeedsUserPlay(false); };
    const onPause = () => setPlaying(false);
    const onEnd = () => { setPlaying(false); setEnded(true); setControlsVisible(true); };
    video.addEventListener("timeupdate", syncTime); video.addEventListener("loadedmetadata", syncDuration); video.addEventListener("durationchange", syncDuration);
    video.addEventListener("play", onPlay); video.addEventListener("pause", onPause); video.addEventListener("ended", onEnd);
    return () => { video.removeEventListener("timeupdate", syncTime); video.removeEventListener("loadedmetadata", syncDuration); video.removeEventListener("durationchange", syncDuration); video.removeEventListener("play", onPlay); video.removeEventListener("pause", onPause); video.removeEventListener("ended", onEnd); };
  }, [src]);

  useEffect(() => {
    clearAdTimer();
    const video = videoRef.current;
    setPlaying(false); setEnded(false); setNeedsUserPlay(false); setCurrentTime(0);
    if (kidsMode) { setPreRollActive(false); return; }
    setPreRollActive(true); setAdSeconds(10);
    let remaining = 10;
    adTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      setAdSeconds(remaining);
      if (remaining <= 0) {
        clearAdTimer();
        setPreRollActive(false);
        if (video) void video.play().then(() => setNeedsUserPlay(false)).catch(() => setNeedsUserPlay(true));
      }
    }, 1000);
    return () => clearAdTimer();
  }, [src, kidsMode]);

  useEffect(() => { const fn = () => setFullscreen(Boolean(document.fullscreenElement)); document.addEventListener("fullscreenchange", fn); return () => document.removeEventListener("fullscreenchange", fn); }, []);
  const hideTimerRef = useRef<number | null>(null);
  function revealControls() {
    setControlsVisible(true);
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = playing && !ended ? window.setTimeout(() => setControlsVisible(false), 3200) : null;
  }
  useEffect(() => {
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    if (playing && !ended) hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3200);
    else { hideTimerRef.current = null; setControlsVisible(true); }
    return () => { if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current); };
  }, [playing, ended]);
  async function togglePlayback() {
    const video = videoRef.current; if (!video || preRollActive) return;
    if (video.paused) { if (video.ended) { video.currentTime = 0; setEnded(false); } try { await video.play(); setNeedsUserPlay(false); } catch { setPlaying(false); } } else video.pause();
  }
  function handleVideoClick() { if (preRollActive) return; if (!controlsVisible) { revealControls(); return; } void togglePlayback(); }
  function changeVolume(next: number) { const video = videoRef.current; const safe = Math.min(1, Math.max(0, next)); setVolume(safe); setMuted(safe === 0); if (video) { video.volume = safe; video.muted = safe === 0; } }
  function toggleMute() { const video = videoRef.current; if (!video) return; const next = !muted; setMuted(next); video.muted = next; if (!next && volume === 0) changeVolume(.7); }
  async function toggleFullscreen() { const shell = shellRef.current; if (!shell) return; try { if (document.fullscreenElement) await document.exitFullscreen(); else await shell.requestFullscreen(); } catch { /* unavailable in embedded browsers */ } }
  function seekBy(amount: number) { const video = videoRef.current; if (!video || !Number.isFinite(video.duration)) return; video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + amount)); setCurrentTime(video.currentTime); }
  function replay() { const video = videoRef.current; if (!video) return; video.currentTime = 0; setEnded(false); void video.play().catch(() => setPlaying(false)); }
  return <div className={"hv-own-player " + (playing ? "is-playing " : "") + (!controlsVisible ? "controls-hidden " : "") + (ended ? "is-ended" : "")} ref={shellRef} onPointerDown={revealControls} onPointerMove={revealControls}>
    <video ref={videoRef} src={src} poster={poster} playsInline preload="metadata" aria-label={title} onClick={handleVideoClick} onDoubleClick={toggleFullscreen} onError={() => setPlaying(false)} />
    {preRollActive && <div className="hv-preroll-overlay" role="dialog" aria-label="훈버스 자체 광고" style={{position:"absolute",inset:0,zIndex:8,display:"flex",alignItems:"center",justifyContent:"center",padding:20,background:"linear-gradient(135deg,rgba(9,12,30,.97),rgba(45,25,82,.96))",color:"#fff",textAlign:"center"}}>
      <div style={{width:"min(100%,560px)",display:"flex",flexDirection:"column",alignItems:"center",gap:12}}>
        <span style={{fontSize:12,letterSpacing:2,opacity:.8}}>AD · 훈버스 자체 홍보</span>
        <img src="/sponsor-banner-01.webp" alt="훈버스 제1기 크리에이터 모집" style={{width:"100%",maxHeight:220,objectFit:"contain",borderRadius:14}} />
        <strong style={{fontSize:"clamp(18px,3vw,26px)"}}>당신의 창작을 훈버스에서 시작해 보세요!</strong>
        <span style={{fontSize:13,opacity:.85}}>애니메이션 · 영화 · 만화 · 음악 · 디지털 도서</span>
        <Link href="/creator-join/" onClick={clearAdTimer} style={{color:"#c4b5fd",fontWeight:700,textDecoration:"underline"}}>제1기 크리에이터 모집 안내 보기 ↗</Link>
        <div style={{display:"flex",alignItems:"center",gap:10,marginTop:4}}>
          <span style={{fontSize:13,opacity:.9}}>광고 종료까지 {adSeconds}초</span>
          <button type="button" onClick={skipAd} disabled={adSeconds>5} style={{padding:"9px 15px",borderRadius:999,border:"1px solid rgba(255,255,255,.45)",background:adSeconds>5?"rgba(255,255,255,.12)":"#fff",color:adSeconds>5?"#ddd":"#24134a",fontWeight:800,cursor:adSeconds>5?"not-allowed":"pointer"}}>{adSeconds>5?"잠시 후 건너뛰기":"광고 건너뛰기 →"}</button>
        </div>
      </div>
    </div>}
    {!preRollActive && needsUserPlay && !playing && <div className="hv-player-start-overlay" style={{position:"absolute",inset:0,zIndex:7,display:"flex",alignItems:"center",justifyContent:"center",background:"rgba(0,0,0,.48)"}}><button type="button" onClick={()=>void togglePlayback()} style={{border:0,borderRadius:999,padding:"14px 22px",background:"#fff",color:"#17122b",fontWeight:800}}>▶ 광고 종료 · 영상 재생하기</button></div>}
    {ended && <div className={"hv-player-end-screen " + (recommendations.length ? "has-recommendations" : "no-recommendations")}>
      {recommendations.length ? <div className="hv-player-recommendations"><span className="hv-player-end-eyebrow">HOONVERSE · UP NEXT</span><h3>다음에는 이 작품 어떠세요?</h3>
        <div className="hv-player-recommendation-grid">{recommendations.slice(0,4).map(item=><button type="button" className="hv-player-recommendation" key={item.id} onClick={()=>onSelectRecommendation?.(item.id)}>{item.thumbnailURL?<img src={item.thumbnailURL} alt=""/>:<span className="hv-player-recommendation-art">✦</span>}<b>{item.title}</b><small>{item.channelName} · 조회수 {Number(item.viewsCount??0).toLocaleString("ko-KR")}회</small></button>)}</div>
        <button type="button" className="hv-player-replay" onClick={replay}>↻ 다시 보기</button></div>
      : <div className="hv-player-no-recommendations"><button type="button" onClick={onBrowse} aria-label="다른 작품 둘러보기"><span className="hv-player-orbit-icon" aria-hidden="true">⟳</span><span>다른 것도<br/>감상하기</span></button><button type="button" className="hv-player-replay" onClick={replay}>↻ 다시 보기</button></div>}
    </div>}
    <div className="hv-player-controls"><div className="hv-player-title-chip">{title}</div><div className="hv-player-progress"><span>{formatTime(currentTime)}</span>
      <input aria-label="재생 위치" type="range" min={0} max={duration||0} step="0.1" value={Math.min(currentTime,duration||0)} style={{background:"linear-gradient(90deg,#67e8f9 0%,#8b5cf6 "+(duration?Math.min(100,currentTime/duration*100):0)+"%,rgba(255,255,255,.22) "+(duration?Math.min(100,currentTime/duration*100):0)+"%,rgba(255,255,255,.22) 100%)"}} onChange={e=>{const next=Number(e.target.value);if(videoRef.current)videoRef.current.currentTime=next;setCurrentTime(next);}}/>
      <span>{formatTime(duration)}</span></div><div className="hv-player-toolbar"><div className="hv-player-control-group">
      <button type="button" onClick={togglePlayback} aria-label={playing?"일시정지":"재생"}>{playing?"Ⅱ":"▶"}</button><button type="button" onClick={()=>seekBy(-10)} aria-label="10초 뒤로">↶10</button><button type="button" onClick={()=>seekBy(10)} aria-label="10초 앞으로">↷10</button><button type="button" onClick={toggleMute} aria-label={muted?"음소거 해제":"음소거"}>{muted?"×":"♫"}</button><input className="hv-player-volume" aria-label="음량" type="range" min="0" max="1" step="0.05" value={muted?0:volume} onChange={e=>changeVolume(Number(e.target.value))}/></div>
      <div className="hv-player-control-group"><label className="hv-player-speed">속도<select aria-label="재생 속도" value={playbackRate} onChange={e=>{const next=Number(e.target.value);setPlaybackRate(next);if(videoRef.current)videoRef.current.playbackRate=next;}}><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select></label><button type="button" onClick={toggleFullscreen} aria-label={fullscreen?"전체 화면 종료":"전체 화면"}>⛶</button></div></div></div>
  </div>;
}
