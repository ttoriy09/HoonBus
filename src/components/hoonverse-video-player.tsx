"use client";

import { useEffect, useRef, useState } from "react";

type Props = { src: string; title: string; poster?: string };

function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const seconds = Math.floor(value);
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function HoonverseVideoPlayer({ src, title, poster }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const syncTime = () => setCurrentTime(video.currentTime || 0);
    const syncDuration = () => setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnd = () => setPlaying(false);
    video.addEventListener("timeupdate", syncTime);
    video.addEventListener("loadedmetadata", syncDuration);
    video.addEventListener("durationchange", syncDuration);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnd);
    return () => {
      video.removeEventListener("timeupdate", syncTime);
      video.removeEventListener("loadedmetadata", syncDuration);
      video.removeEventListener("durationchange", syncDuration);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnd);
    };
  }, [src]);

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  async function togglePlayback() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      try { await video.play(); } catch { setPlaying(false); }
    } else video.pause();
  }

  function changeVolume(next: number) {
    const video = videoRef.current;
    const safe = Math.min(1, Math.max(0, next));
    setVolume(safe);
    setMuted(safe === 0);
    if (video) { video.volume = safe; video.muted = safe === 0; }
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    setMuted(nextMuted);
    video.muted = nextMuted;
    if (!nextMuted && volume === 0) changeVolume(0.7);
  }

  async function toggleFullscreen() {
    const shell = shellRef.current;
    if (!shell) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.requestFullscreen();
    } catch { /* Fullscreen can be unavailable in embedded browsers. */ }
  }

  function seekBy(amount: number) {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + amount));
    setCurrentTime(video.currentTime);
  }

  return (
    <div className={"hv-own-player " + (playing ? "is-playing" : "")} ref={shellRef}>
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        aria-label={title}
        onClick={togglePlayback}
        onDoubleClick={toggleFullscreen}
        onError={() => setPlaying(false)}
      />
      <div className="hv-player-controls"><div className="hv-player-title-chip">{title}</div>
        <div className="hv-player-progress">
          <span>{formatTime(currentTime)}</span>
          <input
            aria-label="재생 위치"
            type="range"
            min={0}
            max={duration || 0}
            step="0.1"
            value={Math.min(currentTime, duration || 0)}
            style={{ background: "linear-gradient(90deg,#67e8f9 0%,#8b5cf6 " + (duration ? Math.min(100, currentTime / duration * 100) : 0) + "%,rgba(255,255,255,.22) " + (duration ? Math.min(100, currentTime / duration * 100) : 0) + "%,rgba(255,255,255,.22) 100%)" }}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (videoRef.current) videoRef.current.currentTime = next;
              setCurrentTime(next);
            }}
          />
          <span>{formatTime(duration)}</span>
        </div>
        <div className="hv-player-toolbar">
          <div className="hv-player-control-group">
            <button type="button" onClick={togglePlayback} aria-label={playing ? "일시정지" : "재생"}>{playing ? "Ⅱ" : "▶"}</button>
            <button type="button" onClick={() => seekBy(-10)} aria-label="10초 뒤로">↶10</button>
            <button type="button" onClick={() => seekBy(10)} aria-label="10초 앞으로">↷10</button>
            <button type="button" onClick={toggleMute} aria-label={muted ? "음소거 해제" : "음소거"}>{muted ? "×" : "♫"}</button>
            <input className="hv-player-volume" aria-label="음량" type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} onChange={(event) => changeVolume(Number(event.target.value))}/>
          </div>
          <div className="hv-player-control-group">
            <label className="hv-player-speed">속도
              <select aria-label="재생 속도" value={playbackRate} onChange={(event) => {
                const next = Number(event.target.value);
                setPlaybackRate(next);
                if (videoRef.current) videoRef.current.playbackRate = next;
              }}>
                <option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option>
              </select>
            </label>
            <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? "전체 화면 종료" : "전체 화면"}>⛶</button>
          </div>
        </div>
      </div>
    </div>
  );
}
