"use client";

import { useEffect, useRef, useState } from "react";

type Props = { src: string; title: string; cover?: string };

function timeLabel(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const seconds = Math.floor(value);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export default function HoonverseMusicPlayer({ src, title, cover }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.82);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onDuration = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => { setPlaying(false); setCurrentTime(0); };
    audio.volume = volume;
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onDuration);
    audio.addEventListener("durationchange", onDuration);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onDuration);
      audio.removeEventListener("durationchange", onDuration);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
    };
  }, [src, volume]);

  async function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || !src) return;
    if (audio.paused) {
      try { await audio.play(); } catch { setPlaying(false); }
    } else audio.pause();
  }

  function seek(seconds: number) {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + seconds));
  }

  return (
    <section className="hv-samsung-music" aria-label={title + " 음악 플레이어"}>
      <audio ref={audioRef} src={src} preload="metadata" />
      <div className="hv-samsung-music-top"><span>HOONVERSE MUSIC ON</span><span>♫ NOW PLAYING</span></div>
      <div className="hv-samsung-music-art">{cover ? <img src={cover} alt={title + " 앨범 이미지"} /> : <span aria-hidden="true">♫</span>}</div>
      <div className="hv-samsung-music-info"><h2>{title}</h2><p>훈버스 뮤직온 · 창작 음악</p></div>
      <div className="hv-samsung-progress">
        <span>{timeLabel(currentTime)}</span>
        <input aria-label="음악 재생 위치" type="range" min="0" max={duration || 0} step="0.1" value={Math.min(currentTime, duration || 0)} onChange={(event) => { if (audioRef.current) audioRef.current.currentTime = Number(event.target.value); }} />
        <span>{timeLabel(duration)}</span>
      </div>
      <div className="hv-samsung-actions">
        <button type="button" aria-label="10초 뒤로" onClick={() => seek(-10)}>↶</button>
        <button type="button" className="hv-samsung-play" aria-label={playing ? "일시정지" : "재생"} onClick={togglePlayback}>{playing ? "Ⅱ" : "▶"}</button>
        <button type="button" aria-label="10초 앞으로" onClick={() => seek(10)}>↷</button>
      </div>
      <label className="hv-samsung-volume"><span>♪</span><input aria-label="음악 음량" type="range" min="0" max="1" step="0.02" value={volume} onChange={(event) => setVolume(Number(event.target.value))} /><span>♫</span></label>
    </section>
  );
}