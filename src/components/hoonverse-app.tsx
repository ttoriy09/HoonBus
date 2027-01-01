"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { FormEvent } from "react";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  deleteUser
} from "firebase/auth";
import type { User } from "firebase/auth";
import {
  addDoc, collection, getDoc, getDocs, increment, limit, orderBy, query, serverTimestamp,
  where, doc, setDoc, deleteDoc, updateDoc
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytesResumable, listAll, deleteObject } from "firebase/storage";
import { auth, db, storage, functions } from "@/lib/firebase";
import { chooseThumbnailWithAI, reviewUploadWithAI } from "@/lib/firebase-ai";
import { httpsCallable } from "firebase/functions";
import HoonverseVideoPlayer from "@/components/hoonverse-video-player";
import HoonverseMusicPlayer from "@/components/hoonverse-music-player";
const HoonversePdfReader = dynamic(() => import("@/components/hoonverse-pdf-reader"), { ssr: false, loading: () => <div className="hv-pdf-loading">웹툰형 도서 뷰어를 준비하고 있습니다…</div> });

type MembershipTier = { id: string; name: string; price: number; description: string };
type Channel = { id: string; name: string; description: string; ownerUid: string; ownerName: string; ownerPhotoURL?: string; avatarURL?: string; bannerURL?: string; visibility: "public" | "unlisted" | "private"; membershipTiers?: MembershipTier[]; createdAt?: { seconds: number } };
type Work = { id: string; storagePath?: string; title: string; description: string; viewsCount?: number; category: "anime" | "movie" | "book" | "music" | "short"; channelId: string; channelName: string; ownerUid: string; ownerName: string; fileUrl?: string; fileType?: string; youtubeId?: string; thumbnailURL?: string; remixOfId?: string; visibility?: "public" | "unlisted" | "private"; published?: boolean; kidsSafe?: boolean; aiUsed?: boolean; hoonverseOriginal?: boolean; moderationStatus?: string; moderationNote?: string; permalinkCode?: string; createdAt?: { seconds: number } };
type ShortVideo = { id: string; title: string; caption: string; videoURL: string; storagePath: string; ownerUid: string; ownerName: string; channelId: string; channelName: string; musicTitle?: string; musicURL?: string; remixOfId?: string; kidsSafe?: boolean; moderationStatus?: string; moderationNote?: string; createdAt?: { seconds: number } };
type ChannelPost = { id: string; channelId: string; ownerUid: string; text: string; viewsCount?: number; fileUrl?: string; fileName?: string; fileType?: string; storagePath?: string; visibility: "public" | "private"; createdAt?: { seconds: number } };
type YoutubeSearchItem = { videoId: string; title: string; description: string; channelTitle: string; publishedAt: string; thumbnail: string };
type YoutubeSearchResponse = { ok: boolean; error?: string; message?: string; items?: YoutubeSearchItem[] };
const YOUTUBE_PROXY_URL = "https://script.google.com/macros/s/AKfycby5UqX2FmOeR5WaxSiVipBwAXR8331ne1t5RHweSloEb5V5zYzibpMs_d0ezzU-Ivaf/exec";


const categories = [{ id: "all", label: "전체" }, { id: "anime", label: "✧ 창작 애니" }, { id: "movie", label: "▣ 창작 영화" }, { id: "book", label: "▤ PDF 도서" }, { id: "music", label: "♫ 음악" }];
const categoryName: Record<string, string> = { anime: "창작 애니메이션", movie: "창작 영화", book: "PDF 도서", music: "창작 음악", short: "숏카 영상" };
const youtubeId = (value: string) => value.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)?.[1] ?? (/^[\w-]{11}$/.test(value) ? value : "");

async function extractVideoFrames(videoFile: File): Promise<string[]> {
  const objectUrl = URL.createObjectURL(videoFile);
  const video = document.createElement("video");
  video.preload = "metadata"; video.muted = true; video.src = objectUrl;
  try {
    await new Promise<void>((resolve, reject) => { video.onloadedmetadata = () => resolve(); video.onerror = () => reject(new Error("video-metadata-failed")); });
    if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth) throw new Error("invalid-video");
    const canvas = document.createElement("canvas");
    canvas.width = 640; canvas.height = Math.max(1, Math.round(640 * video.videoHeight / video.videoWidth));
    const frames: string[] = [];
    for (const ratio of [0.12, 0.30, 0.50, 0.70, 0.88]) {
      await new Promise<void>((resolve, reject) => { video.onseeked = () => resolve(); video.onerror = () => reject(new Error("seek-failed")); video.currentTime = Math.min(video.duration - 0.05, Math.max(0, video.duration * ratio)); });
      const context = canvas.getContext("2d"); if (!context) throw new Error("canvas-unavailable");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL("image/jpeg", 0.72).split(",")[1]);
    }
    return frames;
  } finally { URL.revokeObjectURL(objectUrl); video.removeAttribute("src"); video.load(); }
}


function CreatorRecruitmentBanner() {
  return (
    <section className="hv-creator-banner" aria-label="훈버스 크리에이터 제1기 모집">
      <Link href="/creator-join/" className="hv-creator-banner-link">
        <img src="/sponsor-banner-01.webp" alt="훈버스 크리에이터 제1기 모집 배너 원본 이미지" onError={(event) => { event.currentTarget.style.display = "none"; }} />
        <span className="hv-creator-banner-shade" />
        <span className="hv-creator-banner-copy">
          <small>HOONVERSE · CREATOR RECRUITMENT 01</small>
          <strong>당신의 상상이<br/>훈버스의 첫 번째 별이 됩니다!</strong>
          <em>애니메이션 · 영화 · 웹툰·만화 · 음악 · 디지털 도서</em>
          <b>제1기 크리에이터 지원하기 <i>→</i></b>
        </span>
        <span className="hv-creator-banner-ad">AD · 자체 제작 광고</span>
      </Link>
    </section>
  );
}


function HoonverseAdPlacements() {
  const [popupOpen, setPopupOpen] = useState(false);
  const [popupDisabled, setPopupDisabled] = useState(false);
  const [inlineVisible, setInlineVisible] = useState(true);
  useEffect(() => {
    const disabled = window.localStorage.getItem("hv-ad-popup-disabled") === "1";
    const hiddenUntil = Number(window.localStorage.getItem("hv-ad-popup-hidden-until") || "0");
    const inlineOff = window.localStorage.getItem("hv-ad-inline-hidden") === "1";
    setPopupDisabled(disabled);
    setInlineVisible(!inlineOff);
    if (!disabled && hiddenUntil < Date.now()) {
      const timer = window.setTimeout(() => setPopupOpen(true), 6500);
      return () => window.clearTimeout(timer);
    }
  }, []);
  useEffect(() => {
    if (document.querySelector('script[data-hoonverse-adpick="loaded"]')) return;
    const script = document.createElement("script");
    script.src = "https://adpick.co.kr/nativeAD/script.js";
    script.async = true;
    script.dataset.hoonverseAdpick = "loaded";
    document.body.appendChild(script);
  }, []);
  function closeForToday() {
    window.localStorage.setItem("hv-ad-popup-hidden-until", String(Date.now() + 24 * 60 * 60 * 1000));
    setPopupOpen(false);
  }
  function disablePopup() {
    window.localStorage.setItem("hv-ad-popup-disabled", "1");
    setPopupDisabled(true);
    setPopupOpen(false);
  }
  function enablePopup() {
    window.localStorage.removeItem("hv-ad-popup-disabled");
    window.localStorage.removeItem("hv-ad-popup-hidden-until");
    setPopupDisabled(false);
    setPopupOpen(false);
  }
  return <section className="hv-ad-placements" aria-label="광고 영역">
    {inlineVisible ? <div className="hv-inline-ad"><div className="hv-ad-label"><span>AD · 광고</span><button type="button" onClick={() => { window.localStorage.setItem("hv-ad-inline-hidden", "1"); setInlineVisible(false); }}>이 광고 영역 닫기 ×</button></div><iframe title="훈버스 스폰서 광고" src="https://adpick.co.kr/nativeAD/ad.php?bannerType=type5&limit=3&affid=b7fdf2&frameId=HoonverseInlineAd_2027&popup=false" width="100%" height="250" frameBorder="0" scrolling="no" referrerPolicy="strict-origin-when-cross-origin" /></div> : <button className="hv-ad-restore" type="button" onClick={() => { window.localStorage.removeItem("hv-ad-inline-hidden"); setInlineVisible(true); }}>광고 영역 다시 보기</button>}
    <div className="hv-ad-preferences"><span>광고 표시 설정</span>{popupDisabled ? <button type="button" onClick={enablePopup}>팝업 광고 다시 켜기</button> : <button type="button" onClick={disablePopup}>팝업 광고 끄기</button>}</div>
    {popupOpen && !popupDisabled && <div className="hv-ad-modal-backdrop" role="dialog" aria-modal="true" aria-label="스폰서 광고"><section className="hv-ad-modal"><div className="hv-ad-modal-head"><span>AD · 스폰서 광고</span><button type="button" onClick={closeForToday} aria-label="광고 닫기">×</button></div><p>훈버스 운영을 지원하는 광고입니다. 원하지 않으면 닫거나 팝업 광고를 끌 수 있습니다.</p><iframe title="훈버스 팝업 스폰서 광고" src="https://adpick.co.kr/nativeAD/ad.php?bannerType=type12&limit=1&affid=b7fdf2&frameId=HoonversePopupAd_2027&popup=false" width="100%" height="360" frameBorder="0" scrolling="no" referrerPolicy="strict-origin-when-cross-origin" /><div className="hv-ad-modal-actions"><button type="button" onClick={closeForToday}>오늘은 닫기</button><button type="button" onClick={disablePopup}>팝업 광고 끄기</button></div></section></div>}
  </section>;
}

function YouTubePlaylistShelf() {
  const [value, setValue] = useState("");
  const [playlistId, setPlaylistId] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => { const saved = window.localStorage.getItem("hv-youtube-playlist-id") || ""; setPlaylistId(saved); setValue(saved); }, []);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = value.trim();
    const id = raw.match(/[?&]list=([A-Za-z0-9_-]+)/)?.[1] || (/^[A-Za-z0-9_-]{10,80}$/.test(raw) ? raw : "");
    if (!id) return;
    window.localStorage.setItem("hv-youtube-playlist-id", id);
    setPlaylistId(id); setValue(id); setEditing(false);
  }
  return <section className="hv-youtube-shelf"><div className="hv-youtube-shelf-head"><div><span className="hv-eyebrow">YOUTUBE · OFFICIAL PLAYER</span><h2>YouTube 크리에이터 쇼케이스</h2><p>공개 재생목록을 훈버스 안에서 공식 플레이어로 감상하세요.</p></div><button type="button" onClick={() => setEditing(!editing)}>{playlistId ? "재생목록 변경" : "재생목록 연결"}</button></div>
    {editing && <form className="hv-youtube-playlist-form" onSubmit={save}><label>공개 YouTube 재생목록 URL 또는 ID<input value={value} onChange={(event) => setValue(event.target.value)} placeholder="https://www.youtube.com/playlist?list=..." required /></label><button type="submit" disabled={!value.trim()}>이 기기에 저장</button><small>재생목록은 이 브라우저에만 저장됩니다. API 키나 YouTube 검색 할당량은 사용하지 않습니다.</small></form>}
    {playlistId ? <div className="hv-youtube-playlist-frame"><iframe src={"https://www.youtube-nocookie.com/embed/videoseries?list=" + encodeURIComponent(playlistId)} title="YouTube 공개 재생목록" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /></div> : <div className="hv-youtube-shelf-empty"><span>▶</span><b>공개 재생목록을 연결해 보세요.</b><p>운영자가 엄선한 애니메이션·창작 영상 재생목록을 연결하면 이 영역에서 이어서 감상할 수 있습니다.</p><button type="button" onClick={() => setEditing(true)}>재생목록 연결하기</button></div>}
  </section>;
}

export function HoonverseApp({ initialCategory = "all", initialTab = "home", genreTitle, genreDescription }: { initialCategory?: string; initialTab?: "home" | "music"; genreTitle?: string; genreDescription?: string }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [showAuth, setShowAuth] = useState(false);
  const [tab, setTab] = useState<"home" | "channels" | "music" | "my" | "upload" | "announcements" | "shorts" | "qna" | "support" | "bug-report" | "notifications" | "admin" | "settings">(initialTab);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [channelSection, setChannelSection] = useState<"works" | "community" | "membership" | "about" | "settings">("works");
  const [channelPosts, setChannelPosts] = useState<ChannelPost[]>([]);
  const [channelPostText, setChannelPostText] = useState("");
  const [channelPostFile, setChannelPostFile] = useState<File | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editingPostText, setEditingPostText] = useState("");
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [editingWork, setEditingWork] = useState<Work | null>(null);
  const [editingWorkTitle, setEditingWorkTitle] = useState("");
  const [editingWorkDescription, setEditingWorkDescription] = useState("");
  const [editingWorkVisibility, setEditingWorkVisibility] = useState<"public" | "unlisted" | "private">("public");
  const [editingReplacementFile, setEditingReplacementFile] = useState<File | null>(null);
  const [workLikeCount, setWorkLikeCount] = useState(0);
  const [workDislikeCount, setWorkDislikeCount] = useState(0);
  const [channelTotalViews, setChannelTotalViews] = useState(0);
  const [workDetailsExpanded, setWorkDetailsExpanded] = useState(false);
  const [channelSubscriberCount, setChannelSubscriberCount] = useState(0);
  const [subscribedChannelIds, setSubscribedChannelIds] = useState<string[]>([]);
  const [membershipTiers, setMembershipTiers] = useState<MembershipTier[]>([{ id: "tier-1", name: "서포터", price: 4900, description: "창작 활동을 응원하는 멤버십" }]);
  const [aiUsed, setAiUsed] = useState(false);
  const [hoonverseOriginal, setHoonverseOriginal] = useState(false);
  const [kidsSafe, setKidsSafe] = useState(false);
  const [kidsMode, setKidsMode] = useState(false);
  const [birthDate, setBirthDate] = useState("");

  const [category, setCategory] = useState(initialCategory);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("join") !== "creator" || !authReady) return;
    if (user) {
      setTab("my");
      setSelected(null);
      setSelectedChannelId(null);
      setNotice("이미 로그인되어 있습니다. MY 메뉴에서 채널을 개설하면 크리에이터 활동을 시작할 수 있어요.");
    } else {
      setMode("signup");
      setShowAuth(true);
      setTab("home");
    }
    params.delete("join");
    const query = params.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (query ? "?" + query : "") + window.location.hash);
  }, [authReady, user]);
  const [search, setSearch] = useState("");
  const [youtubeSearchTerm, setYoutubeSearchTerm] = useState("");
  const [youtubeResults, setYoutubeResults] = useState<YoutubeSearchItem[]>([]);
  const [youtubeLoading, setYoutubeLoading] = useState(false);
  const [youtubeError, setYoutubeError] = useState("");
  const [youtubePlayingId, setYoutubePlayingId] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [searchSource, setSearchSource] = useState<"all" | "hoonverse" | "youtube">("all");
  const [searchType, setSearchType] = useState<"all" | "video" | "anime" | "movie" | "book" | "music" | "short" | "channel">("all");
  const [sortMode, setSortMode] = useState<"latest" | "popular" | "oldest">("latest");
  const [channels, setChannels] = useState<Channel[]>([]);
  const [works, setWorks] = useState<Work[]>([]);
  const [selected, setSelected] = useState<Work | null>(null);
  const [channelName, setChannelName] = useState("");
  const [channelDescription, setChannelDescription] = useState("");
  const [channelVisibility, setChannelVisibility] = useState<"public" | "unlisted" | "private">("public");
  const [workVisibility, setWorkVisibility] = useState<"public" | "unlisted" | "private">("public");
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [legalConfirmed, setLegalConfirmed] = useState(false);
  const [workUploadStep, setWorkUploadStep] = useState(1);
  const [shortReactionCounts, setShortReactionCounts] = useState<Record<string,{like:number;dislike:number}>>({});
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [uploadCategory, setUploadCategory] = useState<"anime" | "movie" | "book" | "music" | "short">("anime");
  const [file, setFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [thumbnailCandidates, setThumbnailCandidates] = useState<string[]>([]);
  const [aiReviewResult, setAiReviewResult] = useState("");
  const [remixSourceId, setRemixSourceId] = useState("");
  const [shorts, setShorts] = useState<ShortVideo[]>([]);
  const [shortMusicTitle, setShortMusicTitle] = useState("");
  const [shortMusicFile, setShortMusicFile] = useState<File | null>(null);
  const [shortCommentText, setShortCommentText] = useState<Record<string,string>>({});
  const [shortComments, setShortComments] = useState<Record<string,Array<{id:string;text:string;ownerName:string;ownerUid:string;createdAt?:{seconds:number};parentId?:string}>>>({});
  const [workComments, setWorkComments] = useState<Array<{id:string;text:string;ownerName:string;ownerUid:string;createdAt?:{seconds:number};parentId?:string}>>([]);
  const [workCommentText, setWorkCommentText] = useState("");
  const [workReaction, setWorkReaction] = useState<"like"|"dislike"|null>(null);
  const [youtube, setYoutube] = useState("");
  const [sourceType, setSourceType] = useState<"file" | "youtube">("file");
  const [channelId, setChannelId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [bugCategory, setBugCategory] = useState("player");
  const [bugTitle, setBugTitle] = useState("");
  const [bugDescription, setBugDescription] = useState("");
  const [reviewBugReports, setReviewBugReports] = useState<Array<{id:string;category:string;title:string;description:string;page?:string;reporterUid:string;reporterName?:string;status:string}>>([]);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [signupStep, setSignupStep] = useState(1);
  const [confirmSignupPassword, setConfirmSignupPassword] = useState("");
  const [policyConsent, setPolicyConsent] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profilePhotoUrl, setProfilePhotoUrl] = useState("");
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [deletePassword, setDeletePassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [isStaff, setIsStaff] = useState(false);
  const [staffStatusReady, setStaffStatusReady] = useState(false);
  const [kidsAccountStatus, setKidsAccountStatus] = useState<"none" | "pending" | "approved" | "rejected">("none");
  const [kidsAccountRequests, setKidsAccountRequests] = useState<Array<{id:string;displayName?:string;email?:string}>>([]);
  const [myReactions, setMyReactions] = useState<Record<string,"like"|"dislike">>({});
  const [moderatorUid, setModeratorUid] = useState("");
  const [notifications, setNotifications] = useState<Array<{id:string;title:string;message:string;type:string;read:boolean;createdAt?:{seconds:number};link?:string}>>([]);
  const [announcementPosts, setAnnouncementPosts] = useState<Array<{id:string;title:string;body:string;authorUid:string;authorName:string;createdAt?:{seconds:number}}>>([]);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [reviewWorks, setReviewWorks] = useState<Work[]>([]);
  const [reviewShorts, setReviewShorts] = useState<ShortVideo[]>([]);
  const [reviewReports, setReviewReports] = useState<Array<{id:string;contentType:string;contentId:string;reason:string;reasonCategory:string;reporterUid:string;status:string}>>([]);
  const unreadCount = notifications.filter((item) => !item.read).length;
  const isOwner = user?.email === "hanchaeho0914@gmail.com";
  const isKidsCreator = kidsAccountStatus === "approved";

  useEffect(() => {
    try { setSearchHistory(JSON.parse(window.localStorage.getItem("hoonverse-search-history") || "[]").filter((item: unknown): item is string => typeof item === "string").slice(0, 12)); } catch { setSearchHistory([]); }
    const savedTheme = window.localStorage.getItem("hoonverse-theme");
    if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme);
  }, []);

  useEffect(() => {
    window.localStorage.setItem("hoonverse-theme", theme);
  }, [theme]);

  useEffect(() => { window.localStorage.setItem("hoonverse-search-history", JSON.stringify(searchHistory.slice(0, 12))); }, [searchHistory]);

  useEffect(() => {
    const term = youtubeSearchTerm.trim();
    const eligibleType = searchType !== "book" && searchType !== "music" && searchType !== "channel";
    if (!searchOpen || kidsMode || searchSource === "hoonverse" || !eligibleType || !term || term !== search.trim()) {
      setYoutubeResults([]);
      setYoutubeError("");
      setYoutubeLoading(false);
      setYoutubePlayingId("");
      return;
    }

    let active = true;
    let script: HTMLScriptElement | null = document.createElement("script");
    let timeoutId = 0;
    const callbackName = "__hoonverseYoutubeCallback_" + Date.now() + "_" + Math.random().toString(36).slice(2);
    const callbackWindow = window as unknown as Record<string, unknown>;
    setYoutubeLoading(true);
    setYoutubeError("");
    setYoutubeResults([]);
    setYoutubePlayingId("");

    callbackWindow[callbackName] = (payload: unknown) => {
      if (!active) return;
      window.clearTimeout(timeoutId);
      const data = payload as YoutubeSearchResponse;
      if (data && data.ok === true && Array.isArray(data.items)) {
        const validItems = data.items.filter((item) =>
          item && typeof item.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(item.videoId)
          && typeof item.title === "string" && typeof item.channelTitle === "string"
          && typeof item.thumbnail === "string"
        ).slice(0, 10);
        setYoutubeResults(validItems);
        setYoutubeError(validItems.length ? "" : "검색 결과가 없습니다.");
      } else {
        setYoutubeError(data && typeof data.message === "string" ? data.message : "YouTube 검색을 완료하지 못했습니다.");
      }
      setYoutubeLoading(false);
    };

    const params = new URLSearchParams({ q: term, maxResults: "8", callback: callbackName });
    script.src = YOUTUBE_PROXY_URL + "?" + params.toString();
    script.async = true;
    script.onerror = () => {
      if (!active) return;
      setYoutubeError("YouTube 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.");
      setYoutubeLoading(false);
    };
    document.head.appendChild(script);
    timeoutId = window.setTimeout(() => {
      if (!active) return;
      setYoutubeError("YouTube 응답 시간이 초과되었습니다. 배포 주소와 API 설정을 확인해 주세요.");
      setYoutubeLoading(false);
    }, 12000);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      delete callbackWindow[callbackName];
      if (script?.parentNode) script.parentNode.removeChild(script);
      script = null;
    };
  }, [youtubeSearchTerm, search, searchOpen, kidsMode, searchSource, searchType]);
  useEffect(() => { if (selected) setWorkDetailsExpanded(false); }, [selected?.id]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (selected?.id) {
      const canonicalPath = "/work/" + encodeURIComponent(selected.id) + "/";
      if (window.location.pathname !== canonicalPath) window.history.replaceState(window.history.state, "", canonicalPath);
    } else if (window.location.pathname.startsWith("/work/")) {
      window.history.replaceState(window.history.state, "", "/");
    }
  }, [selected?.id]);
  useEffect(() => {
    if (tab !== "announcements" || !db) return;
    let active = true;
    getDocs(query(collection(db, "announcementPosts"), orderBy("createdAt", "desc"), limit(100)))
      .then((snap) => { if (active) setAnnouncementPosts(snap.docs.map((entry) => ({ id: entry.id, ...entry.data() } as {id:string;title:string;body:string;authorUid:string;authorName:string;createdAt?:{seconds:number}}))); })
      .catch(() => { if (active) setNotice("공지사항을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."); });
    return () => { active = false; };
  }, [tab, db]);

  async function publishAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db) { setNotice("공지사항 작성은 로그인한 회원만 이용할 수 있습니다."); return; }
    const cleanTitle = announcementTitle.trim();
    const cleanBody = announcementBody.trim();
    if (!cleanTitle || !cleanBody || cleanTitle.length > 100 || cleanBody.length > 5000) return;
    setBusy(true);
    try {
      const created = await addDoc(collection(db, "announcementPosts"), {
        title: cleanTitle, body: cleanBody, authorUid: user.uid,
        authorName: user.displayName || "훈버스 회원", createdAt: serverTimestamp()
      });
      setAnnouncementPosts((items) => [{ id: created.id, title: cleanTitle, body: cleanBody, authorUid: user.uid, authorName: user.displayName || "훈버스 회원" }, ...items]);
      setAnnouncementTitle(""); setAnnouncementBody("");
      setNotice("공지사항 게시글을 등록했습니다.");
    } catch {
      setNotice("공지사항 등록에 실패했습니다. 로그인 상태와 보안 규칙을 확인해 주세요.");
    } finally { setBusy(false); }
  }

  function saveSearchTerm(value: string) {
    const term = value.trim(); if (!term) return;
    setSearchHistory((items) => [term, ...items.filter((item) => item.toLocaleLowerCase() !== term.toLocaleLowerCase())].slice(0, 12));
  }

  useEffect(() => {
    const channelFromLink = new URLSearchParams(window.location.search).get("channel");
    if (!channelFromLink || !db) return;
    let active = true;
    getDoc(doc(db, "channels", channelFromLink)).then((snap) => {
      if (!active || !snap.exists()) return;
      const channel = { id: snap.id, ...snap.data() } as Channel;
      if (channel.visibility === "private" && channel.ownerUid !== user?.uid) {
        setNotice("비공개 채널은 소유자만 볼 수 있습니다.");
        return;
      }
      setChannels((items) => items.some((item) => item.id === channel.id) ? items.map((item) => item.id === channel.id ? channel : item) : [...items, channel]);
      setSelectedChannelId(channel.id);
      setTab("channels");
    }).catch(() => { if (active) setNotice("채널 링크를 열지 못했습니다."); });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    const workFromLink = new URLSearchParams(window.location.search).get("work") || new URLSearchParams(window.location.search).get("id") || window.location.pathname.match(/^\/work\/([^/]+)\/?$/)?.[1];
    if (!workFromLink || !db) return;
    let active = true;
    getDoc(doc(db,"works",workFromLink)).then((snap)=>{
      if(!active || !snap.exists()) return;
      const work={id:snap.id,...snap.data()} as Work;
      if(work.visibility==="private" && work.ownerUid!==user?.uid){setNotice("비공개 작품은 소유자만 볼 수 있습니다.");return;}
      setWorks((items)=>items.some((item)=>item.id===work.id)?items:[work,...items]);setSelected(work);
    }).catch(()=>{if(active)setNotice("공유된 작품을 불러오지 못했습니다.");});
    return ()=>{active=false;};
  },[user]);

  useEffect(() => {
    if (!auth) { setAuthReady(true); return; }
    return onAuthStateChanged(auth, (nextUser) => { setUser(nextUser); setAuthReady(true); });
  }, []);

  useEffect(() => {
    if (!db) return;
    let active = true;
    const publicShortsRequest = getDocs(query(collection(db, "shorts"), where("moderationStatus", "==", "approved"), limit(60)));
    const ownShortsRequest = user ? getDocs(query(collection(db, "shorts"), where("ownerUid", "==", user.uid), limit(60))) : Promise.resolve(null);
    Promise.all([publicShortsRequest, ownShortsRequest]).then(([publicSnap, ownSnap]) => {
      if (!active) return;
      const merged = new Map<string, ShortVideo>();
      publicSnap.docs.forEach((d) => merged.set(d.id, { id: d.id, ...d.data() } as ShortVideo));
      ownSnap?.docs.forEach((d) => merged.set(d.id, { id: d.id, ...d.data() } as ShortVideo));
      setShorts([...merged.values()].sort((a,b)=>(b.createdAt?.seconds ?? 0)-(a.createdAt?.seconds ?? 0)));
    }).catch(() => undefined);
    Promise.all([
      getDocs(query(collection(db, "channels"), where("visibility", "==", "public"), orderBy("createdAt", "desc"), limit(60))),
      getDocs(query(collection(db, "works"), where("published", "==", true), where("visibility", "==", "public"), limit(100))),
      user ? getDocs(query(collection(db, "channels"), where("ownerUid", "==", user.uid), limit(60))) : Promise.resolve(null),
      user ? getDocs(query(collection(db, "works"), where("ownerUid", "==", user.uid), limit(100))) : Promise.resolve(null)
    ]).then(([publicChannelSnap, workSnap, ownChannelSnap, ownWorkSnap]) => {
      if (!active) return;
      const mergedChannels = new Map<string, Channel>();
      publicChannelSnap.docs.forEach((d) => mergedChannels.set(d.id, { id: d.id, ...d.data() } as Channel));
      ownChannelSnap?.docs.forEach((d) => mergedChannels.set(d.id, { id: d.id, ...d.data() } as Channel));
      setChannels([...mergedChannels.values()].sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)));
      const mergedWorks = new Map<string, Work>();
      workSnap.docs.forEach((d) => mergedWorks.set(d.id, { id: d.id, ...d.data() } as Work));
      ownWorkSnap?.docs.forEach((d) => mergedWorks.set(d.id, { id: d.id, ...d.data() } as Work));
      setWorks([...mergedWorks.values()].sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)));
      const workParams = new URLSearchParams(window.location.search);
      const requestedWorkId = workParams.get("id") || workParams.get("work");
      if (requestedWorkId) { const requestedWork = mergedWorks.get(requestedWorkId); if (requestedWork && (requestedWork.visibility === "public" || requestedWork.visibility === "unlisted") && requestedWork.published === true) setSelected(requestedWork); }
    }).catch((error: unknown) => {
      if (!active) return;
      const code = (error as { code?: string })?.code ?? "unknown";
      const message = code === "permission-denied"
        ? "콘텐츠 읽기가 Firestore 보안 규칙에 의해 거부되었습니다. Firebase 규칙 배포 상태를 확인해 주세요."
        : code === "failed-precondition"
          ? "콘텐츠 조회에 필요한 Firestore 색인이 없습니다. 색인 배포 후 잠시 기다려 주세요."
          : code === "unavailable"
            ? "Firebase 데이터베이스에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : `콘텐츠를 불러오지 못했습니다 (${code}). Firebase 프로젝트 설정을 확인해 주세요.`;
      setNotice(message);
    });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if(new URLSearchParams(window.location.search).get("short")) setTab("shorts");
  },[]);

  useEffect(() => {
    if (!db || shorts.length===0) return;
    getDocs(query(collection(db,"contentComments"),where("contentType","==","short"),limit(300))).then((snap)=>{
      const grouped:Record<string,Array<{id:string;text:string;ownerName:string;ownerUid:string;createdAt?:{seconds:number}}>>={};
      snap.docs.forEach((d)=>{const item={id:d.id,...d.data()} as {id:string;contentId:string;text:string;ownerName:string;ownerUid:string;createdAt?:{seconds:number}};(grouped[item.contentId] ||= []).push(item);});
      Object.values(grouped).forEach((items)=>items.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)));
      setShortComments(grouped);
    }).catch(()=>undefined);
  },[shorts,db]);

  useEffect(() => {
    if (!user || !db) { setShortReactionCounts({}); return; }
    let active = true;
    getDocs(query(collection(db,"shortReactions"),limit(5000))).then((snap)=>{
      if(!active)return; const counts:Record<string,{like:number;dislike:number}>={}; const mine:Record<string,"like"|"dislike">={};
      snap.docs.forEach((entry)=>{const data=entry.data() as {shortId?:string;userUid?:string;kind?:string};if(!data.shortId)return;const item=counts[data.shortId]??{like:0,dislike:0};if(data.kind==="like")item.like++;if(data.kind==="dislike")item.dislike++;counts[data.shortId]=item;if(data.userUid===user.uid&&(data.kind==="like"||data.kind==="dislike"))mine["short_"+data.shortId]=data.kind;});
      setShortReactionCounts(counts);setMyReactions((current)=>({...current,...mine}));
    }).catch(()=>undefined); return ()=>{active=false;};
  },[user,shorts,db]);

  useEffect(() => {
    if (!selected || !db) { setWorkComments([]); setWorkReaction(null); return; }
    let active = true;
    getDocs(query(collection(db,"contentComments"),where("contentType","==","work"),where("contentId","==",selected.id),limit(100)))
      .then((snap)=>{ if(active) setWorkComments(snap.docs.map((d)=>({id:d.id,...d.data()} as {id:string;text:string;ownerName:string;ownerUid:string;createdAt?:{seconds:number}})).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))); })
      .catch(()=>undefined);
    if(user) getDoc(doc(db,"workReactions",selected.id+"_"+user.uid)).then((snap)=>{if(active&&snap.exists())setWorkReaction(snap.data().kind==="like"?"like":"dislike");}).catch(()=>undefined);
    return ()=>{active=false;};
  }, [selected,user]);

  useEffect(() => {
    if (!selected || !db) { setWorkLikeCount(0); setWorkDislikeCount(0); return; }
    let active = true;
    getDocs(query(collection(db, "workReactions"), where("workId", "==", selected.id), limit(5000)))
      .then((snap) => { if (active) { setWorkLikeCount(snap.docs.filter((item) => item.data().kind === "like").length); setWorkDislikeCount(snap.docs.filter((item) => item.data().kind === "dislike").length); } }).catch(() => undefined);
    if (user && selected.ownerUid !== user.uid) {
      const key = "hoonverse-view-work-" + selected.id;
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, "1");
        updateDoc(doc(db, "works", selected.id), { viewsCount: increment(1) }).then(() => {
          if (active) {
            setSelected((current) => current?.id === selected.id ? { ...current, viewsCount: Number(current.viewsCount ?? 0) + 1 } : current);
            setWorks((items) => items.map((item) => item.id === selected.id ? { ...item, viewsCount: Number(item.viewsCount ?? 0) + 1 } : item));
          }
        }).catch(() => window.sessionStorage.removeItem(key));
      }
    }
    return () => { active = false; };
  }, [selected?.id,user]);


  useEffect(() => {
    if (!selectedChannelId || !db) { setChannelPosts([]); setChannelSubscriberCount(0); setChannelTotalViews(0); return; }
    const firestore = db;
    const currentChannel = channels.find((item) => item.id === selectedChannelId);
    if (!currentChannel) return;
    let active = true;
    const privateChannel = currentChannel.visibility === "private";
    if (privateChannel && currentChannel.ownerUid !== user?.uid) { setChannelPosts([]); return; }
    const postsCollection = privateChannel ? "privateChannelPosts" : "channelPosts";
    getDocs(privateChannel ? query(collection(firestore, postsCollection), where("channelId", "==", selectedChannelId), limit(50)) : query(collection(firestore, postsCollection), where("channelId", "==", selectedChannelId), where("visibility", "==", "public"), limit(50)))
      .then((snap) => {
        if (!active) return;
        const posts = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChannelPost).sort((a,b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
        setChannelPosts(posts);
        if (user) posts.filter((post) => post.ownerUid !== user.uid).forEach((post) => {
          const viewKey = "hoonverse-view-post-" + post.id;
          if (!window.sessionStorage.getItem(viewKey)) {
            window.sessionStorage.setItem(viewKey, "1");
            updateDoc(doc(firestore, postsCollection, post.id), { viewsCount: increment(1) }).then(() => {
              if (active) setChannelPosts((items) => items.map((item) => item.id === post.id ? { ...item, viewsCount: Number(item.viewsCount ?? 0) + 1 } : item));
            }).catch(() => window.sessionStorage.removeItem(viewKey));
          }
        });
        if (privateChannel && currentChannel.ownerUid === user?.uid && storage) {
          const storageInstance = storage;
          posts.filter((post) => post.storagePath && !post.fileUrl).forEach((post) => {
            getDownloadURL(ref(storageInstance, post.storagePath!)).then((url) => {
              if (active) setChannelPosts((items) => items.map((item) => item.id === post.id ? { ...item, fileUrl: url } : item));
            }).catch(() => undefined);
          });
        }
      })
      .catch((error) => { console.error("HOONVERSE channel community load failed", { code: (error as {code?: string})?.code, message: error instanceof Error ? error.message : String(error), channelId: selectedChannelId, collection: postsCollection }); if (active) setNotice("채널 커뮤니티를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."); });
    if (user) getDocs(query(collection(firestore, "channelSubscriptions"), where("subscriberUid", "==", user.uid), limit(500)))
      .then((snap) => { if (active) setSubscribedChannelIds(snap.docs.map((d) => String(d.data().channelId))); })
      .catch(() => undefined);
    const channelWorks = works.filter((work) => work.channelId === selectedChannelId);
    setChannelTotalViews(channelWorks.reduce((sum, work) => sum + Number(work.viewsCount ?? 0), 0));
    getDocs(query(collection(firestore, "channelSubscriptions"), where("channelId", "==", selectedChannelId), where("ownerUid", "==", currentChannel.ownerUid), limit(1000))).then((snap) => { if (active) setChannelSubscriberCount(snap.size); }).catch(() => undefined);
    return () => { active = false; };
  }, [selectedChannelId, channels, user, works]);

  useEffect(() => {
    if (!selectedChannelId) return;
    const channelWorks = works.filter((work) => work.channelId === selectedChannelId);
    setChannelTotalViews(channelWorks.reduce((sum, work) => sum + Number(work.viewsCount ?? 0), 0) + channelPosts.reduce((sum, post) => sum + Number(post.viewsCount ?? 0), 0));
  }, [selectedChannelId, works, channelPosts]);

  useEffect(() => {
    if (!user || !db) { setFollowingIds([]); setSubscribedChannelIds([]); return; }
    getDocs(query(collection(db, "follows"), where("followerUid", "==", user.uid)))
      .then((snap) => setFollowingIds(snap.docs.map((d) => String(d.data().followingUid))))
      .catch(() => setNotice("팔로우 정보를 불러오지 못했습니다."));
  }, [user]);

  useEffect(() => {
    if (!user || !db) { setIsStaff(false); setStaffStatusReady(true); setNotifications([]); setKidsAccountStatus("none"); return; }
    let active = true;
    getDoc(doc(db, "users", user.uid)).then((snap) => {
      if (active) { const profile=snap.data(); setIsStaff(user.email === "hanchaeho0914@gmail.com" || ["owner","admin","moderator"].includes(String(profile?.role ?? ""))); setKidsAccountStatus((profile?.kidsAccountStatus ?? "none") as "none" | "pending" | "approved" | "rejected"); setStaffStatusReady(true); }
    }).catch(() => { if (active) { setIsStaff(user.email === "hanchaeho0914@gmail.com"); setStaffStatusReady(true); } });
    getDocs(query(collection(db, "notifications"), where("recipientUid", "==", user.uid), limit(60))).then((snap) => {
      if (active) setNotifications(snap.docs.map((d) => ({id:d.id,...d.data()} as {id:string;title:string;message:string;type:string;read:boolean;createdAt?:{seconds:number};link?:string})).sort((a,b)=>(b.createdAt?.seconds??0)-(a.createdAt?.seconds??0)));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!user || !db) { setMyReactions({}); return; }
    let active = true;
    Promise.all([
      getDocs(query(collection(db,"shortReactions"),where("userUid","==",user.uid),limit(300))),
      getDocs(query(collection(db,"commentReactions"),where("userUid","==",user.uid),limit(300))),
      getDocs(query(collection(db,"communityReactions"),where("userUid","==",user.uid),limit(300)))
    ]).then(([shortsSnap,commentsSnap,communitySnap]) => {
      if (!active) return;
      const next:Record<string,"like"|"dislike"> = {};
      shortsSnap.docs.forEach(d=>{const x=d.data();next["short_"+x.shortId]=x.kind;});
      commentsSnap.docs.forEach(d=>{const x=d.data();next["comment_"+x.commentId]=x.kind;});
      communitySnap.docs.forEach(d=>{const x=d.data();next["community_"+x.postId]=x.kind;});
      setMyReactions(next);
    }).catch(()=>undefined);
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!isStaff || !db || tab !== "admin") return;
    let active = true;
    Promise.all([
      getDocs(query(collection(db,"works"),where("moderationStatus","in",["manual_review","pending"]),limit(100))),
      getDocs(query(collection(db,"shorts"),where("moderationStatus","in",["manual_review","pending"]),limit(100))),
      getDocs(query(collection(db,"contentReports"),where("status","==","pending"),limit(100))),
      getDocs(query(collection(db,"users"),where("kidsAccountStatus","==","pending"),limit(100))),
      getDocs(query(collection(db,"bugReports"),where("status","==","pending"),limit(100)))
    ]).then(([w,s,r,k,b]) => {
      if (!active) return;
      setReviewWorks(w.docs.map(d=>({id:d.id,...d.data()} as Work)));
      setReviewShorts(s.docs.map(d=>({id:d.id,...d.data()} as ShortVideo)));
      setReviewReports(r.docs.map(d=>({id:d.id,...d.data()} as {id:string;contentType:string;contentId:string;reason:string;reasonCategory:string;reporterUid:string;status:string})));
      setKidsAccountRequests(k.docs.map(d=>({id:d.id,...d.data()} as {id:string;displayName?:string;email?:string})));
      setReviewBugReports(b.docs.map(d=>({id:d.id,...d.data()} as {id:string;category:string;title:string;description:string;page?:string;reporterUid:string;reporterName?:string;status:string})));
    }).catch(()=>{if(active)setNotice("운영 심사 자료를 불러오지 못했습니다. 관리자 권한과 Firestore 규칙을 확인해 주세요.");});
    return () => { active = false; };
  }, [isStaff,tab]);

  useEffect(() => {
    setProfileName(user?.displayName ?? "");
    setProfilePhotoUrl(user?.photoURL ?? "");
    setProfilePhotoFile(null);
    if (!user || !db) { setProfileBio(""); return; }
    getDocs(query(collection(db, "users"), where("__name__", "==", user.uid)))
      .then((snap) => setProfileBio(snap.docs[0]?.data().bio ?? ""))
      .catch(() => setProfileBio(""));
  }, [user]);

  // Recommendation v1: engagement (log-scaled views) + recency decay.
  // Log scaling prevents one viral item from monopolizing the whole feed.
  const filteredWorks = useMemo(() => works.filter((work) =>
    (work.visibility === "public" || !work.visibility) &&
    (!kidsMode || (work.kidsSafe === true && work.moderationStatus === "approved" && work.published === true)) &&
    (category === "all" || work.category === category) &&
    (tab !== "music" || work.category === "music") &&
    (tab === "music" || category === "all" || work.category === category) &&
    (work.title + work.description + work.ownerName + work.channelName).toLowerCase().includes(search.toLowerCase())
  ).sort((a, b) => {
    if (sortMode === "popular") return Number(b.viewsCount ?? 0) - Number(a.viewsCount ?? 0) || (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0);
    if (sortMode === "oldest") return (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0);
    return (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0);
  }), [works, category, search, tab, kidsMode, sortMode]);

  async function sendNotification(recipientUid:string,title:string,message:string,type:string,link="") {
    if (!db || !user || !recipientUid || recipientUid === user.uid) return;
    try { await addDoc(collection(db,"notifications"),{recipientUid,senderUid:user.uid,title:title.slice(0,80),message:message.slice(0,240),type,link,read:false,createdAt:serverTimestamp()}); } catch { /* optional notification */ }
  }
  async function setModeratorRole(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!db || user?.email !== "hanchaeho0914@gmail.com" || !moderatorUid.trim()) return;
    try { await updateDoc(doc(db,"users",moderatorUid.trim()),{role:"moderator",roleUpdatedAt:serverTimestamp()}); setModeratorUid(""); setNotice("운영자 권한을 부여했습니다."); }
    catch { setNotice("권한 부여에 실패했습니다. 해당 사용자의 훈버스 계정이 존재하는지 확인해 주세요."); }
  }
  async function reviewKidsAccount(uid:string,decision:"approved"|"rejected") {
    if(!db||!isOwner)return;
    try{await updateDoc(doc(db,"users",uid),{kidsAccountStatus:decision,kidsAccountVerifiedAt:serverTimestamp(),kidsAccountReviewedBy:user?.uid??""});setKidsAccountRequests(items=>items.filter(item=>item.id!==uid));setNotice(decision==="approved"?"키즈 크리에이터 계정을 승인했습니다.":"키즈 크리에이터 계정 신청을 반려했습니다.");}catch{setNotice("키즈 계정 심사 결과를 저장하지 못했습니다.");}
  }
  async function requestKidsAccount(){
    if(!user||!db)return;
    try{await updateDoc(doc(db,"users",user.uid),{kidsAccountStatus:"pending",kidsAccountRequestedAt:serverTimestamp()});setKidsAccountStatus("pending");setNotice("키즈 크리에이터 계정 신청을 접수했습니다. 운영자 검토가 완료될 때까지 일반 업로드만 이용할 수 있습니다.");}catch{setNotice("키즈 계정 신청을 저장하지 못했습니다. 다시 로그인한 뒤 시도해 주세요.");}
  }

  async function markNotificationRead(id:string) {
    if(!db)return;
    try { await updateDoc(doc(db,"notifications",id),{read:true,readAt:serverTimestamp()}); setNotifications(items=>items.map(item=>item.id===id?{...item,read:true}:item)); } catch { setNotice("알림을 읽음 처리하지 못했습니다."); }
  }
  async function reviewWork(work:Work,decision:"approved"|"rejected") {
    if(!db||!isStaff)return;
    const note=decision==="approved"?"운영자 심사를 통과했습니다.":"운영자 심사에서 게시가 보류되었습니다.";
    try { await updateDoc(doc(db,"works",work.id),{moderationStatus:decision,moderationNote:note,published:decision==="approved"&&work.visibility!=="private",visibility:decision==="rejected"?"private":work.visibility,reviewedAt:serverTimestamp(),reviewedBy:user?.uid??""}); setReviewWorks(items=>items.filter(x=>x.id!==work.id)); await sendNotification(work.ownerUid,"작품 심사 결과",note,"moderation","?work="+work.id); } catch { setNotice("작품 심사 결과 저장에 실패했습니다."); }
  }
  async function reviewShort(item:ShortVideo,decision:"approved"|"rejected") {
    if(!db||!isStaff)return;
    const note=decision==="approved"?"숏카 심사를 통과했습니다.":"숏카 심사에서 게시가 보류되었습니다.";
    try { await updateDoc(doc(db,"shorts",item.id),{moderationStatus:decision,moderationNote:note,reviewedAt:serverTimestamp(),reviewedBy:user?.uid??""}); setReviewShorts(items=>items.filter(x=>x.id!==item.id)); setShorts(items=>items.map(x=>x.id===item.id?{...x,moderationStatus:decision,moderationNote:note}:x)); await sendNotification(item.ownerUid,"숏카 심사 결과",note,"moderation","?short="+item.id); } catch { setNotice("숏카 심사 결과 저장에 실패했습니다."); }
  }
  async function resolveReport(item:{id:string},status:"resolved"|"dismissed") {
    if(!db||!isStaff)return;
    try { await updateDoc(doc(db,"contentReports",item.id),{status,reviewedBy:user?.uid??"",reviewedAt:serverTimestamp()}); setReviewReports(items=>items.filter(x=>x.id!==item.id)); } catch { setNotice("신고 처리 결과 저장에 실패했습니다."); }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth) return setNotice("Firebase Authentication 설정이 필요합니다.");
    if (mode === "signup" && signupStep !== 4) return;
    if (mode === "signup" && !authName.trim()) return setNotice("닉네임을 입력해 주세요.");
    if (mode === "signup" && authPassword.length < 12) return setNotice("보안을 위해 비밀번호는 12자 이상으로 설정해 주세요.");
    if (mode === "signup" && authPassword !== confirmSignupPassword) return setNotice("비밀번호와 비밀번호 확인이 일치하지 않습니다.");
    if (mode === "signup" && !policyConsent) return setNotice("서비스 이용약관 및 개인정보 처리방침에 동의해야 회원가입할 수 있습니다.");
    if (mode === "signup" && !birthDate) return setNotice("안전한 이용을 위해 생년월일을 확인해 주세요.");
    if (mode === "signup" && birthDate) {
      const today = new Date(); const dob = new Date(birthDate + "T00:00:00");
      let age = today.getFullYear() - dob.getFullYear();
      if (today.getMonth() < dob.getMonth() || (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate())) age--;
      if (!Number.isFinite(dob.getTime()) || dob > today) return setNotice("올바른 생년월일을 입력해 주세요.");
      if (age < 14) return setNotice("만 14세 미만은 법정대리인의 확인 가능한 동의가 필요합니다. 현재 보호자 동의 인증 기능을 준비 중이므로 계정 가입을 진행할 수 없습니다. 보호자 동의 절차가 마련된 뒤 이용해 주세요.");
    }
    if (mode === "signup" && !db) return setNotice("약관 동의 기록을 저장할 수 없어 회원가입을 진행할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    setBusy(true);
    try {
      if (mode === "signup") {
        const credential = await createUserWithEmailAndPassword(auth, authEmail.trim(), authPassword);
        let verificationSent = true;
        try { await sendEmailVerification(credential.user); } catch { verificationSent = false; }
        if (authName.trim()) await updateProfile(credential.user, { displayName: authName.trim() });
        if (db) {
          try {
            await setDoc(doc(db, "users", credential.user.uid), {
              termsAcceptedAt: serverTimestamp(),
              termsVersion: "2026-12-21",
              ageGateCompletedAt: serverTimestamp(),
              ageGateMinimumAge: 14,
              privacyPolicyAcceptedAt: serverTimestamp(),
              privacyPolicyVersion: "2026-12-20"
            }, { merge: true });
          } catch {
            setNotice("계정은 생성되었지만 약관 동의 기록을 저장하지 못했습니다. 운영팀에 문의해 주세요.");
            setBusy(false);
            return;
          }
        }
        setPolicyConsent(false); setBirthDate("");
        setNotice(verificationSent ? "가입이 완료되었습니다. MY 메뉴로 이동했어요. 채널 만들기에서 크리에이터 활동을 시작하고, 이메일 인증도 마쳐 주세요." : "가입이 완료되었습니다. MY 메뉴에서 채널 만들기로 이동했어요. 이메일 인증은 MY 페이지에서 다시 요청해 주세요.");
        setTab("my"); setSelected(null); setSelectedChannelId(null);
        setSignupStep(1); setConfirmSignupPassword("");
      } else {
        await signInWithEmailAndPassword(auth, authEmail.trim(), authPassword);
        setNotice("로그인되었습니다.");
      }
      setShowAuth(false); setAuthPassword("");
    } catch (error) {
      const code = (error as { code?: string }).code ?? "";
      const messages: Record<string, string> = {
        "auth/email-already-in-use": "이미 사용 중인 이메일입니다. 로그인하거나 다른 이메일을 사용해 주세요.",
        "auth/weak-password": "비밀번호는 12자 이상으로 설정해 주세요.",
        "auth/invalid-email": "이메일 주소 형식을 확인해 주세요.",
        "auth/invalid-credential": "이메일 또는 비밀번호가 올바르지 않습니다.",
        "auth/user-not-found": "등록된 계정이 없습니다. 먼저 회원가입해 주세요.",
        "auth/wrong-password": "비밀번호가 올바르지 않습니다.",
        "auth/operation-not-allowed": "Firebase에서 이메일/비밀번호 로그인이 비활성화되어 있습니다. Firebase 콘솔의 Authentication → 로그인 방법에서 사용 설정해 주세요.",
        "auth/unauthorized-domain": "현재 웹사이트 도메인이 Firebase 인증 허용 목록에 없습니다. Firebase Authentication의 승인된 도메인에 이 사이트를 추가해 주세요.",
        "auth/network-request-failed": "네트워크 연결을 확인한 뒤 다시 시도해 주세요.",
        "auth/too-many-requests": "시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.",
        "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "Firebase 웹 앱 API 키 설정을 확인해야 합니다."
      };
      setNotice(messages[code] ?? `인증에 실패했습니다. 오류 코드: ${code || "확인 불가"} — Firebase Authentication 설정을 확인해 주세요.`);
    } finally { setBusy(false); }
  }



  async function changeAccountPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !user.email) return setNotice("로그인 후 비밀번호를 변경해 주세요.");
    if (newPassword.length < 12 || newPassword.length > 128) return setNotice("새 비밀번호는 12~128자로 설정해 주세요.");
    if (newPassword !== confirmNewPassword) return setNotice("새 비밀번호 확인이 일치하지 않습니다.");
    setBusy(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
      await updatePassword(user, newPassword);
      setCurrentPassword(""); setNewPassword(""); setConfirmNewPassword("");
      setNotice("비밀번호가 변경되었습니다. 다른 사이트에서 같은 비밀번호를 사용했다면 그곳도 별도로 변경해 주세요.");
    } catch (error) {
      const code = (error as {code?:string}).code ?? "";
      setNotice(code.includes("auth/weak-password") ? "비밀번호 정책을 확인해 주세요. 12자 이상으로 설정해야 합니다." : code.includes("auth/requires-recent-login") ? "보안을 위해 다시 로그인한 뒤 변경해 주세요." : code.includes("auth/wrong-password") || code.includes("auth/invalid-credential") ? "현재 비밀번호가 올바르지 않습니다." : "비밀번호 변경에 실패했습니다. 인증 상태와 Firebase Authentication 설정을 확인해 주세요.");
    } finally { setBusy(false); }
  }
  async function createChannel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db) return setNotice("채널을 만들려면 먼저 로그인해 주세요.");
    const cleanName = channelName.trim();
    const cleanDescription = channelDescription.trim();
    if (!cleanName || !cleanDescription) return setNotice("채널 이름과 소개를 모두 입력해 주세요.");
    if (cleanName.length > 40 || cleanDescription.length > 300) return setNotice("채널 이름은 40자, 소개는 300자 이내로 입력해 주세요.");
    setBusy(true);
    setNotice("채널을 생성하고 있습니다. 잠시만 기다려 주세요.");
    try {
      const channelRef = doc(collection(db, "channels"));
      const payload = {
        name: cleanName, description: cleanDescription,
        ownerUid: user.uid, ownerName: user.displayName || "크리에이터",
        ownerPhotoURL: user.photoURL || "", avatarURL: "", bannerURL: "",
        visibility: channelVisibility, createdAt: serverTimestamp()
      };
      await setDoc(channelRef, payload);
      const localChannel: Channel = { id: channelRef.id, name: cleanName, description: cleanDescription, ownerUid: user.uid, ownerName: user.displayName || "크리에이터", ownerPhotoURL: user.photoURL || "", avatarURL: "", bannerURL: "", visibility: channelVisibility };
      setChannels((current) => [localChannel, ...current]);
      setChannelName(""); setChannelDescription(""); setChannelVisibility("public");
      setNotice("채널이 정상적으로 개설되었습니다. 프로필과 배경 이미지는 채널 카드에서 추가할 수 있습니다.");
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      const message = code === "permission-denied"
        ? "Firestore 보안 규칙에서 채널 생성이 거부되었습니다. 규칙 배포가 완료된 뒤 다시 시도해 주세요."
        : code === "unavailable" || code === "deadline-exceeded"
          ? "Firebase 연결이 지연되고 있습니다. 인터넷 연결을 확인하고 다시 시도해 주세요."
          : `채널 개설 실패 (${code}). Firebase 프로젝트와 Firestore 설정을 확인해 주세요.`;
      setNotice(message);
    } finally { setBusy(false); }
  }

  async function updateChannelArtwork(channel: Channel, kind: "avatar" | "banner", imageFile: File | null) {
    if (!user || !db || !storage || channel.ownerUid !== user.uid || !imageFile) return;
    const maxBytes = kind === "avatar" ? 5 : 8;
    if (!["image/jpeg", "image/png", "image/webp"].includes(imageFile.type) || imageFile.size > maxBytes * 1024 * 1024) {
      return setNotice(`채널 ${kind === "avatar" ? "프로필" : "배경"} 사진은 JPG, PNG, WebP 형식이며 ${maxBytes}MB 이하여야 합니다.`);
    }
    setBusy(true);
    setNotice("채널 이미지를 업로드하고 있습니다.");
    try {
      const imageRef = ref(storage, `users/${user.uid}/channels/${channel.id}/${kind}`);
      await uploadBytesResumable(imageRef, imageFile, { contentType: imageFile.type });
      const imageURL = await getDownloadURL(imageRef);
      const field = kind === "avatar" ? "avatarURL" : "bannerURL";
      await updateDoc(doc(db, "channels", channel.id), { [field]: imageURL, updatedAt: serverTimestamp() });
      setChannels((items) => items.map((item) => item.id === channel.id ? { ...item, [field]: imageURL } : item));
      setNotice(`채널 ${kind === "avatar" ? "프로필" : "배경"} 사진이 저장되었습니다.`);
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      setNotice(`이미지 업로드 실패 (${code}). Storage 활성화 및 보안 규칙 배포를 확인해 주세요.`);
    } finally { setBusy(false); }
  }

  async function chooseAiThumbnail() {
    if (thumbnailCandidates.length < 2) return setNotice("먼저 영상 파일을 선택해 주세요. 대표 장면 후보를 추출합니다.");
    setBusy(true);
    try {
      const result = await chooseThumbnailWithAI(title, thumbnailCandidates);
      const selectedFrame = thumbnailCandidates[result.index];
      if (!selectedFrame) throw new Error("invalid-frame-index");
      const dataUrl = "data:image/jpeg;base64," + selectedFrame;
      const blob = await (await fetch(dataUrl)).blob();
      setThumbnailFile(new File([blob], "hoonverse-ai-thumbnail.jpg", { type: "image/jpeg" }));
      setThumbnailPreview(dataUrl);
      setNotice("Firebase AI Logic이 대표 장면을 선택했습니다. " + result.reason);
    } catch (error) {
      const code = (error as { code?: string }).code ?? "";
      setNotice(code.includes("app-check") ? "Firebase AI Logic App Check 설정을 확인해 주세요." : "AI 대표 장면 선택에 실패했습니다. Firebase AI Logic 설정과 모델 사용 가능 여부를 확인해 주세요.");
    } finally { setBusy(false); }
  }

  async function publishWork(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db || !storage) return setNotice("업로드하려면 로그인 및 Firebase 설정이 필요합니다.");
    const isKidsUpload = kidsSafe || isKidsCreator;
    if (isKidsCreator && !isKidsUpload) return setNotice("키즈 크리에이터 계정은 아동용 표시 작품만 업로드할 수 있습니다.");
    if (!channelId) return setNotice("작품을 게시할 내 채널을 선택해 주세요.");
    if (!rightsConfirmed || !legalConfirmed) return setNotice("저작권 및 법률 준수 동의 항목을 모두 확인해 주세요.");
    const ownChannel = channels.find((channel) => channel.id === channelId && channel.ownerUid === user.uid);
    if (!ownChannel) return setNotice("본인이 소유한 채널만 선택할 수 있습니다.");
    const yt = sourceType === "youtube" ? youtubeId(youtube.trim()) : "";
    if (sourceType === "youtube" && !yt) return setNotice("올바른 YouTube 영상 주소를 입력해 주세요.");
    if (sourceType === "file" && !file) return setNotice("업로드할 파일을 선택해 주세요.");
    if (uploadCategory === "short" && sourceType !== "file") return setNotice("숏카는 영상 파일 업로드 방식만 지원합니다.");
    if (uploadCategory === "short" && file && !["video/mp4","video/webm"].includes(file.type)) return setNotice("숏카는 MP4 또는 WebM 영상만 지원합니다.");
    if (uploadCategory === "short" && shortMusicFile && (!shortMusicFile.type.startsWith("audio/") || shortMusicFile.size > 20 * 1024 * 1024)) return setNotice("숏카 음원은 오디오 파일이며 20MB 이하여야 합니다.");
    if (file && file.size > 310 * 1024 * 1024) return setNotice("파일 용량이 310MB를 초과했습니다. 훈버스에는 310MB 이하 파일만 업로드할 수 있습니다. 더 큰 작품은 YouTube에 업로드한 뒤 ‘YouTube 링크’ 방식으로 등록해 주세요.");
    if (thumbnailFile && (!["image/jpeg", "image/png", "image/webp"].includes(thumbnailFile.type) || thumbnailFile.size > 5 * 1024 * 1024)) return setNotice("썸네일은 JPG, PNG, WebP 형식이며 5MB 이하여야 합니다.");
    if (uploadCategory === "book" && file && file.type !== "application/pdf") return setNotice("도서는 PDF 파일만 올릴 수 있습니다.");
    if (uploadCategory !== "book" && uploadCategory !== "music" && file && !["video/mp4", "video/webm"].includes(file.type)) return setNotice("영상은 MP4 또는 WebM 파일만 지원합니다.");
    if (uploadCategory === "music" && file && !["audio/mpeg", "audio/mp4", "audio/aac", "audio/wav", "audio/ogg", "audio/webm"].includes(file.type)) return setNotice("지원되는 오디오 파일을 선택해 주세요.");
    setBusy(true); setNotice("작품 정보를 저장하고 있습니다.");
    try {
      let aiModerationStatus = "manual_review";
      let aiModerationNote = "AI 심사 결과를 확인할 수 없어 운영자 확인이 필요합니다.";
      try {
        const clientReview = await reviewUploadWithAI({ title, description, category: uploadCategory === "short" ? "short video" : uploadCategory, frames: thumbnailCandidates.slice(0, 5) });
        aiModerationStatus = clientReview.decision === "approve" ? "approved" : clientReview.decision === "reject" ? "rejected" : "manual_review";
        aiModerationNote = clientReview.reason;
        if (aiModerationStatus === "rejected") { setAiReviewResult(aiModerationStatus); setNotice("Firebase AI Logic 사전 심사에서 게시 보류 판정이 나왔습니다: " + aiModerationNote); return; }
      } catch {
        aiModerationStatus = "manual_review";
        aiModerationNote = "Firebase AI Logic 응답을 받지 못해 서버 심사 및 운영자 확인이 필요합니다.";
      }
      // 서버 측 재검토를 유지해 브라우저에서 바꿀 수 있는 AI 판정만으로 게시 승인하지 않습니다.
      try {
        if (!functions) throw new Error("functions-unavailable");
        const review = httpsCallable(functions, "reviewCreatorUpload");
        const response = await review({ title, description, category: uploadCategory === "short" ? "short video" : uploadCategory, frames: thumbnailCandidates.slice(0, 5) });
        const result = response.data as { decision: string; reason?: string };
        const serverStatus = result.decision === "approve" ? "approved" : result.decision === "reject" ? "rejected" : "manual_review";
        aiModerationStatus = serverStatus;
        aiModerationNote = result.reason ?? aiModerationNote;
        if (serverStatus === "rejected") { setAiReviewResult(serverStatus); setNotice("서버 AI 심사에서 게시 보류 판정이 나왔습니다: " + aiModerationNote); return; }
      } catch {
        aiModerationStatus = "manual_review";
        aiModerationNote += " 서버 심사 연결이 확인되지 않아 운영자 확인 대기 상태입니다.";
      }
      if (isKidsUpload && aiModerationStatus !== "rejected") { aiModerationStatus = "manual_review"; aiModerationNote = "키즈 콘텐츠는 AI 결과와 별도로 운영자 검수 후 공개됩니다."; }
      setAiReviewResult(aiModerationStatus);
      if (uploadCategory === "short") {
        if (!file) return setNotice("숏카 영상 파일을 선택해 주세요.");
        const shortRef=doc(collection(db,"shorts"));const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-80);const storagePath=`users/${user.uid}/shorts/${shortRef.id}-${safeName}`;const videoRef=ref(storage,storagePath);
        await new Promise<void>((resolve,reject)=>{const task=uploadBytesResumable(videoRef,file,{contentType:file.type});task.on("state_changed",(snap)=>setNotice(`숏카 업로드 중 · ${Math.round(snap.bytesTransferred/snap.totalBytes*100)}%`),reject,resolve);});
        const videoURL=await getDownloadURL(videoRef);let musicURL="";if(shortMusicFile){const musicRef=ref(storage,`users/${user.uid}/shorts-music/${shortRef.id}`);await uploadBytesResumable(musicRef,shortMusicFile,{contentType:shortMusicFile.type});musicURL=await getDownloadURL(musicRef);}
        const payload={title:title.trim().slice(0,80),caption:description.trim().slice(0,500),videoURL,storagePath,ownerUid:user.uid,ownerName:user.displayName||"크리에이터",channelId,channelName:ownChannel.name,musicTitle:shortMusicTitle.trim().slice(0,100),musicURL,remixOfId:remixSourceId||"",hoonverseOriginal,kidsSafe:isKidsUpload,moderationStatus:isKidsUpload?"manual_review":aiModerationStatus,moderationNote:isKidsUpload?"키즈 콘텐츠는 운영자 검수 후 공개됩니다.":aiModerationNote,createdAt:serverTimestamp()};
        await setDoc(shortRef,payload);setShorts((items)=>[{id:shortRef.id,...payload,createdAt:undefined},...items]);setTitle("");setDescription("");setFile(null);setShortMusicTitle("");setShortMusicFile(null);setRightsConfirmed(false);setLegalConfirmed(false);setWorkUploadStep(1);setAiUsed(false);setHoonverseOriginal(false);setKidsSafe(false);setRemixSourceId("");setThumbnailCandidates([]);setThumbnailFile(null);setThumbnailPreview("");setNotice("숏카가 일반 작품 업로드 흐름으로 등록되었습니다.");setTab("shorts");return;
      }
      let fileUrl = "";
      let storagePath = "";
      let thumbnailURL = "";
      const workRef = doc(collection(db, "works"));
      const permalinkCode = workRef.id.slice(-8).toUpperCase();
      if (sourceType === "file" && file) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90);
        const folder = workVisibility === "private" ? "private-works" : "works";
        storagePath = "users/" + user.uid + "/" + folder + "/" + workRef.id + "-" + safeName;
        const objectRef = ref(storage, storagePath);
        await new Promise<void>((resolve, reject) => {
          const task = uploadBytesResumable(objectRef, file, { contentType: file.type });
          task.on("state_changed", (snapshot) => {
            setNotice(`파일 업로드 중 · ${Math.round(snapshot.bytesTransferred / snapshot.totalBytes * 100)}%`);
          }, reject, resolve);
        });
        if (workVisibility !== "private") fileUrl = await getDownloadURL(objectRef);
      }
      if (thumbnailFile) {
        const thumbnailRef = ref(storage, `users/${user.uid}/thumbnails/${workRef.id}`);
        await uploadBytesResumable(thumbnailRef, thumbnailFile, { contentType: thumbnailFile.type });
        thumbnailURL = await getDownloadURL(thumbnailRef);
      }
      await setDoc(workRef, {
        title: title.trim(), description: description.trim(), category: uploadCategory, permalinkCode,
        channelId, channelName: ownChannel.name, ownerUid: user.uid,
        ownerName: user.displayName || "크리에이터", fileUrl, storagePath,
        fileType: file?.type ?? "", youtubeId: yt, thumbnailURL, remixOfId: remixSourceId || "", visibility: workVisibility, kidsSafe:isKidsUpload, hoonverseOriginal, published: workVisibility !== "private" && aiModerationStatus === "approved" && !isKidsUpload, aiUsed, moderationStatus: isKidsUpload ? "manual_review" : aiModerationStatus, moderationNote: isKidsUpload ? "키즈 콘텐츠는 아동 안전성 확인을 위해 운영자 검수 후 키즈 모드에 공개됩니다." : aiModerationNote,
        copyrightDeclaration: "creator-confirmed", copyrightReviewStatus: "precheck-pending",
        copyrightReviewNote: "창작자 권리 확인 완료. AI 기반 자동 판정은 별도 심사 엔진 연결 후 제공됩니다.",
        createdAt: serverTimestamp()
      });
      const snap = await getDocs(query(collection(db, "works"), where("published", "==", true), where("visibility", "==", "public"), limit(100)));
      setWorks(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Work));
      setTitle(""); setDescription(""); setFile(null); setThumbnailFile(null); setThumbnailPreview(""); setThumbnailCandidates([]); setAiReviewResult(""); setYoutube(""); setRightsConfirmed(false); setLegalConfirmed(false); setWorkUploadStep(1); setWorkVisibility("public"); setAiUsed(false); setHoonverseOriginal(false); setKidsSafe(false); setRemixSourceId("");
      const workUrl = `${window.location.origin}/work/${encodeURIComponent(workRef.id)}/`;
      try { await navigator.clipboard.writeText(workUrl); setNotice("작품이 게시되었습니다. 고유 링크를 복사했습니다."); } catch { setNotice("작품이 게시되었습니다. 작품 상세에서 고유 링크를 복사할 수 있습니다."); } setTab("home");
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      const detail = code === "storage/unauthorized" ? "Storage 규칙에서 업로드가 거부되었습니다. 로그인 UID와 배포된 Storage 규칙을 확인해 주세요."
        : code === "storage/bucket-not-found" || code === "storage/project-not-found" ? "Firebase Storage 버킷이 아직 생성되지 않았습니다. Firebase Console에서 Storage를 초기화해야 합니다."
        : code === "storage/unknown" || code === "storage/retry-limit-exceeded" ? "Storage 연결 또는 네트워크 오류입니다. 버킷 주소와 네트워크 상태를 확인해 주세요."
        : code === "permission-denied" ? "작품 정보 저장이 Firestore 보안 규칙에 의해 거부되었습니다."
        : `업로드 또는 저장에 실패했습니다 (${code}). Firebase Storage 버킷, 규칙 배포, 파일 경로를 확인해 주세요.`;
      setNotice(detail);
    }
    finally { setBusy(false); }
  }


  const ownChannels = channels.filter((channel) => channel.ownerUid === user?.uid);
  const selectedChannel = channels.find((channel) => channel.id === selectedChannelId) ?? null;

  function openChannel(channelId: string) {
    setSelectedChannelId(channelId);
    setChannelSection("works");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?channel=${encodeURIComponent(channelId)}`);
  }

  function closeChannel() {
    setSelectedChannelId(null);
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }

  async function updateChannelVisibility(channel: Channel, visibility: Channel["visibility"]) {
    if (!user || !db || channel.ownerUid !== user.uid) return;
    setBusy(true);
    try {
      await updateDoc(doc(db, "channels", channel.id), { visibility, updatedAt: serverTimestamp() });
      setChannels((items) => items.map((item) => item.id === channel.id ? { ...item, visibility } : item));
      setNotice("채널 공개 범위가 변경되었습니다.");
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      setNotice(`채널 설정 저장 실패 (${code}). 권한과 Firestore 연결을 확인해 주세요.`);
    } finally { setBusy(false); }
  }

  async function saveMembershipTiers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db || !selectedChannel || selectedChannel.ownerUid !== user.uid) return;
    if (membershipTiers.length < 1 || membershipTiers.length > 3) return setNotice("멤버십은 1~3개 등급으로 구성해 주세요.");
    const valid = membershipTiers.map((tier) => ({
      ...tier, name: tier.name.trim(), description: tier.description.trim(),
      price: Number(tier.price)
    }));
    if (valid.some((tier) => !tier.name || tier.name.length > 30 || !tier.description || tier.description.length > 300 || !Number.isInteger(tier.price) || tier.price < 0 || tier.price > 1000000 || tier.price % 100 !== 0)) {
      return setNotice("각 등급의 이름·혜택 설명을 입력하고, 가격은 100원 단위 0~1,000,000원으로 설정해 주세요.");
    }
    if (new Set(valid.map((tier) => tier.name.toLocaleLowerCase("ko-KR"))).size !== valid.length) return setNotice("멤버십 등급 이름은 서로 다르게 설정해 주세요.");
    setBusy(true);
    try {
      await updateDoc(doc(db, "channels", selectedChannel.id), { membershipTiers: valid, updatedAt: serverTimestamp() });
      setChannels((items) => items.map((item) => item.id === selectedChannel.id ? { ...item, membershipTiers: valid } : item));
      setNotice("멤버십 안내 구성이 저장되었습니다. 실제 결제·가입·혜택 지급 기능은 아직 연결되지 않았습니다.");
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      setNotice(`멤버십 설정 저장 실패 (${code}).`);
    } finally { setBusy(false); }
  }

  async function toggleChannelSubscription(channel: Channel) {
    if (!user || !db) { setShowAuth(true); setMode("login"); return; }
    if (channel.ownerUid === user.uid) return setNotice("내 채널은 구독할 수 없습니다.");
    const subscriptionId = user.uid + "_" + channel.id;
    const subscriptionRef = doc(db, "channelSubscriptions", subscriptionId);
    try {
      if (subscribedChannelIds.includes(channel.id)) {
        await deleteDoc(subscriptionRef);
        setSubscribedChannelIds((items) => items.filter((id) => id !== channel.id));
        setChannelSubscriberCount((count) => Math.max(0, count - 1));
      } else {
        await setDoc(subscriptionRef, { subscriberUid: user.uid, channelId: channel.id, ownerUid: channel.ownerUid, createdAt: serverTimestamp() });
        setSubscribedChannelIds((items) => [...items, channel.id]);
        setChannelSubscriberCount((count) => count + 1);
      }
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      setNotice(`채널 구독 처리 실패 (${code}).`);
    }
  }

  async function publishChannelPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db || !storage || !selectedChannel || selectedChannel.ownerUid !== user.uid) return setNotice("내 채널에서 로그인한 뒤 게시물을 작성해 주세요.");
    const text = channelPostText.trim();
    if (!text && !channelPostFile) return setNotice("게시글 내용이나 첨부 파일을 추가해 주세요.");
    if (channelPostFile && channelPostFile.size > 70 * 1024 * 1024) return setNotice("커뮤니티 첨부 파일은 70MB 이하만 가능합니다.");
    setBusy(true);
    try {
      const privateChannel = selectedChannel.visibility === "private";
      const postRef = doc(collection(db, privateChannel ? "privateChannelPosts" : "channelPosts"));
      let fileUrl = "";
      let storagePath = "";
      if (channelPostFile) {
        const safeName = channelPostFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90);
        const folder = privateChannel ? "private-channel-posts" : "channel-posts";
        storagePath = `users/${user.uid}/${folder}/${selectedChannel.id}/${postRef.id}-${safeName}`;
        const fileRef = ref(storage, storagePath);
        await uploadBytesResumable(fileRef, channelPostFile, { contentType: channelPostFile.type || "application/octet-stream" });
        if (!privateChannel) fileUrl = await getDownloadURL(fileRef);
      }
      await setDoc(postRef, { channelId: selectedChannel.id, ownerUid: user.uid, text, fileUrl, storagePath, fileName: channelPostFile?.name ?? "", fileType: channelPostFile?.type ?? "", visibility: privateChannel ? "private" : "public", createdAt: serverTimestamp() });
      setChannelPosts((items) => [{ id: postRef.id, channelId: selectedChannel.id, ownerUid: user.uid, text, fileUrl, fileName: channelPostFile?.name ?? "", fileType: channelPostFile?.type ?? "", storagePath, visibility: privateChannel ? "private" : "public" }, ...items]);
      setChannelPostText(""); setChannelPostFile(null);
      setNotice("커뮤니티 게시물이 등록되었습니다.");
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      setNotice(`게시물 등록 실패 (${code}). Firebase Storage 활성화 및 보안 규칙을 확인해 주세요.`);
    } finally { setBusy(false); }
  }

  async function toggleCommunityReaction(postId:string,kind:"like"|"dislike") {
    if(!user||!db){setShowAuth(true);setMode("login");return;}
    const reactionRef=doc(db,"communityReactions",postId+"_"+user.uid);
    try { const snap=await getDoc(reactionRef); if(snap.exists()&&snap.data().kind===kind) { await deleteDoc(reactionRef); setMyReactions(v=>{const n={...v};delete n["community_"+postId];return n;}); } else { await setDoc(reactionRef,{postId,userUid:user.uid,kind,updatedAt:serverTimestamp()}); setMyReactions(v=>({...v,["community_"+postId]:kind})); const post=channelPosts.find(x=>x.id===postId); if(post) await sendNotification(post.ownerUid,"커뮤니티 반응",(user.displayName||"사용자")+"님이 게시글에 반응했습니다.","reaction","?channel="+post.channelId); } }
    catch { setNotice("커뮤니티 반응을 저장하지 못했습니다."); }
  }

  async function reportContent(contentType: "work"|"comment"|"community"|"short", contentId: string) {
    if (!user || !db) { setShowAuth(true); setMode("login"); return; }
    const categoryChoice = window.prompt("신고 유형을 선택해 주세요.\n1. 저작권 침해\n2. 유해 콘텐츠\n3. 괴롭힘·혐오\n4. 스팸·사기\n5. 기타");
    if (!categoryChoice?.trim()) return;
    const categoryMap: Record<string,string> = { "1":"copyright", "2":"harmful", "3":"harassment", "4":"spam", "5":"other" };
    const reasonCategory = categoryMap[categoryChoice.trim()] ?? "other";
    const reason = window.prompt("신고 내용을 구체적으로 적어 주세요. (최대 500자)");
    if (!reason?.trim()) return;
    try {
      await addDoc(collection(db, "contentReports"), { contentType, contentId, reasonCategory, reason: reason.trim().slice(0,500), reporterUid: user.uid, status: "pending", createdAt: serverTimestamp() });
      setNotice("신고가 접수되었습니다. 운영팀 검토 후 필요한 조치를 진행합니다.");
    } catch { setNotice("신고 접수에 실패했습니다. 로그인 상태와 Firestore 설정을 확인해 주세요."); }
  }

  async function submitBugReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db) { setShowAuth(true); setMode("login"); return; }
    const cleanTitle = bugTitle.trim(), cleanDescription = bugDescription.trim();
    if (!cleanTitle || cleanTitle.length > 100 || cleanDescription.length < 10 || cleanDescription.length > 2000) { setNotice("제목은 1~100자, 오류 상황은 10~2,000자로 입력해 주세요."); return; }
    setBusy(true);
    try {
      await addDoc(collection(db, "bugReports"), { category: bugCategory, title: cleanTitle, description: cleanDescription, page: window.location.href.slice(0,500), userAgent: navigator.userAgent.slice(0,500), reporterUid: user.uid, reporterName: user.displayName || "훈버스 회원", status: "pending", createdAt: serverTimestamp() });
      setBugTitle(""); setBugDescription(""); setNotice("오류 제보가 접수되었습니다. 운영팀에서 확인하겠습니다."); setTab("support");
    } catch { setNotice("오류 제보를 저장하지 못했습니다. 로그인 상태와 Firebase 연결을 확인해 주세요."); }
    finally { setBusy(false); }
  }
  async function resolveBugReport(item:{id:string},status:"resolved"|"dismissed") {
    if(!db||!isStaff)return;
    try { await updateDoc(doc(db,"bugReports",item.id),{status,reviewedBy:user?.uid??"",reviewedAt:serverTimestamp()}); setReviewBugReports(items=>items.filter(x=>x.id!==item.id)); }
    catch { setNotice("오류 제보 처리 결과를 저장하지 못했습니다."); }
  }

  async function toggleWorkReaction(kind: "like"|"dislike") {
    if (!selected || !user || !db) { setShowAuth(true); setMode("login"); return; }
    const reactionRef = doc(db, "workReactions", selected.id + "_" + user.uid);
    try {
      if (workReaction === kind) {
        await deleteDoc(reactionRef); setWorkReaction(null);
        if (kind === "like") setWorkLikeCount((count) => Math.max(0, count - 1));
        else setWorkDislikeCount((count) => Math.max(0, count - 1));
      } else {
        await setDoc(reactionRef, { workId: selected.id, userUid: user.uid, kind, updatedAt: serverTimestamp() });
        if (workReaction === "like") setWorkLikeCount((count) => Math.max(0, count - 1));
        if (workReaction === "dislike") setWorkDislikeCount((count) => Math.max(0, count - 1));
        if (kind === "like") setWorkLikeCount((count) => count + 1);
        else setWorkDislikeCount((count) => count + 1);
        setWorkReaction(kind);
        if (selected.ownerUid !== user.uid) await sendNotification(selected.ownerUid, "작품 반응", (user.displayName || "누군가") + (kind === "like" ? "님이 작품을 좋아합니다." : "님이 작품에 싫어요를 표시했습니다."), "reaction", "/work/" + encodeURIComponent(selected.id) + "/");
      }
    } catch { setNotice("반응을 저장하지 못했습니다."); }
  }

  async function saveWorkEdits(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db || !editingWork || editingWork.ownerUid !== user.uid) return;
    const cleanTitle = editingWorkTitle.trim();
    const cleanDescription = editingWorkDescription.trim();
    if (!cleanTitle || cleanTitle.length > 80 || cleanDescription.length > 500) return setNotice("제목은 1~80자, 설명은 500자 이내로 입력해 주세요.");
    if (editingReplacementFile && !storage) return setNotice("파일 저장소에 연결되지 않았습니다. 잠시 후 다시 시도해 주세요.");
    if (editingReplacementFile && editingReplacementFile.size > 310 * 1024 * 1024) return setNotice("교체 파일은 310MB 이하여야 합니다.");
    if (editingReplacementFile && editingWork.category === "book" && editingReplacementFile.type !== "application/pdf") return setNotice("PDF 도서는 PDF 파일로 교체해 주세요.");
    if (editingReplacementFile && (editingWork.category === "anime" || editingWork.category === "movie") && !["video/mp4", "video/webm"].includes(editingReplacementFile.type)) return setNotice("영상 작품은 MP4 또는 WebM 파일로 교체해 주세요.");
    if (editingReplacementFile && editingWork.category === "music" && !["audio/mpeg", "audio/mp4", "audio/aac", "audio/wav", "audio/ogg", "audio/webm"].includes(editingReplacementFile.type)) return setNotice("지원되는 오디오 파일로 교체해 주세요.");
    setBusy(true);
    let uploadedReplacementPath = "";
    try {
      let replacementUrl = editingWork.fileUrl ?? "";
      let replacementPath = editingWork.storagePath ?? "";
      let replacementType = editingWork.fileType ?? "";
      if (editingReplacementFile && storage) {
        const safeName = editingReplacementFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90);
        const folder = editingWorkVisibility === "private" ? "private-works" : "works";
        uploadedReplacementPath = "users/" + user.uid + "/" + folder + "/" + editingWork.id + "-revision-" + Date.now() + "-" + safeName;
        const replacementRef = ref(storage, uploadedReplacementPath);
        await uploadBytesResumable(replacementRef, editingReplacementFile, { contentType: editingReplacementFile.type });
        replacementPath = uploadedReplacementPath;
        replacementType = editingReplacementFile.type;
        replacementUrl = editingWorkVisibility === "private" ? "" : await getDownloadURL(replacementRef);
      }
      const mediaChanged = Boolean(editingReplacementFile);
      const nextPublished = mediaChanged ? false : editingWorkVisibility !== "private" && editingWork.moderationStatus === "approved";
      await updateDoc(doc(db, "works", editingWork.id), {
        title: cleanTitle, description: cleanDescription, visibility: editingWorkVisibility,
        ...(mediaChanged ? { fileUrl: replacementUrl, storagePath: replacementPath, fileType: replacementType, youtubeId: "", moderationStatus: "manual_review", moderationNote: "수정 파일이 등록되어 운영자 재검토 대기 중입니다." } : {}),
        published: nextPublished, updatedAt: serverTimestamp()
      });
      if (mediaChanged && storage && editingWork.storagePath && editingWork.storagePath !== replacementPath) await deleteObject(ref(storage, editingWork.storagePath)).catch(() => undefined);
      const updated = { ...editingWork, title: cleanTitle, description: cleanDescription, visibility: editingWorkVisibility, fileUrl: replacementUrl, storagePath: replacementPath, fileType: replacementType, youtubeId: mediaChanged ? "" : editingWork.youtubeId, moderationStatus: mediaChanged ? "manual_review" : editingWork.moderationStatus, published: nextPublished };
      setWorks((items) => items.map((item) => item.id === updated.id ? updated : item));
      setSelected((current) => current?.id === updated.id ? updated : current);
      setEditingWork(null); setEditingReplacementFile(null);
      setNotice(mediaChanged ? "기존 작품의 파일을 새 수정본으로 교체했습니다. 공개 전 운영자 재검토가 진행됩니다." : "작품 정보를 수정했습니다.");
    } catch {
      if (uploadedReplacementPath && storage) await deleteObject(ref(storage, uploadedReplacementPath)).catch(() => undefined);
      setNotice("작품 수정에 실패했습니다. 파일 형식과 Firebase 권한을 확인해 주세요.");
    }
    finally { setBusy(false); }
  }

  async function deleteWork(work: Work) {
    if (!user || !db || !storage || work.ownerUid !== user.uid) return;
    if (!window.confirm("이 작품과 저장된 파일 및 썸네일을 삭제할까요? 이 작업은 되돌릴 수 없습니다.")) return;
    setBusy(true);
    try {
      if (work.storagePath) await deleteObject(ref(storage, work.storagePath)).catch(() => undefined);
      await deleteObject(ref(storage, `users/${user.uid}/thumbnails/${work.id}`)).catch(() => undefined);
      await deleteDoc(doc(db, "works", work.id));
      setWorks((items) => items.filter((item) => item.id !== work.id));
      if (selected?.id === work.id) setSelected(null);
      setEditingWork(null);
      setNotice("작품과 연결된 파일을 삭제했습니다.");
    } catch { setNotice("작품 삭제에 실패했습니다. 권한과 Storage 규칙을 확인해 주세요."); }
    finally { setBusy(false); }
  }

  async function saveCommentEdit(commentId: string, contentType: "work" | "short", contentId: string) {
    if (!user || !db || !editingCommentText.trim()) return;
    const current = contentType === "work"
      ? workComments.find((item) => item.id === commentId)
      : (shortComments[contentId] || []).find((item) => item.id === commentId);
    if (!current || current.ownerUid !== user.uid) return;
    const cleanText = editingCommentText.trim().slice(0, 1000);
    try {
      await updateDoc(doc(db, "contentComments", commentId), { text: cleanText, updatedAt: serverTimestamp() });
      if (contentType === "work") setWorkComments((items) => items.map((item) => item.id === commentId ? { ...item, text: cleanText } : item));
      else setShortComments((items) => ({ ...items, [contentId]: (items[contentId] || []).map((item) => item.id === commentId ? { ...item, text: cleanText } : item) }));
      setEditingCommentId(null); setEditingCommentText("");
      setNotice("댓글을 수정했습니다.");
    } catch { setNotice("댓글 수정에 실패했습니다."); }
  }

  async function deleteComment(commentId: string, contentType: "work" | "short", contentId: string) {
    if (!user || !db) return;
    const current = contentType === "work"
      ? workComments.find((item) => item.id === commentId)
      : (shortComments[contentId] || []).find((item) => item.id === commentId);
    if (!current || current.ownerUid !== user.uid || !window.confirm("이 댓글을 삭제할까요?")) return;
    try {
      await deleteDoc(doc(db, "contentComments", commentId));
      if (contentType === "work") setWorkComments((items) => items.filter((item) => item.id !== commentId));
      else setShortComments((items) => ({ ...items, [contentId]: (items[contentId] || []).filter((item) => item.id !== commentId) }));
      setNotice("댓글을 삭제했습니다.");
    } catch { setNotice("댓글 삭제에 실패했습니다."); }
  }

  async function saveChannelPostEdit(post: ChannelPost) {
    if (!user || !db || post.ownerUid !== user.uid || !editingPostText.trim()) return;
    const collectionName = post.visibility === "private" ? "privateChannelPosts" : "channelPosts";
    const cleanText = editingPostText.trim().slice(0, 3000);
    try {
      await updateDoc(doc(db, collectionName, post.id), { text: cleanText, updatedAt: serverTimestamp() });
      setChannelPosts((items) => items.map((item) => item.id === post.id ? { ...item, text: cleanText } : item));
      setEditingPostId(null); setEditingPostText("");
      setNotice("커뮤니티 게시글을 수정했습니다.");
    } catch { setNotice("게시글 수정에 실패했습니다."); }
  }

  async function deleteChannelPost(post: ChannelPost) {
    if (!user || !db || !storage || post.ownerUid !== user.uid || !window.confirm("게시글과 첨부 파일을 삭제할까요?")) return;
    const collectionName = post.visibility === "private" ? "privateChannelPosts" : "channelPosts";
    try {
      await deleteDoc(doc(db, collectionName, post.id));
      if (post.storagePath) await deleteObject(ref(storage, post.storagePath)).catch(() => undefined);
      setChannelPosts((items) => items.filter((item) => item.id !== post.id));
      setNotice("게시글과 첨부 파일을 삭제했습니다.");
    } catch { setNotice("게시글 삭제에 실패했습니다."); }
  }

  async function addWorkComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !user || !db || !workCommentText.trim()) { if (!user) { setShowAuth(true); setMode("login"); } return; }
    try {
      const refDoc = await addDoc(collection(db, "contentComments"), { contentType: "work", contentId: selected.id, text: workCommentText.trim().slice(0,1000), ownerUid: user.uid, ownerName: user.displayName || "사용자", createdAt: serverTimestamp() }); await sendNotification(selected.ownerUid, "새 댓글", (user.displayName || "사용자") + "님이 작품에 댓글을 남겼습니다.", "comment", "/work/" + encodeURIComponent(selected.id) + "/");
      setWorkComments((items) => [{ id: refDoc.id, text: workCommentText.trim(), ownerName: user.displayName || "사용자", ownerUid: user.uid }, ...items]);
      setWorkCommentText("");
    } catch { setNotice("댓글 등록에 실패했습니다."); }
  }



  async function toggleCommentReaction(commentId:string,kind:"like"|"dislike") {
    if(!user||!db){setShowAuth(true);setMode("login");return;}
    const reactionRef=doc(db,"commentReactions",commentId+"_"+user.uid);
    try { const snap=await getDoc(reactionRef); if(snap.exists()&&snap.data().kind===kind) { await deleteDoc(reactionRef); setMyReactions(v=>{const n={...v};delete n["comment_"+commentId];return n;}); } else { await setDoc(reactionRef,{commentId,userUid:user.uid,kind,updatedAt:serverTimestamp()}); setMyReactions(v=>({...v,["comment_"+commentId]:kind})); } }
    catch { setNotice("댓글 반응을 저장하지 못했습니다."); }
  }

  async function toggleShortReaction(shortId:string,kind:"like"|"dislike") {
    if(!user||!db){setShowAuth(true);setMode("login");return;}
    const reactionRef=doc(db,"shortReactions",shortId+"_"+user.uid);
    try {
      const snap=await getDoc(reactionRef);const oldKind=snap.exists()?(snap.data().kind as "like"|"dislike"):null;
      if(oldKind===kind){await deleteDoc(reactionRef);setMyReactions(v=>{const n={...v};delete n["short_"+shortId];return n;});}
      else{await setDoc(reactionRef,{shortId,userUid:user.uid,kind,updatedAt:serverTimestamp()});setMyReactions(v=>({...v,["short_"+shortId]:kind}));}
      setShortReactionCounts(v=>{const old=v[shortId]??{like:0,dislike:0};const next={...old};if(oldKind)next[oldKind]=Math.max(0,next[oldKind]-1);if(oldKind!==kind)next[kind]++;return {...v,[shortId]:next};});
    } catch { setNotice("숏카 반응을 저장하지 못했습니다."); }
  }

  async function addShortComment(event:FormEvent<HTMLFormElement>,shortId:string) {
    event.preventDefault();
    if(!user||!db){setShowAuth(true);setMode("login");return;}
    const value=(shortCommentText[shortId]||"").trim();
    if(!value)return;
    try {
      const refDoc=await addDoc(collection(db,"contentComments"),{contentType:"short",contentId:shortId,text:value.slice(0,1000),ownerUid:user.uid,ownerName:user.displayName||"사용자",createdAt:serverTimestamp()}); const shortOwner=shorts.find(x=>x.id===shortId)?.ownerUid; if(shortOwner) await sendNotification(shortOwner,"새 숏카 댓글",(user.displayName||"사용자")+"님이 숏카에 댓글을 남겼습니다.","comment","?short="+shortId);
      setShortComments((items)=>({...items,[shortId]:[{id:refDoc.id,text:value,ownerName:user.displayName||"사용자",ownerUid:user.uid},...(items[shortId]||[])]}));
      setShortCommentText((items)=>({...items,[shortId]:""}));
    } catch { setNotice("숏카 댓글을 등록하지 못했습니다."); }
  }

  async function remixShort(short:ShortVideo) {
    if(!user){setShowAuth(true);setMode("login");return;}
    setRemixSourceId(short.id);setTitle("리믹스: "+short.title);setDescription("원작 숏카: "+short.title+" · 원작자: "+short.ownerName+"\\n새로운 영상과 창작 내용을 추가해 주세요.");setUploadCategory("short");setSourceType("file");setShortMusicTitle(short.musicTitle||"");setShortMusicFile(null);setFile(null);setWorkUploadStep(1);setRightsConfirmed(false);setLegalConfirmed(false);setTab("upload");
    setNotice("리믹스는 원작자의 허락 또는 이용 조건을 확인한 뒤 일반 업로드에서 새 숏카 파일을 등록해 주세요.");
  }

  async function remixWork(work:Work) {
    if(!user){setShowAuth(true);setMode("login");return;}
    setRemixSourceId(work.id);setTitle("리믹스: "+work.title);setDescription("원작: "+work.title+" · 원작자: "+work.ownerName+"\n새로운 해석과 창작 내용을 입력해 주세요.");setUploadCategory(work.category);setSourceType("file");setTab("upload");setSelected(null);
    setNotice("리믹스 작품은 원작자의 허락 또는 이용 조건을 확인한 뒤 직접 새 파일을 업로드해 주세요. 원작 출처가 표시됩니다.");
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || !db) return;
    const cleanName = profileName.trim();
    const cleanBio = profileBio.trim();
    if (!cleanName) return setNotice("닉네임을 입력해 주세요.");
    setBusy(true);
    try {
      let photoURL = user.photoURL ?? "";
      if (profilePhotoFile) {
        if (!storage) throw new Error("storage-unavailable");
        if (!profilePhotoFile.type.startsWith("image/") || profilePhotoFile.size > 5 * 1024 * 1024) {
          throw new Error("invalid-profile-image");
        }
        const photoRef = ref(storage, `users/${user.uid}/profile/avatar`);
        await uploadBytesResumable(photoRef, profilePhotoFile, { contentType: profilePhotoFile.type });
        photoURL = await getDownloadURL(photoRef);
      }
      await updateProfile(user, { displayName: cleanName, photoURL });
      await setDoc(doc(db, "users", user.uid), {
        displayName: cleanName, bio: cleanBio, email: user.email ?? "",
        photoURL, updatedAt: serverTimestamp()
      }, { merge: true });
      setProfileName(cleanName);
      setProfilePhotoUrl(photoURL);
      setProfilePhotoFile(null);
      setNotice("프로필이 저장되었습니다.");
    } catch (error) {
      setNotice((error as Error).message === "invalid-profile-image"
        ? "프로필 사진은 이미지 파일이며 5MB 이하여야 합니다."
        : "프로필 저장에 실패했습니다. Firebase Storage 규칙과 설정을 확인해 주세요.");
    } finally { setBusy(false); }
  }

  async function toggleFollow(channel: Channel) {
    if (!user || !db) { setShowAuth(true); setMode("login"); return; }
    if (channel.ownerUid === user.uid) return setNotice("내 채널은 팔로우할 수 없습니다.");
    const followRef = doc(db, "follows", user.uid + "_" + channel.ownerUid);
    try {
      if (followingIds.includes(channel.ownerUid)) {
        await deleteDoc(followRef);
        setFollowingIds((ids) => ids.filter((id) => id !== channel.ownerUid));
        setNotice("팔로우를 취소했습니다.");
      } else {
        await setDoc(followRef, { followerUid: user.uid, followingUid: channel.ownerUid, channelId: channel.id, createdAt: serverTimestamp() });
        setFollowingIds((ids) => [...ids, channel.ownerUid]);
        setNotice("크리에이터를 팔로우했습니다.");
      }
    } catch { setNotice("팔로우 처리에 실패했습니다. Firestore 규칙을 확인해 주세요."); }
  }

  async function withdrawAccount() {
    if (!user || !db || !storage || !user.email) return setNotice("이메일 계정으로 로그인한 경우에만 탈퇴할 수 있습니다.");
    if (!deletePassword) return setNotice("본인 확인을 위해 현재 비밀번호를 입력해 주세요.");
    if (!window.confirm("정말 탈퇴할까요? 내 프로필, 채널, 작품 파일과 팔로우 정보가 삭제되며 복구할 수 없습니다.")) return;
    setBusy(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, deletePassword));
      const [myWorks, myChannels, asFollower, asFollowing] = await Promise.all([
        getDocs(query(collection(db, "works"), where("ownerUid", "==", user.uid))),
        getDocs(query(collection(db, "channels"), where("ownerUid", "==", user.uid))),
        getDocs(query(collection(db, "follows"), where("followerUid", "==", user.uid))),
        getDocs(query(collection(db, "follows"), where("followingUid", "==", user.uid)))
      ]);
      const relatedDocs = [...myWorks.docs, ...myChannels.docs, ...asFollower.docs, ...asFollowing.docs];
      await Promise.all(relatedDocs.map((item) => deleteDoc(item.ref)));
      await deleteDoc(doc(db, "users", user.uid)).catch(() => undefined);
      const stored = await listAll(ref(storage, "users/" + user.uid + "/works")).catch(() => ({ items: [] }));
      await Promise.all(stored.items.map((item) => deleteObject(item)));
      const channelFiles = await listAll(ref(storage, "users/" + user.uid + "/channels")).catch(() => ({ items: [], prefixes: [] }));
      await Promise.all(channelFiles.prefixes.map(async (folder) => { const files = await listAll(folder); await Promise.all(files.items.map((item) => deleteObject(item))); }));
      await deleteObject(ref(storage, "users/" + user.uid + "/profile/avatar")).catch(() => undefined);
      await deleteUser(user);
      setUser(null); setFollowingIds([]); setDeletePassword("");
      setNotice("계정 탈퇴가 완료되었습니다.");
    } catch (error) {
      const code = (error as { code?: string }).code;
      setNotice(code === "auth/wrong-password" || code === "auth/invalid-credential"
        ? "비밀번호가 올바르지 않습니다."
        : code === "auth/requires-recent-login"
          ? "보안을 위해 다시 로그인한 뒤 탈퇴를 진행해 주세요."
          : "탈퇴에 실패했습니다. Firebase 권한과 계정 상태를 확인해 주세요.");
    } finally { setBusy(false); }
  }


  return (
    <main className={`hv-shell ${theme === "light" ? "theme-light" : "theme-dark"} ${kidsMode ? "kids-mode" : ""}`}>
      <header className="hv-header">
        <button className="hv-brand" onClick={() => { setTab("home"); setSelected(null); setSelectedChannelId(null); window.history.replaceState(window.history.state, "", window.location.pathname); }}><span className="hv-mark">✦</span><span>훈버스 <b>HOONVERSE</b></span></button>
        <button className="hv-search-launch" type="button" onClick={() => { setSearchOpen(true); setTimeout(() => document.getElementById("hv-global-search")?.focus(), 0); }} aria-label="전체 검색" title="검색"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.6"/><path d="m16 16 5 5"/></svg></button>
        <nav className="hv-desktop-nav" aria-label="주요 메뉴">{!kidsMode && <><Link href="/" className={!genreTitle ? "active" : ""}>홈</Link><a href="/anime/" className={initialCategory === "anime" ? "active" : ""}>애니</a><a href="/movies/" className={initialCategory === "movie" ? "active" : ""}>영화</a><a href="/books/" className={initialCategory === "book" ? "active" : ""}>도서</a><a href="/music/" className={initialTab === "music" ? "active" : ""}>뮤직온</a><button onClick={() => { setSelectedChannelId(null); setSelected(null); setTab("channels"); }}>채널</button><button onClick={() => { setSelectedChannelId(null); setSelected(null); setTab("shorts"); }}>숏카</button><button onClick={() => { setSelectedChannelId(null); setSelected(null); setTab("upload"); }}>업로드</button></>}</nav>
        <div className="hv-account"><button className="hv-button hv-theme-toggle" onClick={() => setTheme(theme === "light" ? "dark" : "light")} aria-label="테마 전환" title={theme === "light" ? "다크 모드" : "라이트 모드"}>{theme === "light" ? "☾" : "☀"}</button>{!kidsMode && <><button className="hv-button hv-header-notify" onClick={() => setTab("notifications")} aria-label="알림" title="알림"><svg viewBox="0 0 24 24" aria-hidden="true" className="hv-bell-icon"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>{unreadCount > 0 && <i>{unreadCount > 99 ? "99+" : unreadCount}</i>}</button><button className="hv-button hv-settings-shortcut" onClick={() => setTab("settings")} aria-label="설정" title="설정">⚙</button></>}<button className="hv-button hv-kids-shortcut" onClick={() => { setKidsMode(!kidsMode); setTab("home"); setSelected(null); setSelectedChannelId(null); }} aria-label={kidsMode ? "키즈 모드 종료" : "훈버스 키즈"} title={kidsMode ? "키즈 모드 종료" : "훈버스 키즈"}>{kidsMode ? "일반" : "🧸 키즈"}</button>{user ? <><span className="hv-account-identity">{user.photoURL ? <img className="hv-avatar hv-avatar-small" src={user.photoURL} alt="" /> : <span className="hv-avatar hv-avatar-small hv-avatar-fallback">{(user.displayName || user.email || "H").slice(0,1).toUpperCase()}</span>}{user.displayName || user.email}</span><button className="hv-button" onClick={() => auth && signOut(auth)}>로그아웃</button></> : <button className="hv-button hv-primary" onClick={() => { setMode("login"); setShowAuth(true); }}>로그인 / 가입</button>}</div>
      </header>
      {kidsMode && <div className="hv-kids-banner"><b>🧸 훈버스 키즈 🌈✨ 🐻 🐰</b><span>운영자 검수를 통과한 아동용 콘텐츠만 표시합니다.</span><button className="hv-button" onClick={() => setKidsMode(false)}>일반 모드로 나가기</button></div>}
      {!kidsMode && <nav className="hv-mobile-genre-nav" aria-label="장르별 바로가기"><a href="/anime/">애니메이션</a><a href="/movies/">영화</a><a href="/books/">PDF 도서</a><a href="/music/">뮤직온</a></nav>}

      {notice && <button className="hv-notice" onClick={() => setNotice("")}>{notice}　×</button>}

      {selected ? <section className="hv-detail">
        <button className="hv-button" onClick={() => setSelected(null)}>← 목록으로</button>
        <div className="hv-player">
          {selected.youtubeId ? <div className="hv-embed-frame"><iframe src={`https://www.youtube-nocookie.com/embed/${selected.youtubeId}?rel=0&modestbranding=1`} title={selected.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen /> </div> :
            selected.fileType === "application/pdf" ? <HoonversePdfReader src={selected.fileUrl ?? ""} storagePath={selected.storagePath} title={selected.title} /> :
            selected.category === "music" ? <HoonverseMusicPlayer src={selected.fileUrl ?? ""} title={selected.title} cover={selected.thumbnailURL} /> :
            selected.fileUrl ? <HoonverseVideoPlayer src={selected.fileUrl} title={selected.title} poster={selected.thumbnailURL} kidsMode={kidsMode} recommendations={works.filter(work=>work.id!==selected.id&&work.published===true&&work.visibility==="public"&&(work.category==="anime"||work.category==="movie")&&Boolean(work.fileUrl)&&(!kidsMode||(work.kidsSafe===true&&work.moderationStatus==="approved"))).sort((x,y)=>Number(y.viewsCount??0)-Number(x.viewsCount??0)).slice(0,4)} onSelectRecommendation={(id)=>{const next=works.find(work=>work.id===id);if(next)setSelected(next);}} onBrowse={()=>{setSelected(null);setTab("home");}} /> :
            <div className="hv-player-empty">재생할 영상 파일이 연결되어 있지 않습니다.</div>}
        </div>
        <span className="hv-eyebrow">{categoryName[selected.category]}</span><h1>{selected.title}</h1><button className="hv-detail-expand" type="button" aria-expanded={workDetailsExpanded} onClick={() => setWorkDetailsExpanded((v) => !v)}>{workDetailsExpanded ? "설명 접기 ⌃" : "작품 설명 펼치기 ⌄"}</button>{workDetailsExpanded && <div className="hv-work-description"><p>{selected.description}</p><div className="hv-stat-grid"><article><b>조회수</b><strong>{Number(selected.viewsCount ?? 0).toLocaleString("ko-KR")}회</strong></article><article><b>좋아요</b><strong>{workLikeCount.toLocaleString("ko-KR")}</strong></article><article><b>싫어요</b><strong>{workDislikeCount.toLocaleString("ko-KR")}</strong></article><article><b>업로드 날짜</b><strong>{selected.createdAt?.seconds ? new Date(selected.createdAt.seconds * 1000).toLocaleDateString("ko-KR") : "정보 없음"}</strong></article><article><b>AI 사용 여부</b><strong>{selected.aiUsed ? "사용" : "미사용"}</strong></article><article><b>공개 범위</b><strong>{selected.visibility === "private" ? "비공개" : selected.visibility === "unlisted" ? "일부 공개" : "공개"}</strong></article></div></div>}
        {selected.ownerUid === user?.uid && <div className="hv-social-actions"><button className="hv-button" type="button" onClick={() => { setEditingWork(selected); setEditingWorkTitle(selected.title); setEditingWorkDescription(selected.description); setEditingWorkVisibility(selected.visibility ?? "public"); setEditingReplacementFile(null); }}>작품 정보 수정</button><button className="hv-button hv-danger" type="button" disabled={busy} onClick={() => deleteWork(selected)}>작품 삭제</button></div>}
        {editingWork?.id === selected.id && <form className="hv-form" onSubmit={saveWorkEdits}><h3>작품 정보 편집</h3><label>작품 제목<input value={editingWorkTitle} onChange={(e) => setEditingWorkTitle(e.target.value)} maxLength={80} required/></label><label>작품 설명<textarea value={editingWorkDescription} onChange={(e) => setEditingWorkDescription(e.target.value)} maxLength={500}/></label><label>수정 파일 교체<input type="file" accept={editingWork.category === "book" ? "application/pdf" : editingWork.category === "music" ? "audio/*" : "video/mp4,video/webm"} onChange={(e) => setEditingReplacementFile(e.target.files?.[0] ?? null)}/><small>새 파일을 선택하면 기존 작품의 파일만 교체합니다. 작품 ID, 댓글, 조회수, 공유 링크는 유지됩니다. 최대 310MB. 파일을 선택하지 않으면 기존 파일은 그대로 유지됩니다.</small></label><label>작품 공개 범위<select value={editingWorkVisibility} onChange={(e) => setEditingWorkVisibility(e.target.value as "public" | "unlisted" | "private")}><option value="public">공개 — 전체 이용자에게 표시</option><option value="unlisted">일부 공개 — 링크를 통해 접근</option><option value="private">비공개 — 나만 보기</option></select></label><div className="hv-step-actions"><button type="button" className="hv-button" onClick={() => setEditingWork(null)}>취소</button><button className="hv-button hv-primary" disabled={busy}>변경사항 저장</button></div></form>}
        <p className="hv-muted">{selected.channelName} · {selected.ownerName}</p>{selected.hoonverseOriginal && <span className="hv-original-badge">✦ 훈버스 오리지널</span>}{selected.aiUsed && <span className="hv-ai-badge">AI 활용 작품</span>}{selected.moderationStatus === "manual_review" && selected.ownerUid === user?.uid && <span className="hv-remix-credit">AI 심사: 운영자 확인 대기 · {selected.moderationNote}</span>}{selected.remixOfId && <small className="hv-remix-credit">↗ 원작에서 파생된 리믹스 · 작품 ID {selected.remixOfId}</small>}<div className="hv-social-actions"><button className={"hv-button " + (workReaction === "like" ? "active" : "")} aria-pressed={workReaction === "like"} onClick={()=>toggleWorkReaction("like")}>♥ 좋아요 {workLikeCount.toLocaleString("ko-KR")}</button><button className={"hv-button " + (workReaction === "dislike" ? "active" : "")} aria-pressed={workReaction === "dislike"} onClick={()=>toggleWorkReaction("dislike")}>싫어요 {workDislikeCount.toLocaleString("ko-KR")}</button><a className="hv-button hv-permalink" href={"/work/"+encodeURIComponent(selected.id)+"/"} onClick={(event)=>{event.preventDefault();const url=window.location.origin+"/work/"+encodeURIComponent(selected.id)+"/";navigator.clipboard.writeText(url).then(()=>setNotice("작품 고유 URL을 복사했습니다."));}}>작품 URL 복사</a><button className="hv-button" onClick={()=>navigator.clipboard.writeText(window.location.origin+"/work/"+encodeURIComponent(selected.id)+"/").then(()=>setNotice("작품 고유 URL을 복사했습니다."))}>공유</button><button className="hv-button" onClick={()=>remixWork(selected)}>리믹스</button><button className="hv-button hv-danger" onClick={()=>reportContent("work",selected.id)}>신고</button></div><section className="hv-comments"><h2>댓글</h2><form onSubmit={addWorkComment}><textarea value={workCommentText} onChange={(e)=>setWorkCommentText(e.target.value)} maxLength={1000} placeholder="작품에 대한 생각을 남겨보세요."/><button className="hv-button hv-primary" disabled={!workCommentText.trim()}>댓글 등록</button></form>{workComments.map((comment)=><article className="hv-comment" key={comment.id}><b>{comment.ownerName}</b>{editingCommentId === comment.id ? <><textarea value={editingCommentText} onChange={(e)=>setEditingCommentText(e.target.value)} maxLength={1000}/><button className="hv-button hv-primary" onClick={()=>saveCommentEdit(comment.id,"work",selected.id)}>저장</button><button className="hv-button" onClick={()=>setEditingCommentId(null)}>취소</button></> : <p>{comment.text}</p>}{comment.ownerUid === user?.uid && editingCommentId !== comment.id && <><button className="hv-button" onClick={()=>{setEditingCommentId(comment.id);setEditingCommentText(comment.text);}}>수정</button><button className="hv-button hv-danger" onClick={()=>deleteComment(comment.id,"work",selected.id)}>삭제</button></>}<button className={myReactions["comment_"+comment.id]==="like"?"active":""} onClick={()=>toggleCommentReaction(comment.id,"like")}>♥</button><button className={myReactions["comment_"+comment.id]==="dislike"?"active":""} onClick={()=>toggleCommentReaction(comment.id,"dislike")}>싫어요</button><button onClick={()=>reportContent("comment",comment.id)}>신고</button></article>)}</section>{selected.category !== "book" && selected.category !== "music" && <section className="hv-popular-videos"><div className="hv-my-section-heading"><div><span className="hv-eyebrow">TRENDING NOW</span><h2>인기 동영상</h2></div><span>많이 본 창작 영상</span></div><div className="hv-popular-grid">{works.filter((work) => work.id !== selected.id && work.category !== "book" && work.category !== "music" && work.visibility === "public").sort((a,b) => Number(b.viewsCount ?? 0) - Number(a.viewsCount ?? 0)).slice(0,6).map((work) => <button className="hv-popular-card" key={work.id} onClick={() => { setSelected(work); setWorkDetailsExpanded(true); }}><span className="hv-popular-thumb">{work.thumbnailURL ? <img src={work.thumbnailURL} alt=""/> : "▶"}</span><span><b>{work.title}</b><small>{work.channelName} · 조회수 {Number(work.viewsCount ?? 0).toLocaleString("ko-KR")}회</small></span></button>)}</div></section>}
      </section> : selectedChannel ? <section className="hv-channel-page">
        <button className="hv-button" onClick={closeChannel}>← 채널 목록</button>
        <div className="hv-channel-cover" style={selectedChannel.bannerURL ? { backgroundImage: `linear-gradient(90deg,rgba(10,20,40,.72),rgba(10,20,40,.18)),url("${selectedChannel.bannerURL}")` } : undefined}>
          {selectedChannel.avatarURL ? <img src={selectedChannel.avatarURL} alt="" className="hv-avatar hv-avatar-large"/> : <span className="hv-avatar hv-avatar-large">H</span>}
          <div><span className="hv-eyebrow">HOONVERSE CHANNEL</span><h1>{selectedChannel.name}</h1><small>구독자 {channelSubscriberCount.toLocaleString("ko-KR")}명 · 전체 조회수 {channelTotalViews.toLocaleString("ko-KR")}회</small></div>
          {user?.uid !== selectedChannel.ownerUid && <button className="hv-button hv-primary" onClick={() => toggleChannelSubscription(selectedChannel)}>{subscribedChannelIds.includes(selectedChannel.id) ? "구독 중" : "채널 구독"}</button>}<button className="hv-button hv-channel-share" onClick={() => navigator.clipboard.writeText(window.location.origin + window.location.pathname + "?channel=" + selectedChannel.id).then(() => setNotice("채널 공유 링크를 복사했습니다.")).catch(() => setNotice("링크 복사에 실패했습니다. 주소창의 URL을 복사해 주세요."))}>채널 링크 공유</button>
        </div>
        <div className="hv-channel-profile-actions"><button className="hv-button" type="button" onClick={() => setChannelSection(channelSection === "about" ? "works" : "about")}>ⓘ 채널 설명 보기</button></div>
        <nav className="hv-channel-tabs"><button className={channelSection === "works" ? "active" : ""} onClick={() => setChannelSection("works")}>작품</button><button className={channelSection === "community" ? "active" : ""} onClick={() => setChannelSection("community")}>커뮤니티</button><button className={channelSection === "membership" ? "active" : ""} onClick={() => setChannelSection("membership")}>멤버십</button>{user?.uid === selectedChannel.ownerUid && <button className={channelSection === "settings" ? "active" : ""} onClick={() => { setMembershipTiers(selectedChannel.membershipTiers?.length ? selectedChannel.membershipTiers : [{ id: "tier-1", name: "서포터", price: 4900, description: "창작 활동을 응원하는 멤버십" }]); setChannelSection("settings"); }}>채널 설정</button>}</nav>
        {channelSection === "works" && <div className="hv-channel-content"><h2>채널 작품</h2><div className="hv-work-grid">{works.filter((work) => work.channelId === selectedChannel.id && (work.visibility === "public" || work.visibility === "unlisted") && (!kidsMode || (work.kidsSafe === true && work.published === true && work.moderationStatus === "approved"))).map((work) => <button className="hv-work-card" key={work.id} onClick={() => setSelected(work)}>{work.thumbnailURL ? <img className="hv-work-card-image" src={work.thumbnailURL} alt=""/> : <span className={`hv-art ${work.category}`}>{work.category === "music" ? "♫" : work.category === "book" ? "▤" : work.category === "movie" ? "▣" : "✧"}</span>}<span className="hv-work-type">{categoryName[work.category]}</span>{work.hoonverseOriginal && <span className="hv-original-badge">✦ 훈버스 오리지널</span>}{work.aiUsed && <span className="hv-ai-badge">AI 활용</span>}{work.kidsSafe && <span className="hv-kids-tag">키즈 검수 콘텐츠</span>}<b>{work.title}</b><p>{work.description}</p><small>조회수 {Number(work.viewsCount ?? 0).toLocaleString("ko-KR")}회</small></button>)}</div><div className="hv-channel-shorts"><h3>채널 숏카</h3><div className="hv-work-grid">{shorts.filter((item)=>item.channelId===selectedChannel.id&&(item.moderationStatus==="approved"||!item.moderationStatus||item.ownerUid===user?.uid)&&(!kidsMode||(item.kidsSafe===true&&item.moderationStatus==="approved"))).map((item)=><button className="hv-work-card hv-channel-short-card" key={item.id} onClick={()=>{setTab("shorts");setSelected(null);window.setTimeout(()=>document.getElementById("short-"+item.id)?.scrollIntoView({behavior:"smooth",block:"center"}),80);}}><span className="hv-art short">▶</span><span className="hv-work-type">숏카 영상</span><b>{item.title}</b><p>{item.caption}</p><small>{item.ownerName}</small></button>)}</div>{shorts.filter((item)=>item.channelId===selectedChannel.id).length===0&&<p className="hv-muted">아직 등록된 숏카가 없습니다.</p>}</div>{works.filter((work)=>work.channelId===selectedChannel.id).length===0&&shorts.filter((item)=>item.channelId===selectedChannel.id).length===0&&<p className="hv-muted">아직 등록된 작품이 없습니다.</p>}</div>}
        {channelSection === "community" && <div className="hv-channel-content"><h2>커뮤니티</h2>{user?.uid === selectedChannel.ownerUid && <form className="hv-form hv-post-form" onSubmit={publishChannelPost}><label>새 게시물<textarea value={channelPostText} onChange={(e) => setChannelPostText(e.target.value)} maxLength={3000} placeholder="구독자와 나눌 소식을 작성해 보세요."/></label><label>파일 첨부<input type="file" onChange={(e) => setChannelPostFile(e.target.files?.[0] ?? null)}/><small>문서·이미지·영상·음악 파일 등 최대 70MB</small></label>{channelPostFile && <small>선택 파일: {channelPostFile.name} · {(channelPostFile.size / 1024 / 1024).toFixed(1)}MB</small>}<button className="hv-button hv-primary" disabled={busy || (!channelPostText.trim() && !channelPostFile)}>게시하기</button></form>}{channelPosts.map((post) => <article className="hv-post-card" key={post.id}>{editingPostId === post.id ? <><textarea value={editingPostText} onChange={(e)=>setEditingPostText(e.target.value)} maxLength={3000}/><div className="hv-social-actions"><button className="hv-button hv-primary" onClick={()=>saveChannelPostEdit(post)}>저장</button><button className="hv-button" onClick={()=>setEditingPostId(null)}>취소</button></div></> : <p>{post.text}</p>}{post.ownerUid === user?.uid && editingPostId !== post.id && <div className="hv-social-actions"><button className="hv-button" onClick={()=>{setEditingPostId(post.id);setEditingPostText(post.text);}}>게시글 수정</button><button className="hv-button hv-danger" onClick={()=>deleteChannelPost(post)}>게시글 삭제</button></div>}<div className="hv-social-actions"><button className="hv-button" onClick={()=>navigator.clipboard.writeText(window.location.href+"?channel="+selectedChannel.id).then(()=>setNotice("커뮤니티 링크를 복사했습니다."))}>공유</button><button className={"hv-button "+(myReactions["community_"+post.id]==="like"?"active":"")} onClick={()=>toggleCommunityReaction(post.id,"like")}>♥ 좋아요</button><button className={"hv-button "+(myReactions["community_"+post.id]==="dislike"?"active":"")} onClick={()=>toggleCommunityReaction(post.id,"dislike")}>싫어요</button><button className="hv-button hv-danger" onClick={()=>reportContent("community",post.id)}>신고</button></div>{post.fileName && (post.fileUrl ? <a href={post.fileUrl} target="_blank" rel="noreferrer">{post.fileName} 열기</a> : <small>비공개 첨부 파일 · 채널 소유자 전용</small>)}<small>{post.createdAt?.seconds ? new Date(post.createdAt.seconds * 1000).toLocaleString("ko-KR") : "방금 게시됨"} · 조회수 {Number(post.viewsCount ?? 0).toLocaleString("ko-KR")}회</small></article>)}{channelPosts.length === 0 && <p className="hv-muted">아직 커뮤니티 게시물이 없습니다.</p>}</div>}
        {channelSection === "about" && <div className="hv-channel-content hv-channel-about"><h2>채널 설명</h2><p>{selectedChannel.description || "등록된 채널 소개가 없습니다."}</p><div className="hv-stat-grid"><article><b>구독자</b><strong>{channelSubscriberCount.toLocaleString("ko-KR")}명</strong></article><article><b>전체 조회수</b><strong>{channelTotalViews.toLocaleString("ko-KR")}회</strong></article><article><b>채널 개설일</b><strong>{selectedChannel.createdAt?.seconds ? new Date(selectedChannel.createdAt.seconds * 1000).toLocaleDateString("ko-KR") : "정보 없음"}</strong></article><article><b>등록 작품</b><strong>{works.filter((w) => w.channelId === selectedChannel.id).length.toLocaleString("ko-KR")}개</strong></article></div></div>}{channelSection === "membership" && <div className="hv-channel-content"><h2>채널 멤버십</h2><p className="hv-muted">채널 운영자가 직접 구성한 멤버십 등급과 혜택 안내입니다. 현재는 가격·혜택 소개만 제공하며 결제, 정기 구독, 가입 및 혜택 자동 지급은 지원하지 않습니다.</p><div className="hv-membership-grid">{(selectedChannel.membershipTiers ?? []).map((tier) => <article className="hv-membership-card" key={tier.id}><span className="hv-eyebrow">MEMBERSHIP</span><h3>{tier.name}</h3><strong>{tier.price === 0 ? "무료" : tier.price.toLocaleString("ko-KR") + "원"} <small>{tier.price === 0 ? "" : "/ 월"}</small></strong><p>{tier.description}</p><button className="hv-button" disabled>가입 기능 준비 중</button></article>)}</div>{!selectedChannel.membershipTiers?.length && <p className="hv-muted">아직 설정된 멤버십이 없습니다.</p>}</div>}
        {channelSection === "settings" && user?.uid === selectedChannel.ownerUid && <div className="hv-channel-content"><h2>채널 설정</h2><div className="hv-form"><label>채널 공개 범위<select value={selectedChannel.visibility} onChange={(e) => updateChannelVisibility(selectedChannel, e.target.value as Channel["visibility"])} disabled={busy}><option value="public">공개 — 검색과 채널 목록에 표시</option><option value="unlisted">일부 공개 — 링크를 통해 접근</option><option value="private">비공개 — 소유자만 접근</option></select></label><small>공개 범위를 변경하면 채널과 커뮤니티의 노출 범위가 바뀝니다.</small></div><form className="hv-form" onSubmit={saveMembershipTiers}><h3>멤버십 구성</h3><p className="hv-muted">내 채널을 응원할 시청자를 위한 등급을 직접 만드세요. 등급 이름, 월 이용료, 제공 혜택을 입력할 수 있습니다.</p>{membershipTiers.map((tier,index) => <div className="hv-tier-editor" key={tier.id}><label>멤버십 이름<input value={tier.name} maxLength={30} onChange={(e) => setMembershipTiers((items) => items.map((item,i) => i === index ? { ...item, name: e.target.value } : item))}/></label><label>월 가격 (원) · 100원 단위<input type="number" min={0} max={1000000} step={100} value={tier.price} onChange={(e) => setMembershipTiers((items) => items.map((item,i) => i === index ? { ...item, price: Number(e.target.value) } : item))}/></label><label>혜택 소개<textarea value={tier.description} maxLength={300} onChange={(e) => setMembershipTiers((items) => items.map((item,i) => i === index ? { ...item, description: e.target.value } : item))}/></label>{membershipTiers.length > 1 && <button type="button" className="hv-button" onClick={() => setMembershipTiers((items) => items.filter((_,i) => i !== index))}>등급 삭제</button>}</div>)}{membershipTiers.length < 3 && <button type="button" className="hv-button" onClick={() => setMembershipTiers((items) => [...items,{ id: `tier-${Date.now()}`, name: "새 멤버십", price: 9900, description: "멤버십 혜택을 입력해 주세요." }])}>멤버십 등급 추가</button>}<small>가격과 혜택은 안내용 설정입니다. 실제 결제는 아직 연결되지 않았습니다.</small><button className="hv-button hv-primary" disabled={busy}>멤버십 설정 저장</button></form></div>}
      </section> : <>
        {tab === "announcements" && <section className="hv-section hv-announcements-page">
          <div className="hv-heading"><span className="hv-eyebrow">HOONVERSE NOTICE BOARD</span><h1>공지사항</h1><p>운영 안내와 훈버스 회원들의 소식을 함께 나누는 게시판입니다.</p></div>
          {user ? <form className="hv-form hv-announcement-form" onSubmit={publishAnnouncement}>
            <h2>새 게시글 작성</h2>
            <label>제목<input value={announcementTitle} onChange={(event) => setAnnouncementTitle(event.target.value)} maxLength={100} required placeholder="게시글 제목"/></label>
            <label>내용<textarea value={announcementBody} onChange={(event) => setAnnouncementBody(event.target.value)} maxLength={5000} rows={6} required placeholder="공지 또는 소식을 작성해 주세요."/></label>
            <small>운영자와 일반 회원 모두 게시할 수 있습니다. 개인정보, 비밀번호, 인증번호 및 타인의 권리를 침해하는 내용을 게시하지 마세요.</small>
            <button className="hv-button hv-primary" disabled={busy || !announcementTitle.trim() || !announcementBody.trim()}>{busy ? "등록 중…" : "게시글 등록"}</button>
          </form> : <div className="hv-empty"><p>공지사항을 작성하려면 로그인해 주세요.</p><button className="hv-button hv-primary" onClick={() => { setMode("login"); setShowAuth(true); }}>로그인</button></div>}
          <div className="hv-announcement-list">{announcementPosts.map((post) => <article className="hv-post-card" key={post.id}><div className="hv-announcement-meta"><span>{post.authorName}{post.authorUid === user?.uid ? " · 내 게시글" : ""}</span><time>{post.createdAt?.seconds ? new Date(post.createdAt.seconds * 1000).toLocaleString("ko-KR") : "방금 게시됨"}</time></div><h2>{post.title}</h2><p className="hv-announcement-body">{post.body}</p>{(post.authorUid === user?.uid || isStaff) && <button className="hv-button hv-danger" onClick={async () => { if (!db || !window.confirm("이 게시글을 삭제할까요?")) return; try { await deleteDoc(doc(db, "announcementPosts", post.id)); setAnnouncementPosts((items) => items.filter((item) => item.id !== post.id)); } catch { setNotice("게시글 삭제에 실패했습니다."); } }}>게시글 삭제</button>}</article>)}
          {announcementPosts.length === 0 && <div className="hv-empty">아직 등록된 공지사항이 없습니다. 첫 게시글을 작성해 보세요.</div>}</div>
        </section>}
        {tab === "home" && !genreTitle && <section className="hv-home-welcome"><div><span className="hv-eyebrow">HOONVERSE · CREATOR MEDIA</span><h1>오늘, 새로운 창작을 발견하세요.</h1><p>애니메이션부터 디지털 도서와 오리지널 음악까지.</p></div><a href="/intro/">훈버스 소개 <span>↗</span></a></section>}
        {tab === "home" && genreTitle && <section className="hv-genre-page-intro"><span className="hv-eyebrow">HOONVERSE GENRE</span><h1>{genreTitle}</h1><p>{genreDescription}</p><Link href="/">전체 창작 라이브러리 보기 ↗</Link></section>}
        {tab === "home" && !genreTitle && <nav className="hv-home-discovery" aria-label="작품 장르 바로가기"><span>EXPLORE</span><div><a href="/anime/">✧ 애니메이션</a><a href="/movies/">▣ 영화</a><a href="/books/">▤ 디지털 도서</a><a href="/music/">♫ 음악</a></div></nav>}
          {!kidsMode && <><YouTubePlaylistShelf /><HoonverseAdPlacements /></>}
        {tab === "channels" && <section className="hv-section"><div className="hv-heading"><div><span className="hv-eyebrow">CREATOR CHANNELS</span><h1>크리에이터 채널</h1><p>좋아하는 창작자의 세계를 만나보세요.</p></div></div>
          {user ? <form className="hv-form hv-channel-form" onSubmit={createChannel}><h2>＋ 내 채널 개설</h2><input value={channelName} onChange={(e) => setChannelName(e.target.value)} required maxLength={40} placeholder="채널 이름"/><textarea value={channelDescription} onChange={(e) => setChannelDescription(e.target.value)} required maxLength={300} placeholder="채널 소개"/><label>채널 공개 범위<select value={channelVisibility} onChange={(e) => setChannelVisibility(e.target.value as typeof channelVisibility)}><option value="public">공개 — 채널 목록과 검색에 표시</option><option value="unlisted">일부 공개 — 전체 목록에서 숨김</option><option value="private">비공개 — 나만 보기</option></select></label><small>일부 공개 채널은 전체 채널 목록에서 숨겨집니다.</small><button className="hv-button hv-primary" type="submit" disabled={busy || !channelName.trim() || !channelDescription.trim()}>{busy ? "개설 중..." : "채널 개설"}</button></form> : <button className="hv-button hv-primary" onClick={() => { setMode("login"); setShowAuth(true); }}>로그인 후 채널 개설하기</button>}
          <div className="hv-channel-grid">{channels.filter((channel) => channel.visibility === "public" || channel.ownerUid === user?.uid).map((channel) => <article className="hv-channel" key={channel.id}><div className="hv-channel-banner" style={channel.bannerURL ? { backgroundImage: `linear-gradient(0deg,rgba(8,5,20,.72),rgba(8,5,20,.08)),url("${channel.bannerURL}")` } : undefined}>{channel.avatarURL ? <img className="hv-avatar hv-avatar-large" src={channel.avatarURL} alt="채널 프로필"/> : <span className="hv-avatar hv-avatar-large hv-avatar-fallback">✦</span>}</div><div className="hv-channel-owner"><small>{channel.ownerName} · {channel.visibility === "private" ? "비공개" : channel.visibility === "unlisted" ? "일부 공개" : "공개"}</small></div><h3>{channel.name}</h3><p>{channel.description}</p>{user && channel.ownerUid === user.uid && <div className="hv-channel-image-tools"><label>프로필 사진<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => updateChannelArtwork(channel,"avatar",e.target.files?.[0] ?? null)}/></label><label>배경 사진<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => updateChannelArtwork(channel,"banner",e.target.files?.[0] ?? null)}/></label></div>}{user && channel.ownerUid !== user.uid && <button className={`hv-button ${followingIds.includes(channel.ownerUid) ? "" : "hv-primary"}`} onClick={() => toggleFollow(channel)}>{followingIds.includes(channel.ownerUid) ? "팔로우 중 · 취소" : "＋ 팔로우"}</button>}{channel.ownerUid === user?.uid && <small className="hv-own-label">내 채널</small>}<button className="hv-button hv-channel-open" onClick={() => openChannel(channel.id)}>채널 보기</button></article>)}</div>
        </section>}
        {tab === "upload" && <section className="hv-section"><div className="hv-heading"><span className="hv-eyebrow">CREATOR STUDIO</span><h1>작품 업로드</h1><p>본인 채널에 창작 작품을 게시하세요.</p></div>
          {!user ? <button className="hv-button hv-primary" onClick={() => { setMode("login"); setShowAuth(true); }}>로그인 후 업로드하기</button> : ownChannels.length === 0 ? <div className="hv-form"><p>작품을 올리기 전에 크리에이터 채널을 먼저 개설해 주세요.</p><button className="hv-button hv-primary" onClick={() => setTab("channels")}>채널 개설하기</button></div> :
          <form className="hv-form hv-upload-form" onSubmit={publishWork}>
            {workUploadStep === 1 && <div className="hv-upload-step"><span className="hv-eyebrow">STEP 1 / 3</span><h2>저작권 및 법률 준수 동의</h2><div className="hv-policy-warning"><b>게시 전 필수 확인</b><p>저작권·초상권·상표권 등 타인의 권리를 침해하거나 불법·유해한 콘텐츠를 게시하면 게시 중단, 삭제, 계정 이용 제한 및 관계 기관 통보 등 필요한 조치가 이루어질 수 있습니다. 사안에 따라 관련 법령에 따른 민·형사상 책임이 발생할 수 있습니다.</p><p>방송통신심의위원회 등 관계 기관의 심의·조치 대상이 될 수 있으며, 훈버스는 관련 법령과 적법한 절차에 따라 대응합니다.</p></div><label className="hv-rights-check"><input type="checkbox" checked={rightsConfirmed} onChange={(e) => setRightsConfirmed(e.target.checked)}/> 내가 직접 제작했거나 적법한 이용 허락을 받은 콘텐츠이며, 타인의 저작권·초상권·상표권을 침해하지 않음을 확인합니다.</label><label className="hv-rights-check"><input type="checkbox" checked={legalConfirmed} onChange={(e) => setLegalConfirmed(e.target.checked)}/> 불법·유해 콘텐츠를 게시하지 않고 훈버스 이용약관 및 관련 법령을 준수하는 데 동의합니다.</label><button type="button" className="hv-button hv-primary" disabled={!rightsConfirmed || !legalConfirmed} onClick={() => setWorkUploadStep(2)}>동의하고 다음 단계로</button></div>}
            {workUploadStep === 2 && <><div className="hv-step-indicator"><span>STEP 2 / 3</span><b>작품 정보 및 파일 등록</b></div>
            <label>게시할 채널<select value={channelId} onChange={(e) => setChannelId(e.target.value)} required><option value="">채널 선택</option>{ownChannels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</select></label>
            <label>작품 유형<select value={uploadCategory} onChange={(e) => { const next=e.target.value as typeof uploadCategory; setUploadCategory(next); if(next==="short"){setSourceType("file");setFile(null);setThumbnailCandidates([]);setThumbnailFile(null);setThumbnailPreview("");} }}><option value="anime">창작 애니메이션</option><option value="movie">창작 영화</option><option value="book">PDF 도서</option><option value="music">창작 음악</option><option value="short">숏카 영상</option></select></label>
            <label>작품 제목<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80}/></label>
            <label>{uploadCategory === "short" ? "숏카 설명" : "작품 소개"}<textarea value={description} onChange={(e) => setDescription(e.target.value)} required maxLength={500}/></label>{uploadCategory === "short" && <><label>음원 제목<input value={shortMusicTitle} onChange={(e)=>setShortMusicTitle(e.target.value)} maxLength={100} placeholder="사용한 음원 또는 사운드 이름"/></label><label>음원 파일 (선택)<input type="file" accept="audio/*" onChange={(e)=>setShortMusicFile(e.target.files?.[0] ?? null)}/><small>오디오 파일 · 최대 20MB</small></label></>}<label className="hv-ai-check"><input type="checkbox" checked={hoonverseOriginal} onChange={(e) => setHoonverseOriginal(e.target.checked)}/> 훈버스 오리지널 작품입니다.<small>직접 창작하고 훈버스 오리지널로 공개할 권리가 있는 작품에만 선택해 주세요. 작품에 오리지널 배지가 표시됩니다.</small></label><label className="hv-ai-check"><input type="checkbox" checked={aiUsed} onChange={(e) => setAiUsed(e.target.checked)}/> AI 도구를 활용해 제작한 작품입니다.<small>영상, PDF, 음악 등 제작 과정에 생성형 AI가 사용된 경우 선택해 주세요. 게시물에 AI 표시가 붙습니다.</small></label><label className="hv-ai-check hv-kids-check"><input type="checkbox" checked={isKidsCreator || kidsSafe} disabled={isKidsCreator} onChange={(e) => setKidsSafe(e.target.checked)}/> 아동용 콘텐츠인가요?<small>아동이 안전하게 볼 수 있도록 제작된 콘텐츠인 경우 선택해 주세요. 선택한 작품은 운영자 검수 통과 전까지 키즈 모드에 노출되지 않습니다. 승인된 키즈 크리에이터 계정은 자동으로 아동용 표시가 적용됩니다. 체크만으로 적합성이 보장되지는 않습니다.</small></label><label>작품 공개 범위<select value={workVisibility} onChange={(e) => setWorkVisibility(e.target.value as typeof workVisibility)}><option value="public">공개 — 홈과 검색에 표시</option><option value="unlisted">일부 공개 — 홈·검색 목록에서 숨김</option><option value="private">비공개 — 나만 보기</option></select></label><small>일부 공개 및 비공개 작품은 홈과 검색의 공개 라이브러리에서 숨겨집니다.</small>
            {uploadCategory === "short" ? <p className="hv-muted">숏카는 MP4/WebM 세로형 영상 파일로 등록합니다. 음원 파일도 함께 첨부할 수 있습니다.</p> : <label>등록 방식<select value={sourceType} onChange={(e) => setSourceType(e.target.value as typeof sourceType)}><option value="file">파일 업로드</option><option value="youtube">YouTube 링크</option></select></label>}
            {sourceType === "file" ? <>
              <label>파일 선택<input type="file" accept={uploadCategory === "book" ? "application/pdf" : uploadCategory === "music" ? "audio/*" : "video/mp4,video/webm"} onChange={async (e) => { const picked = e.target.files?.[0] ?? null; setFile(picked); setThumbnailCandidates([]); setThumbnailPreview(""); setThumbnailFile(null); if (picked && picked.type.startsWith("video/")) { try { const frames = await extractVideoFrames(picked); setThumbnailCandidates(frames); const posterFrame = frames[2] || frames[0]; if (posterFrame) { const posterData = "data:image/jpeg;base64," + posterFrame; const posterBlob = await (await fetch(posterData)).blob(); const posterFile = new File([posterBlob], "hoonverse-video-poster.jpg", { type: "image/jpeg" }); setThumbnailFile(posterFile); setThumbnailPreview(posterData); setNotice("영상에서 대표 장면 썸네일을 자동 추출했습니다. 원하면 직접 변경하거나 AI로 다시 선택할 수 있습니다."); } } catch { setNotice("영상 장면을 읽지 못했습니다. MP4 또는 WebM 파일인지 확인해 주세요."); } } }} required/><small>최대 310MB · 초과 파일은 YouTube에 업로드한 뒤 링크로 등록해 주세요. 영상 MP4/WebM · 도서 PDF · 음악 오디오</small></label>
              <label>작품 썸네일 (직접 업로드 또는 AI 선택)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { const picked = e.target.files?.[0] ?? null; setThumbnailFile(picked); setThumbnailPreview(picked ? URL.createObjectURL(picked) : ""); }}/><small>JPG, PNG, WebP · 최대 5MB. 영상 선택 시 AI가 장면 후보를 분석합니다.</small></label>
              {thumbnailPreview && <img className="hv-thumbnail-preview" src={thumbnailPreview} alt="썸네일 미리보기"/>}
              <button type="button" className="hv-button" disabled={uploadCategory === "book" || uploadCategory === "music"} onClick={chooseAiThumbnail}>✦ AI 대표 장면 고르기</button>
            </> : <label>YouTube 주소<input value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." required/></label>}
            <div className="hv-step-actions"><button type="button" className="hv-button" onClick={() => setWorkUploadStep(1)}>이전</button><button type="button" className="hv-button hv-primary" onClick={() => { if (!channelId || !title.trim() || !description.trim() || (sourceType === "file" && !file) || (sourceType === "youtube" && !youtube.trim())) return setNotice("채널, 제목, 소개 및 파일 또는 YouTube 주소를 확인해 주세요."); setWorkUploadStep(3); }}>다음: 최종 확인</button></div></>}
             {workUploadStep === 3 && <div className="hv-upload-step"><span className="hv-eyebrow">STEP 3 / 3</span><h2>게시 전 최종 확인</h2><dl className="hv-upload-summary"><dt>작품 제목</dt><dd>{title || "미입력"}</dd><dt>작품 유형</dt><dd>{categoryName[uploadCategory]}</dd><dt>게시 채널</dt><dd>{ownChannels.find((item) => item.id === channelId)?.name || "미선택"}</dd><dt>등록 방식</dt><dd>{sourceType === "file" ? file?.name || "파일 미선택" : "YouTube 링크"}</dd><dt>공개 범위</dt><dd>{workVisibility === "public" ? "공개" : workVisibility === "unlisted" ? "일부 공개" : "비공개"}</dd><dt>훈버스 오리지널</dt><dd>{hoonverseOriginal ? "오리지널 배지 표시" : "일반 작품"}</dd><dt>AI 활용 표시</dt><dd>{aiUsed ? "표시함" : "표시 안 함"}</dd><dt>아동용 표시</dt><dd>{kidsSafe ? "아동용 검수 요청" : "일반 콘텐츠"}</dd><dt>AI 사전 심사</dt><dd>{aiReviewResult === "approved" ? "통과" : aiReviewResult === "rejected" ? "게시 보류" : "운영자 확인 대기"}</dd></dl><p className="hv-muted">게시를 누르면 작품 정보와 파일이 저장됩니다. 게시 후에도 신고가 접수되거나 권리 침해가 확인되면 운영 정책에 따라 조치될 수 있습니다.</p><div className="hv-step-actions"><button type="button" className="hv-button" onClick={() => setWorkUploadStep(2)}>수정하기</button><button className="hv-button hv-primary" disabled={busy || !rightsConfirmed || !legalConfirmed}>{busy ? "게시 중..." : "동의 확인 후 작품 게시"}</button></div></div>}
          </form>}
        </section>}
        {tab === "notifications" && <section className="hv-section"><div className="hv-heading"><span className="hv-eyebrow">YOUR ACTIVITY</span><h1>알림</h1><p>작품 반응, 댓글, 심사 결과를 확인하세요.</p></div>{notifications.length ? notifications.map((item)=><article className={"hv-post-card " + (!item.read ? "hv-notification-unread" : "")} key={item.id}><div className="hv-social-actions"><b>{item.title}</b>{!item.read && <span className="hv-ai-badge">새 알림</span>}</div><p>{item.message}</p><small>{item.createdAt?.seconds ? new Date(item.createdAt.seconds*1000).toLocaleString("ko-KR") : "최근 알림"}</small><div className="hv-social-actions"><button className="hv-button" onClick={()=>markNotificationRead(item.id)} disabled={item.read}>{item.read ? "읽음" : "읽음 처리"}</button>{item.link && <button className="hv-button" onClick={()=>{markNotificationRead(item.id);window.location.href=item.link!;}}>관련 콘텐츠 보기</button>}</div></article>) : <div className="hv-empty">새로운 알림이 없습니다.</div>}</section>}
        {isStaff && tab === "admin" && <section className="hv-section hv-admin-workspace">
          <div className="hv-admin-hero">
            <div><span className="hv-eyebrow">HOONVERSE CONTROL CENTER</span><h1>운영 센터</h1><p>훈버스의 콘텐츠 심사와 커뮤니티 안전을 관리합니다.</p></div>
            <div className="hv-admin-identity"><span className="hv-admin-avatar">{isOwner ? "★" : "◆"}</span><div><b>{isOwner ? "서비스 소유자" : "운영 관리자"}</b><small>{user?.displayName || user?.email || "운영 계정"}</small><em>{isOwner ? "OWNER ACCESS" : "STAFF ACCESS"}</em></div></div>
          </div>
          {isStaff ? <>
            <div className="hv-admin-stats">
              <article><span>작품 심사 대기</span><strong>{reviewWorks.length}</strong><small>WORK REVIEW</small></article>
              <article><span>숏카 심사 대기</span><strong>{reviewShorts.length}</strong><small>SHORTS REVIEW</small></article>
              <article><span>미처리 신고</span><strong>{reviewReports.length}</strong><small>REPORT QUEUE</small></article><article><span>오류 제보</span><strong>{reviewBugReports.length}</strong><small>BUG REPORTS</small></article><article><span>키즈 계정 검증</span><strong>{kidsAccountRequests.length}</strong><small>KIDS REVIEW</small></article>
            </div>
            <nav className="hv-admin-shortcuts" aria-label="운영 센터 바로가기">
              <a href="#admin-work-review">작품 심사 <span>→</span></a><a href="#admin-shorts-review">숏카 심사 <span>→</span></a><a href="#admin-reports">신고 검토 <span>→</span></a><a href="#admin-bug-reports">오류 제보 <span>→</span></a>{isOwner && <a href="#admin-owner-tools">소유자 도구 <span>→</span></a>}
            </nav>
            <div className="hv-admin-grid">
              <section className="hv-admin-panel" id="admin-work-review"><header><div><span>CONTENT MODERATION</span><h2>작품 심사 대기열</h2></div><b>{reviewWorks.length}</b></header>{reviewWorks.length ? reviewWorks.map((item)=><article className="hv-admin-queue-item" key={item.id}><div className="hv-admin-queue-copy"><b>{item.title}</b><p>{item.description}</p><small>{item.ownerName} · {item.moderationStatus || "확인 필요"} · {item.moderationNote || "운영자 확인 대기"}</small></div><div className="hv-social-actions"><button className="hv-button hv-primary" onClick={()=>reviewWork(item,"approved")}>승인</button><button className="hv-button hv-danger" onClick={()=>reviewWork(item,"rejected")}>반려</button></div></article>) : <p className="hv-admin-empty">현재 심사 대기 중인 작품이 없습니다.</p>}</section>
              <section className="hv-admin-panel" id="admin-shorts-review"><header><div><span>SHORT FORM MODERATION</span><h2>숏카 심사 대기열</h2></div><b>{reviewShorts.length}</b></header>{reviewShorts.length ? reviewShorts.map((item)=><article className="hv-admin-queue-item" key={item.id}><div className="hv-admin-queue-copy"><b>{item.title}</b><p>{item.caption}</p><small>{item.ownerName} · {item.moderationNote || "운영자 확인 필요"}</small></div><div className="hv-social-actions"><button className="hv-button hv-primary" onClick={()=>reviewShort(item,"approved")}>승인</button><button className="hv-button hv-danger" onClick={()=>reviewShort(item,"rejected")}>반려</button></div></article>) : <p className="hv-admin-empty">현재 심사 대기 중인 숏카가 없습니다.</p>}</section>
              <section className="hv-admin-panel hv-admin-panel-wide" id="admin-kids-accounts"><header><div><span>CHILD SAFETY</span><h2>키즈 계정 검증 대기열</h2></div><b>{kidsAccountRequests.length}</b></header>{isOwner?(kidsAccountRequests.length?kidsAccountRequests.map(item=><article className="hv-admin-queue-item" key={item.id}><div className="hv-admin-queue-copy"><b>{item.displayName||"닉네임 미등록"}</b><p>{item.email||"이메일 정보 없음"}</p><small>UID: {item.id}</small></div><div className="hv-social-actions"><button className="hv-button hv-primary" onClick={()=>reviewKidsAccount(item.id,"approved")}>검증 승인</button><button className="hv-button hv-danger" onClick={()=>reviewKidsAccount(item.id,"rejected")}>반려</button></div></article>):<p className="hv-admin-empty">검증 대기 중인 키즈 계정이 없습니다.</p>):<p className="hv-admin-empty">키즈 계정 검증 결과 변경은 소유자 계정만 수행할 수 있습니다.</p>}</section><section className="hv-admin-panel hv-admin-panel-wide" id="admin-bug-reports"><header><div><span>PRODUCT QUALITY</span><h2>오류 제보함</h2></div><b>{reviewBugReports.length}</b></header>{reviewBugReports.length?reviewBugReports.map(item=><article className="hv-admin-queue-item" key={item.id}><div className="hv-admin-queue-copy"><b>{item.title} · {item.category}</b><p>{item.description}</p><small>{item.reporterName||"회원"} · {item.reporterUid} · {item.page||"페이지 정보 없음"}</small></div><div className="hv-social-actions"><button className="hv-button hv-primary" onClick={()=>resolveBugReport(item,"resolved")}>처리 완료</button><button className="hv-button" onClick={()=>resolveBugReport(item,"dismissed")}>기각</button></div></article>):<p className="hv-admin-empty">접수된 오류 제보가 없습니다.</p>}</section><section className="hv-admin-panel hv-admin-panel-wide" id="admin-reports"><header><div><span>TRUST & SAFETY</span><h2>신고 검토함</h2></div><b>{reviewReports.length}</b></header>{reviewReports.length ? reviewReports.map((item)=><article className="hv-admin-queue-item" key={item.id}><div className="hv-admin-queue-copy"><b>{item.contentType} · {item.reasonCategory}</b><p>{item.reason}</p><small>신고자 UID: {item.reporterUid} · 콘텐츠 ID: {item.contentId}</small></div><div className="hv-social-actions"><button className="hv-button hv-primary" onClick={()=>resolveReport(item,"resolved")}>처리 완료</button><button className="hv-button" onClick={()=>resolveReport(item,"dismissed")}>기각</button></div></article>) : <p className="hv-admin-empty">미처리 신고가 없습니다.</p>}</section>
              {isOwner && <section className="hv-admin-panel hv-admin-panel-owner" id="admin-owner-tools"><header><div><span>OWNER CONSOLE</span><h2>소유자 전용 관리 도구</h2></div><b>OWNER</b></header><p>운영자의 심사 권한을 관리합니다. 계정 권한은 UID로 지정하며, 본인이 소유자 계정으로 로그인했을 때만 이 도구가 표시됩니다.</p><form onSubmit={setModeratorRole}><label>운영 권한을 부여할 회원 UID<input value={moderatorUid} onChange={(e)=>setModeratorUid(e.target.value)} required placeholder="Firebase Authentication 사용자 UID"/></label><button className="hv-button hv-primary">운영자 권한 부여</button></form><small>권한 해제는 Firebase Console의 해당 사용자 문서에서 role 필드를 제거한 뒤 확인해야 합니다.</small></section>}
            </div>
          </> : <div className="hv-empty">운영자 권한이 확인되지 않았습니다.</div>}
        </section>}
        {tab === "my" && <section className="hv-section hv-my-page"><div className="hv-heading"><span className="hv-eyebrow">MY HOONVERSE</span><h1>마이 페이지</h1><p>프로필과 내가 만든 작품을 한곳에서 관리하세요.</p></div>{user ? <><div className="hv-form hv-profile-summary"><div className="hv-profile-heading">{profilePhotoUrl ? <img className="hv-avatar hv-avatar-large" src={profilePhotoUrl} alt="프로필 사진"/> : <span className="hv-avatar hv-avatar-large hv-avatar-fallback">{(user.displayName || user.email || "H").slice(0,1).toUpperCase()}</span>}<div><h2>{user.displayName || "훈버스 크리에이터"}</h2><p>{user.email}</p>{!user.emailVerified && <div className="hv-security-alert"><b>이메일 인증이 아직 완료되지 않았습니다.</b><p>인증을 마치면 계정 복구와 알림 수신에 도움이 됩니다.</p><button type="button" className="hv-button hv-primary" onClick={()=>sendEmailVerification(user).then(()=>setNotice("인증 메일을 다시 보냈습니다. 이메일의 링크를 확인해 주세요.")).catch(()=>setNotice("인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요."))}>인증 메일 다시 보내기</button></div>}<small>내 채널 {ownChannels.length}개 · 내 작품 {works.filter((work) => work.ownerUid === user.uid).length}개 · 팔로잉 {followingIds.length}명</small></div></div><div className="hv-social-actions"><button className="hv-button" type="button" onClick={() => setTab("channels")}>내 채널 관리 / 채널 개설</button><a className="hv-button" href="/creator-earnings/">₩ 창작자 수익센터</a><button className="hv-button" type="button" onClick={() => setTab("settings")}>⚙ 설정 열기</button>{isStaff && <button className="hv-button hv-primary" type="button" onClick={() => setTab("admin")}>운영 및 관리 대시보드 →</button>}</div></div><div className="hv-form hv-kids-account-panel"><h2>🧸 키즈 크리에이터 계정</h2>{kidsAccountStatus==="approved"?<p>운영자 검증이 완료되었습니다. 업로드 시 아동용 표시가 자동 적용되고 모든 작품은 별도 검수를 거칩니다.</p>:kidsAccountStatus==="pending"?<p>키즈 계정 신청이 접수되어 운영자 검증을 기다리고 있습니다.</p>:kidsAccountStatus==="rejected"?<><p>이전 신청이 승인되지 않았습니다. 콘텐츠 운영 기준을 확인한 뒤 다시 신청할 수 있습니다.</p><button type="button" className="hv-button hv-primary" onClick={requestKidsAccount}>키즈 계정 재신청</button></>:<><p>키즈 크리에이터 계정은 운영자 확인 후 활성화됩니다. 승인된 계정은 아동용 표시 작품만 업로드할 수 있으며, 모든 작품은 게시 전 검수 대상입니다. 만 14세 미만 이용자의 법정대리인 동의를 대신하지 않습니다.</p><button type="button" className="hv-button hv-primary" onClick={requestKidsAccount}>키즈 크리에이터 계정 신청</button></>}</div><form className="hv-form hv-profile-editor" onSubmit={saveProfile}><div className="hv-my-section-heading"><div><span className="hv-eyebrow">PROFILE</span><h2>프로필 편집</h2></div><span>공개 프로필 정보</span></div><div className="hv-profile-heading">{profilePhotoUrl && !profilePhotoFile ? <img className="hv-avatar hv-avatar-large" src={profilePhotoUrl} alt="프로필 사진 미리보기"/> : <span className="hv-avatar hv-avatar-large hv-avatar-fallback">{(profileName || "H").slice(0,1).toUpperCase()}</span>}<div><label>프로필 사진<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => setProfilePhotoFile(e.target.files?.[0] ?? null)}/></label><small>PNG, JPG, WebP 또는 GIF · 최대 5MB</small></div></div><label>닉네임<input value={profileName} onChange={(e) => setProfileName(e.target.value)} required maxLength={30}/></label><label>자기소개<textarea value={profileBio} onChange={(e) => setProfileBio(e.target.value)} maxLength={300} placeholder="나와 내 창작 활동을 소개해 보세요."/></label><button className="hv-button hv-primary" disabled={busy}>프로필 저장</button></form><div className="hv-form hv-my-works"><div className="hv-my-section-heading"><div><span className="hv-eyebrow">MY CREATIONS</span><h2>작품 관리 · 수정</h2></div><span>{works.filter((work) => work.ownerUid === user.uid).length}개 작품</span></div>{works.filter((work) => work.ownerUid === user.uid).length === 0 ? <p className="hv-muted">등록한 작품이 없습니다.</p> : works.filter((work) => work.ownerUid === user.uid).map((work) => <article className="hv-post-card hv-my-work-item" key={work.id}><div><b>{work.title}</b><p>{work.description}</p><small>{categoryName[work.category]} · {work.visibility === "private" ? "비공개" : work.visibility === "unlisted" ? "일부 공개" : "공개"}</small></div><div className="hv-social-actions"><button className="hv-button" type="button" onClick={() => { setSelected(work); setEditingWork(work); setEditingWorkTitle(work.title); setEditingWorkDescription(work.description); setEditingWorkVisibility(work.visibility ?? "public"); setEditingReplacementFile(null); }}>작품 수정</button><button className="hv-button hv-danger" type="button" disabled={busy} onClick={() => deleteWork(work)}>삭제</button><button className="hv-button" type="button" onClick={() => { setSelected(work); setTab("home"); }}>상세 보기</button></div></article>)}</div></> : <button className="hv-button hv-primary" onClick={() => { setMode("login"); setShowAuth(true); }}>로그인 / 회원가입</button>}</section>}
        {tab === "settings" && <section className="hv-section hv-settings-page"><div className="hv-heading"><span className="hv-eyebrow">ACCOUNT SETTINGS</span><h1>⚙ 설정</h1><p>계정 보안과 앱 환경을 관리합니다.</p></div>{user ? <><div className="hv-form"><div className="hv-my-section-heading"><div><span className="hv-eyebrow">PREFERENCES</span><h2>화면 설정</h2></div></div><div className="hv-setting-row"><div><b>화면 테마</b><p>훈버스 화면의 밝기 테마를 선택합니다.</p></div><button className="hv-button" type="button" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? "☀ 라이트 모드" : "☾ 다크 모드"} · 변경</button></div></div><div className="hv-form"><div className="hv-my-section-heading"><div><span className="hv-eyebrow">SECURITY</span><h2>비밀번호 변경</h2></div></div><div className="hv-security-alert"><b>브라우저의 “비밀번호가 외부로 유출되었습니다” 경고를 확인했다면</b><p>해당 비밀번호를 즉시 변경하고, 다른 사이트에서 같은 비밀번호를 사용했다면 각각 고유한 비밀번호로 바꾸세요. 이 경고는 브라우저의 유출 비밀번호 검사에서 표시될 수 있으며 훈버스가 비밀번호 원문을 확인했다는 뜻은 아닙니다. 훈버스는 비밀번호 원문을 자체 데이터베이스에 저장하지 않고 Firebase Authentication으로 인증합니다.</p></div><form onSubmit={changeAccountPassword}><label>현재 비밀번호<input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" required/></label><label>새 비밀번호<input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required/></label><label>새 비밀번호 확인<input type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required/></label><small>현재 비밀번호로 본인 재인증을 거친 뒤 Firebase Authentication에서 변경합니다. 새 비밀번호는 12자 이상으로 설정하세요.</small><button className="hv-button hv-primary" disabled={busy || !currentPassword || !newPassword || !confirmNewPassword}>비밀번호 변경</button></form></div><div className="hv-form"><div className="hv-my-section-heading"><div><span className="hv-eyebrow">ACCOUNT</span><h2>계정 관리</h2></div></div><div className="hv-setting-row"><div><b>로그아웃</b><p>현재 기기에서 훈버스 계정 연결을 종료합니다.</p></div><button className="hv-button" type="button" onClick={() => auth && signOut(auth)}>로그아웃</button></div><div className="hv-setting-danger"><b>회원 탈퇴</b><p>탈퇴 시 계정과 연결된 데이터가 삭제되며 복구할 수 없습니다. 진행 전 반드시 내용을 확인하세요.</p><label>탈퇴 전 본인 확인 · 현재 비밀번호<input type="password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} placeholder="현재 비밀번호"/></label><button className="hv-button hv-danger" type="button" disabled={busy || !deletePassword} onClick={withdrawAccount}>회원 탈퇴 진행</button></div></div><div className="hv-form"><div className="hv-my-section-heading"><div><span className="hv-eyebrow">EXTRA SECURITY</span><h2>2단계 인증</h2></div><span className="hv-status-pending">준비 중</span></div><p>인증 앱 기반 TOTP 2단계 인증은 로그인 단계의 추가 검증과 Firebase 인증 제공자 설정이 완료된 뒤 제공됩니다.</p><small>현재 계정에는 2단계 인증이 활성화되어 있지 않습니다.</small></div></> : <button className="hv-button hv-primary" onClick={() => { setMode("login"); setShowAuth(true); }}>로그인 / 회원가입</button>}</section>}
{(tab === "home" || tab === "music") && <section className="hv-section" id="hv-library"><div className="hv-heading hv-library-heading"><div><span className="hv-eyebrow">{tab === "music" ? "MUSIC ON" : "THE LIBRARY"}</span><h2>{tab === "music" ? "오리지널 음악" : "지금 만나는 창작 콘텐츠"}</h2><p>{tab === "music" ? "크리에이터가 만든 사운드를 감상해 보세요." : "작품 · 동영상 · 디지털 도서 · 음악을 한곳에서 탐색하세요."}</p></div><span className="hv-library-count">{filteredWorks.length} WORKS</span></div>
          <div className="hv-filters">{(tab === "music" ? [categories[4]] : categories).map((item) => <button key={item.id} className={category === item.id ? "active" : ""} onClick={() => setCategory(item.id)}>{item.label}</button>)}<label className="hv-sort-control">정렬<select aria-label="작품 정렬" value={sortMode} onChange={(e) => setSortMode(e.target.value as typeof sortMode)}><option value="latest">최신순</option><option value="popular">인기순</option><option value="oldest">오래된 순</option></select></label></div>
          <div className="hv-work-grid hv-work-grid-premium">{filteredWorks.map((work) => <button className={`hv-work-card hv-work-card-premium hv-work-${work.category}`} key={work.id} onClick={() => setSelected(work)} aria-label={work.title + " 작품 보기"}><span className="hv-work-media">{work.thumbnailURL ? <img className="hv-work-card-image" src={work.thumbnailURL} alt={work.title + " 썸네일"}/> : <span className={`hv-art ${work.category}`}>{work.category === "music" ? "♫" : work.category === "book" ? "▤" : work.category === "movie" ? "▣" : "✧"}</span>}<span className="hv-work-type">{categoryName[work.category]}</span>{work.category === "music" && <span className="hv-work-media-mark">♫</span>}{work.category === "book" && <span className="hv-work-media-mark">▤</span>}</span><span className="hv-work-card-copy">{work.aiUsed && <span className="hv-ai-badge">AI 활용</span>}<b>{work.title}</b><small>{work.channelName} · {work.ownerName}</small><span className="hv-work-card-description">{work.description}</span><span className="hv-work-card-stats">조회수 {Number(work.viewsCount ?? 0).toLocaleString("ko-KR")}회 <i>작품 보기 ↗</i></span></span></button>)}</div>
          {filteredWorks.length === 0 && <div className="hv-empty">{authReady ? "아직 공개된 작품이 없습니다. 첫 번째 작품을 올려보세요!" : "훈버스를 불러오는 중..."}</div>}
        </section>}
        {tab === "home" && !genreTitle && !kidsMode && <div className="hv-home-recruitment-bottom"><CreatorRecruitmentBanner /></div>}
        {tab === "qna" && <section className="hv-section"><div className="hv-heading"><span className="hv-eyebrow">HELP CENTER</span><h1>자주 묻는 질문</h1><p>훈버스 이용에 필요한 기본 안내입니다.</p></div><div className="hv-faq-list"><details><summary>훈버스는 저작권을 준수하나요?</summary><p>네. 훈버스는 저작권법 등 관련 법령과 권리자의 정당한 권리를 존중합니다. 업로더는 본인이 권리를 보유하거나 적법한 이용 허락을 받은 콘텐츠만 등록해야 합니다. 신고가 접수되면 운영팀이 확인하고 필요한 조치를 검토합니다.</p></details><details><summary>AI 심사는 저작권 침해를 확정할 수 있나요?</summary><p>아니요. AI는 유해성·정책 위반 가능성을 보조적으로 점검할 수 있지만, 저작권 소유권이나 침해 여부를 최종 확정하는 법률 판단을 대신하지 않습니다. 권리자 신고와 운영자 검토가 함께 필요합니다.</p></details><details><summary>어떤 작품을 업로드할 수 있나요?</summary><p>창작 애니메이션, 영화, PDF 도서, 오리지널 음악과 숏카 영상을 등록할 수 있습니다. 숏카도 일반 작품 업로드 화면에서 선택합니다. 업로드 권한을 가진 콘텐츠만 게시해 주세요.</p></details><details><summary>수정본을 올릴 때 작품을 처음부터 다시 등록해야 하나요?</summary><p>아니요. 마이 페이지의 작품 관리에서 기존 작품을 선택하고 작품 정보 수정으로 들어간 뒤 수정 파일 교체를 이용하면 됩니다. 기존 작품의 고유 ID와 공유 링크, 댓글, 조회수는 유지하면서 파일만 새 버전으로 바꿉니다. 새 파일은 운영자 재검토가 끝날 때까지 공개가 잠시 보류됩니다. 원본 파일은 교체가 성공한 뒤 정리됩니다.</p></details><details><summary>작품 파일 용량 제한은 얼마인가요?</summary><p>작품 파일은 최대 310MB입니다. 이를 초과하면 YouTube에 업로드한 뒤 작품 등록 화면에서 YouTube 링크 방식을 선택해 주세요.</p></details><details><summary>썸네일이 없어도 되나요?</summary><p>네. 썸네일은 선택 사항이며 준비하지 못했다면 기본 대표 이미지가 표시됩니다. AI 장면 분석 기능은 별도 연결이 필요합니다.</p></details><details><summary>AI 활용 표시는 무엇인가요?</summary><p>작품 제작 과정에서 생성형 AI를 사용했다면 업로드 시 체크해 주세요. 이 표시는 창작자가 입력한 정보입니다.</p></details><details><summary>숏카는 무엇인가요?</summary><p>숏카는 채널 작품 화면에도 함께 표시됩니다. 업로드는 일반 작품 업로드에서 ‘숏카 영상’을 선택하며, 숏카 피드에서 하트·싫어요·댓글·신고·리믹스·음원 재생과 관련 숏카 탐색을 이용할 수 있습니다.</p></details><details><summary>키즈 크리에이터 계정은 무엇인가요?</summary><p>마이 페이지에서 신청할 수 있으며 운영자 검증 후 승인됩니다. 승인된 키즈 크리에이터 계정은 아동용 표시 콘텐츠만 업로드할 수 있고, 게시 전 운영자 검수를 거칩니다. 이 기능은 만 14세 미만 이용자의 법정대리인 동의를 대신하지 않습니다.</p></details><details><summary>브라우저에서 비밀번호 유출 경고가 표시되면 어떻게 하나요?</summary><p>해당 비밀번호를 즉시 바꾸고 다른 사이트에서 재사용했다면 각각 고유한 비밀번호로 변경하세요. 훈버스는 비밀번호 원문을 자체 데이터베이스에 저장하지 않으며 Firebase Authentication을 통해 인증합니다. 브라우저 경고를 사이트가 임의로 해제할 수는 없습니다.</p></details><details><summary>신고한 콘텐츠는 어떻게 처리되나요?</summary><p>신고 내용은 운영 검토를 위한 자료로 접수됩니다. 저작권 침해, 유해 콘텐츠, 괴롭힘, 스팸 등 신고 유형을 선택할 수 있습니다. 신고만으로 자동 삭제되지는 않으며 운영 정책과 관련 법령에 따라 확인합니다.</p></details><details><summary>AI 대표 이미지와 AI 심사는 항상 작동하나요?</summary><p>AI 기능은 서버의 AI 제공자 설정과 연결 상태에 따라 제공됩니다. 연결이 확인되지 않으면 AI가 실제 심사하거나 장면을 선택했다고 표시하지 않습니다.</p></details><details><summary>리믹스는 무엇인가요?</summary><p>원작자의 허락 또는 이용 조건을 확인한 뒤 원작을 출처로 표시해 새로운 창작물을 만드는 기능입니다.</p></details></div></section>}
        {tab === "support" && <section className="hv-section"><div className="hv-heading"><span className="hv-eyebrow">HOONVERSE CUSTOMER CARE</span><h1>고객센터</h1><p>서비스 이용, 계정, 저작권 신고 및 기술 문제를 문의할 수 있습니다.</p></div><div className="hv-form hv-support-card"><h2>운영팀 문의</h2><p>문의할 때는 문제 발생 화면, 작품 링크, 발생 시각과 오류 코드를 함께 알려주시면 확인에 도움이 됩니다. 비밀번호나 인증번호 등 보안정보는 보내지 마세요.</p><a className="hv-button hv-primary" href="mailto:hanchaeho0914@gmail.com?subject=HOONVERSE%20%EA%B3%A0%EA%B0%9D%EC%84%BC%ED%84%B0%20%EB%AC%B8%EC%9D%98">운영팀에 이메일 보내기</a><p><b>운영자 / 관리자 / 소유자 계정</b><br/>hanchaeho0914@gmail.com</p><small>운영자 권한은 해당 이메일로 인증된 계정에만 부여되며, 이메일 주소를 화면에 표시하는 것만으로 권한이 생기지는 않습니다.</small></div></section>}
        {tab === "bug-report" && <section className="hv-section hv-bug-report-page"><div className="hv-heading"><span className="hv-eyebrow">HOONVERSE QUALITY LAB</span><h1>훈버스 오류 제보</h1><p>화면이 멈추거나 버튼이 작동하지 않는 등 문제를 알려주세요. 접수 내용은 운영팀만 확인합니다.</p></div>{user ? <form className="hv-form hv-bug-report-form" onSubmit={submitBugReport}><label>오류 종류<select value={bugCategory} onChange={e=>setBugCategory(e.target.value)}><option value="player">동영상 플레이어</option><option value="navigation">페이지 이동 / 화면 표시</option><option value="account">로그인 / 회원가입</option><option value="upload">작품 업로드</option><option value="comments">댓글 / 반응 / 신고</option><option value="other">기타 오류</option></select></label><label>제목<input value={bugTitle} onChange={e=>setBugTitle(e.target.value)} maxLength={100} placeholder="예: 홈으로 돌아오면 화면이 멈춰요" required/></label><label>오류가 발생한 상황<textarea value={bugDescription} onChange={e=>setBugDescription(e.target.value)} maxLength={2000} minLength={10} rows={6} placeholder="어떤 화면에서 무엇을 했을 때 문제가 생겼는지 적어주세요. 오류 문구가 있다면 함께 적어주세요." required/></label><div className="hv-bug-report-note"><b>자동으로 함께 전달되는 정보</b><p>현재 페이지 주소와 브라우저 종류가 함께 전송됩니다. 비밀번호, 인증번호, 개인 메시지 등 민감한 정보는 입력하지 마세요.</p></div><button className="hv-button hv-primary" disabled={busy}>{busy?"접수 중...":"오류 제보 보내기"}</button></form> : <div className="hv-empty"><p>오류 제보는 로그인한 회원이 이용할 수 있습니다.</p><button className="hv-button hv-primary" onClick={()=>{setMode("login");setShowAuth(true);}}>로그인하기</button></div>}</section>}
        {tab === "shorts" && <section className="hv-section hv-shorts-section"><div className="hv-heading"><span className="hv-eyebrow">SHORT FORM SOCIAL</span><h1>숏카</h1><p>크리에이터의 짧은 영상과 사운드를 세로 피드에서 만나보세요. 업로드는 일반 작품 업로드의 ‘숏카 영상’ 유형에서 진행합니다.</p></div><button className="hv-button hv-primary" type="button" onClick={()=>{if(!user){setMode("login");setShowAuth(true);return;}setUploadCategory("short");setSourceType("file");setFile(null);setShortMusicTitle("");setShortMusicFile(null);setWorkUploadStep(1);setRightsConfirmed(false);setLegalConfirmed(false);setTab("upload");}}>＋ 숏카 업로드</button>{shorts.length===0?<div className="hv-empty">아직 숏카가 없습니다. 첫 번째 짧은 영상을 올려보세요!</div>:<div className="hv-shorts-feed">{shorts.filter((item)=>(item.moderationStatus==="approved" || !item.moderationStatus || item.ownerUid===user?.uid || isStaff) && (!kidsMode || (item.kidsSafe===true && item.moderationStatus==="approved"))).map((item)=><article className="hv-short-card" id={`short-${item.id}`} key={item.id}><video src={item.videoURL} controls playsInline preload="metadata"/><div className="hv-short-meta"><b>{item.title}</b><p>{item.caption}</p><small>{item.channelName} · @{item.ownerName}</small>{item.musicTitle&&<small>♫ {item.musicTitle}</small>}{item.musicURL&&<audio className="hv-short-audio" src={item.musicURL} controls/>}{item.remixOfId&&<small className="hv-remix-credit">↗ 원작 숏카 리믹스 · ID {item.remixOfId}</small>}<div className="hv-social-actions"><button className={"hv-button "+(myReactions["short_"+item.id]==="like"?"active":"")} onClick={()=>toggleShortReaction(item.id,"like")}>♥ 하트 {shortReactionCounts[item.id]?.like ?? 0}</button><button className={"hv-button "+(myReactions["short_"+item.id]==="dislike"?"active":"")} onClick={()=>toggleShortReaction(item.id,"dislike")}>싫어요 {shortReactionCounts[item.id]?.dislike ?? 0}</button><button className="hv-button" onClick={()=>navigator.clipboard.writeText(window.location.origin+"?short="+item.id).then(()=>setNotice("숏카 링크를 복사했습니다."))}>공유</button><button className="hv-button" onClick={()=>reportContent("short",item.id)}>신고</button><button className="hv-button" onClick={()=>remixShort(item)}>리믹스</button></div><form onSubmit={(e)=>addShortComment(e,item.id)}><input value={shortCommentText[item.id]||""} onChange={(e)=>setShortCommentText((v)=>({...v,[item.id]:e.target.value}))} maxLength={1000} placeholder="댓글을 입력하세요"/><button className="hv-button" disabled={!(shortCommentText[item.id]||"").trim()}>댓글</button></form>{(shortComments[item.id]||[]).map((comment)=><div className="hv-comment" key={comment.id}><b>{comment.ownerName}</b>{editingCommentId === comment.id ? <><textarea value={editingCommentText} onChange={(e)=>setEditingCommentText(e.target.value)} maxLength={1000}/><button className="hv-button hv-primary" onClick={()=>saveCommentEdit(comment.id,"short",item.id)}>저장</button><button className="hv-button" onClick={()=>setEditingCommentId(null)}>취소</button></> : <p>{comment.text}</p>}{comment.ownerUid === user?.uid && editingCommentId !== comment.id && <><button className="hv-button" onClick={()=>{setEditingCommentId(comment.id);setEditingCommentText(comment.text);}}>수정</button><button className="hv-button hv-danger" onClick={()=>deleteComment(comment.id,"short",item.id)}>삭제</button></>}<button onClick={()=>toggleCommentReaction(comment.id,"like")}>♥</button><button onClick={()=>toggleCommentReaction(comment.id,"dislike")}>싫어요</button><button onClick={()=>reportContent("comment",comment.id)}>신고</button><button onClick={()=>setShortCommentText((v)=>({...v,[item.id]:"@"+comment.ownerName+" "}))}>답글</button></div>)}</div><section className="hv-related-shorts"><h3>관련 동영상 더 찾아보기</h3><div className="hv-related-short-list">{shorts.filter((candidate)=>candidate.id!==item.id&&(!kidsMode||(candidate.kidsSafe===true&&candidate.moderationStatus==="approved"))).sort((a,b)=>Number(b.channelId===item.channelId)-Number(a.channelId===item.channelId)).slice(0,4).map((candidate)=><button type="button" key={candidate.id} onClick={()=>document.getElementById("short-"+candidate.id)?.scrollIntoView({behavior:"smooth",block:"center"})}><b>{candidate.title}</b><small>{candidate.channelName} · {candidate.ownerName}</small></button>)}</div></section></article>)}</div>}</section>}
        
      </>}

      {searchOpen && <div className="hv-search-overlay" role="dialog" aria-modal="true" aria-label="훈버스 통합 검색">
        <div className="hv-search-panel hv-search-panel-premium">
          <div className="hv-search-premium-head">
            <div className="hv-search-brandline"><span className="hv-search-brandmark">✦</span><span><b>HOONVERSE</b><small>UNIVERSAL MEDIA SEARCH</small></span></div>
            <button type="button" className="hv-search-close-premium" onClick={() => setSearchOpen(false)} aria-label="검색 닫기">×</button>
          </div>
          <div className="hv-search-intro"><span className="hv-eyebrow">DISCOVER SOMETHING NEW</span><h2>무엇을 찾고 계신가요?</h2><p>훈버스의 창작 작품과 YouTube 콘텐츠를 한곳에서 탐색하세요.</p></div>
          <div className="hv-search-top hv-search-top-premium"><form onSubmit={(event) => { event.preventDefault(); saveSearchTerm(search); setYoutubeSearchTerm(search.trim()); setYoutubePlayingId(""); }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.6"/><path d="m16 16 5 5"/></svg><input id="hv-global-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="동영상, 작품, 채널 또는 크리에이터 검색" autoComplete="off"/>{search && <button type="button" className="hv-search-clear" onClick={() => { setSearch(""); setYoutubeSearchTerm(""); setYoutubePlayingId(""); }} aria-label="검색어 지우기">×</button>}<button type="submit">검색하기 <span>↗</span></button></form></div>
          <div className="hv-search-filter-block">
            <div className="hv-search-filter-label">검색 출처</div>
            <div className="hv-search-source-tabs" role="tablist" aria-label="검색 출처">
              <button type="button" role="tab" aria-selected={searchSource === "all"} className={searchSource === "all" ? "active" : ""} onClick={() => setSearchSource("all")}>전체 콘텐츠</button>
              <button type="button" role="tab" aria-selected={searchSource === "hoonverse"} className={searchSource === "hoonverse" ? "active" : ""} onClick={() => setSearchSource("hoonverse")}>✦ 훈버스</button>
              {!kidsMode && <button type="button" role="tab" aria-selected={searchSource === "youtube"} className={searchSource === "youtube" ? "active" : ""} onClick={() => setSearchSource("youtube")}><span className="hv-youtube-dot">▶</span> YouTube</button>}
            </div>
            <div className="hv-search-filter-label hv-search-type-label">콘텐츠 유형</div>
            <div className="hv-search-type-chips">
              {([{id:"all",label:"전체"},{id:"video",label:"동영상"},{id:"anime",label:"애니메이션"},{id:"movie",label:"영화"},{id:"book",label:"PDF 도서"},{id:"music",label:"음악"},{id:"short",label:"숏카"},{id:"channel",label:"채널"}] as const).map((item) => <button type="button" key={item.id} className={searchType === item.id ? "active" : ""} onClick={() => setSearchType(item.id)}>{item.label}</button>)}
            </div>
          </div>
          {!search.trim() && <section className="hv-search-history hv-search-history-premium"><div><b>최근 검색</b><button type="button" onClick={() => setSearchHistory([])}>기록 전체 삭제</button></div>{searchHistory.length ? <ul>{searchHistory.map((item) => <li key={item}><button type="button" onClick={() => { setSearch(item); setYoutubeSearchTerm(item); }}>◷ <span>{item}</span></button><button type="button" aria-label={item + " 기록 삭제"} onClick={() => setSearchHistory((items) => items.filter((entry) => entry !== item))}>×</button></li>)}</ul> : <p>검색 기록이 여기에 표시됩니다.</p>}</section>}
          {search.trim() && <section className="hv-search-results hv-search-results-premium">
            {(() => {
              const term = search.trim().toLocaleLowerCase();
              const matchedWorks = works.filter((work) => (work.visibility === "public" || !work.visibility) && (!kidsMode || (work.kidsSafe === true && work.published === true && work.moderationStatus === "approved")) && (searchSource === "all" || searchSource === "hoonverse") && (searchType === "all" || searchType === "video" && (work.category === "anime" || work.category === "movie") || searchType === work.category) && (work.title + " " + work.description + " " + work.ownerName + " " + work.channelName).toLocaleLowerCase().includes(term)).slice(0,40);
              const matchedShorts = searchType === "all" || searchType === "short" || searchType === "video" ? shorts.filter((item) => (item.moderationStatus === "approved" || !item.moderationStatus) && (!kidsMode || (item.kidsSafe === true && item.moderationStatus === "approved")) && (searchSource === "all" || searchSource === "hoonverse") && (item.title + " " + item.caption + " " + item.ownerName + " " + item.channelName).toLocaleLowerCase().includes(term)).slice(0,24) : [];
              const matchedChannels = !kidsMode && (searchType === "all" || searchType === "channel") && (searchSource === "all" || searchSource === "hoonverse") ? channels.filter((channel) => channel.visibility === "public" && (channel.name + " " + channel.description + " " + channel.ownerName).toLocaleLowerCase().includes(term)).slice(0,16) : [];
              const internalCount = searchType === "channel" ? matchedChannels.length : matchedWorks.length + matchedShorts.length + matchedChannels.length;
              const showYoutube = !kidsMode && searchSource !== "hoonverse" && searchType !== "book" && searchType !== "music" && searchType !== "channel";
              const youtubeUrl = "https://www.youtube.com/results?search_query=" + encodeURIComponent(search.trim());
              return <>
                <div className="hv-search-result-summary"><div><span className="hv-eyebrow">SEARCH RESULTS</span><h3>“{search.trim()}”</h3><p>훈버스 콘텐츠 {internalCount.toLocaleString("ko-KR")}개{showYoutube ? " · YouTube 검색도 이용할 수 있습니다" : ""}</p></div><span className="hv-search-result-count">{internalCount.toLocaleString("ko-KR")}<small>HOONVERSE</small></span></div>
                {matchedWorks.length > 0 && <div className="hv-search-result-group"><div className="hv-search-group-title"><b>훈버스 작품</b><span>{matchedWorks.length}개</span></div><div className="hv-search-premium-grid">{matchedWorks.map((work) => <button type="button" className="hv-search-premium-card" key={work.id} onClick={() => { saveSearchTerm(search); setSelected(work); setSearchOpen(false); }}><span className="hv-search-premium-thumb">{work.thumbnailURL ? <img src={work.thumbnailURL} alt=""/> : <i>{work.category === "music" ? "♫" : work.category === "book" ? "▤" : work.category === "movie" ? "▣" : "✦"}</i>}<em>{categoryName[work.category]}</em></span><span className="hv-search-premium-meta"><b>{work.title}</b><small>{work.channelName} · {work.ownerName}</small></span></button>)}</div></div>}
                {matchedShorts.length > 0 && <div className="hv-search-result-group"><div className="hv-search-group-title"><b>숏카</b><span>{matchedShorts.length}개</span></div><div className="hv-search-short-list">{matchedShorts.map((item) => <button type="button" key={item.id} onClick={() => { saveSearchTerm(search); setTab("shorts"); setSearchOpen(false); window.setTimeout(() => document.getElementById("short-" + item.id)?.scrollIntoView({ behavior: "smooth", block: "center" }), 120); }}><span className="hv-search-short-icon">▶</span><span><b>{item.title}</b><small>{item.channelName} · {item.ownerName}</small></span></button>)}</div></div>}
                {matchedChannels.length > 0 && <div className="hv-search-result-group"><div className="hv-search-group-title"><b>크리에이터 채널</b><span>{matchedChannels.length}개</span></div><div className="hv-search-channel-list">{matchedChannels.map((channel) => <button type="button" key={channel.id} onClick={() => { saveSearchTerm(search); setSelectedChannelId(channel.id); setSearchOpen(false); }}><span>{channel.avatarURL ? <img src={channel.avatarURL} alt=""/> : "✦"}</span><b>{channel.name}</b><small>@{channel.ownerName}</small></button>)}</div></div>}
                {showYoutube && <div className="hv-search-youtube-results"><div className="hv-search-youtube-heading"><div className="hv-search-youtube-logo"><span>▶</span> YouTube</div><a href={youtubeUrl} target="_blank" rel="noopener noreferrer">YouTube 공식 검색 ↗</a></div>{youtubeSearchTerm !== search.trim() ? <p className="hv-youtube-hint">검색어를 입력한 뒤 <b>검색하기</b>를 눌러 YouTube 결과를 불러오세요.</p> : youtubeLoading ? <p className="hv-youtube-hint">YouTube 검색 결과를 불러오는 중입니다…</p> : youtubeError ? <p className="hv-youtube-hint">{youtubeError}</p> : <><div className="hv-search-youtube-grid">{youtubeResults.map((item) => <button type="button" className="hv-search-youtube-card" key={item.videoId} onClick={() => setYoutubePlayingId(item.videoId)}><span className="hv-search-youtube-thumb"><img src={item.thumbnail} alt="" loading="lazy"/><i>▶</i></span><span className="hv-search-youtube-card-copy"><b>{item.title}</b><small>{item.channelTitle}</small></span></button>)}</div>{youtubePlayingId && <div className="hv-youtube-embed-wrap"><div className="hv-youtube-embed-head"><b>YouTube 공식 플레이어</b><button type="button" onClick={() => setYoutubePlayingId("")}>닫기 ×</button></div><iframe src={"https://www.youtube-nocookie.com/embed/" + youtubePlayingId} title="YouTube 동영상 플레이어" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div>}</>}</div>}
                {internalCount === 0 && !showYoutube && <div className="hv-search-empty hv-search-empty-premium"><span>⌕</span><b>검색 결과가 없습니다.</b><p>다른 검색어나 콘텐츠 유형을 선택해 보세요.</p></div>}
              </>;
            })()}
          </section>}
        </div>
      </div>}
      {!kidsMode && <nav className="hv-bottom-nav"><button className={tab === "home" ? "active" : ""} onClick={() => { setTab("home"); setSelected(null); setSelectedChannelId(null); window.history.replaceState(window.history.state, "", window.location.pathname); }}>⌂<small>홈</small></button><button className={tab === "channels" ? "active" : ""} onClick={() => { setTab("channels"); setSelected(null); setSelectedChannelId(null); window.history.replaceState(window.history.state, "", window.location.pathname); }}>▣<small>채널</small></button><button className="hv-add" onClick={() => { setTab("upload"); setSelected(null); setSelectedChannelId(null); window.history.replaceState(window.history.state, "", window.location.pathname); }}>＋</button><button className={tab === "shorts" ? "active" : ""} onClick={() => { setTab("shorts"); setSelected(null); setSelectedChannelId(null); window.history.replaceState(window.history.state, "", window.location.pathname); }}>▶<small>숏카</small></button><button className={tab === "my" ? "active" : ""} onClick={() => { setTab("my"); setSelected(null); setSelectedChannelId(null); window.history.replaceState(window.history.state, "", window.location.pathname); }}>◎<small>MY</small></button></nav>}

      {showAuth && <div className="hv-modal-backdrop" onClick={() => setShowAuth(false)}><section className="hv-modal" onClick={(e) => e.stopPropagation()}><button className="hv-close" onClick={() => setShowAuth(false)}>×</button><span className="hv-eyebrow">WELCOME TO HOONVERSE</span><h2>{mode === "signup" ? "회원가입" : "로그인"}</h2>{mode === "signup" ? <><div className="hv-signup-progress"><span className={signupStep>=1?"active":""}>1 연령 확인</span><span className={signupStep>=2?"active":""}>2 약관 동의</span><span className={signupStep>=3?"active":""}>3 닉네임</span><span className={signupStep>=4?"active":""}>4 계정 보안</span></div><form onSubmit={submitAuth}>{signupStep===1 && <div className="hv-signup-step"><h3>먼저 연령을 확인해 주세요</h3><label className="hv-age-field">생년월일<input type="date" value={birthDate} onChange={(e)=>setBirthDate(e.target.value)} max={new Date().toISOString().slice(0,10)} required/><small>만 14세 미만은 보호자 동의 및 본인 확인이 필요합니다. 현재 인증 수단이 연결되지 않아 가입이 제한됩니다. <a href="/youth-safety/" target="_blank" rel="noopener noreferrer">청소년 보호방침 보기</a></small></label><button type="button" className="hv-button hv-primary" onClick={()=>{if(!birthDate)return setNotice("생년월일을 입력해 주세요.");const today=new Date();const dob=new Date(birthDate+"T00:00:00");let age=today.getFullYear()-dob.getFullYear();if(today.getMonth()<dob.getMonth()||(today.getMonth()===dob.getMonth()&&today.getDate()<dob.getDate()))age--;if(!Number.isFinite(dob.getTime())||dob>today)return setNotice("올바른 생년월일을 입력해 주세요.");if(age<14)return setNotice("만 14세 미만은 보호자 동의 및 본인 확인 기능이 실제로 마련된 뒤 가입할 수 있습니다. 청소년 보호방침을 확인해 주세요.");setSignupStep(2);}}>연령 확인 후 다음</button></div>}{signupStep===2 && <div className="hv-signup-step"><h3>약관 및 개인정보 보호 동의</h3><p>서비스 이용약관과 개인정보 처리방침을 확인해 주세요.</p><label className="hv-policy-consent"><input type="checkbox" checked={policyConsent} onChange={(e)=>setPolicyConsent(e.target.checked)} required/><span><a href="/terms/" target="_blank" rel="noopener noreferrer">서비스 이용약관</a> 및 <a href="/privacy/" target="_blank" rel="noopener noreferrer">개인정보 처리방침</a>에 동의합니다.</span></label><div className="hv-step-actions"><button type="button" className="hv-button" onClick={()=>setSignupStep(1)}>이전</button><button type="button" className="hv-button hv-primary" disabled={!policyConsent} onClick={()=>setSignupStep(3)}>동의하고 다음</button></div></div>}{signupStep===3 && <div className="hv-signup-step"><h3>훈버스에서 사용할 닉네임</h3><label>닉네임<input value={authName} onChange={(e)=>setAuthName(e.target.value)} placeholder="닉네임" maxLength={20} required/></label><div className="hv-step-actions"><button type="button" className="hv-button" onClick={()=>setSignupStep(2)}>이전</button><button type="button" className="hv-button hv-primary" disabled={!authName.trim()} onClick={()=>setSignupStep(4)}>다음</button></div></div>}{signupStep===4 && <div className="hv-signup-step"><h3>이메일 및 계정 보안 설정</h3><label>이메일<input type="email" value={authEmail} onChange={(e)=>setAuthEmail(e.target.value)} placeholder="이메일" autoComplete="email" required/></label><label>비밀번호<input type="password" value={authPassword} onChange={(e)=>setAuthPassword(e.target.value)} placeholder="12자 이상" minLength={12} maxLength={128} autoComplete="new-password" required/></label><label>비밀번호 확인<input type="password" value={confirmSignupPassword} onChange={(e)=>setConfirmSignupPassword(e.target.value)} placeholder="비밀번호 다시 입력" minLength={12} maxLength={128} autoComplete="new-password" required/></label><p className="hv-muted">가입 후 이메일로 인증 링크를 보냅니다. Firebase 기본 이메일 인증은 숫자 보안코드 입력이 아닌 이메일 링크 확인 방식입니다. 별도 숫자 코드를 발급하려면 안전한 서버와 메일 발송 서비스가 추가로 필요합니다.</p><div className="hv-step-actions"><button type="button" className="hv-button" onClick={()=>setSignupStep(3)}>이전</button><button className="hv-button hv-primary" disabled={busy||authPassword.length<12||authPassword!==confirmSignupPassword}>{busy?"가입 처리 중...":"가입 및 인증 메일 발송"}</button></div></div>}</form></> : <form onSubmit={submitAuth}><label>이메일<input type="email" value={authEmail} onChange={(e)=>setAuthEmail(e.target.value)} placeholder="이메일" autoComplete="email" required/></label><label>비밀번호<input type="password" value={authPassword} onChange={(e)=>setAuthPassword(e.target.value)} placeholder="비밀번호" autoComplete="current-password" required/></label><button className="hv-button hv-primary" disabled={busy}>{busy?"로그인 중...":"로그인"}</button></form>}{mode === "login" && <a className="hv-text-link hv-forgot-link" href="/reset-password">이메일이 기억나지 않나요? 비밀번호를 잊어버렸나요?</a>}<p>{mode === "signup" ? "이미 계정이 있나요?" : "처음 방문하셨나요?"} <button type="button" onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setPolicyConsent(false); setBirthDate(""); setSignupStep(1); setConfirmSignupPassword(""); }}>{mode === "signup" ? "로그인" : "회원가입"}</button></p></section></div>}
      <section className="hv-section hv-announcement-bottom"><div className="hv-heading"><span className="hv-eyebrow">HOONVERSE NEWS</span><h2>공지사항</h2><p>서비스 소식과 회원 게시글을 확인하세요.</p></div><button className="hv-button hv-primary" onClick={() => setTab("announcements")}>공지사항 페이지 열기 ↗</button></section>
      <footer className="hv-footer"><span>훈버스 HOONVERSE · HOON 카툰 스튜디오</span><a className="hv-github-link" href="https://github.com/ttoriy09/HoonBus" target="_blank" rel="noopener noreferrer" aria-label="훈버스 GitHub 저장소"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .8a11.2 11.2 0 0 0-3.54 21.82c.56.1.76-.24.76-.54v-2.1c-3.1.68-3.76-1.32-3.76-1.32-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.73 1.16 1.73 1.16 1 .72 2.08.52 2.59.4.1-.73.39-1.23.71-1.51-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.22 1.16-3-.12-.28-.5-1.42.11-2.96 0 0 .95-.3 3.08 1.15a10.7 10.7 0 0 1 5.6 0c2.14-1.45 3.08-1.15 3.08-1.15.61 1.54.23 2.68.11 2.96.72.78 1.16 1.78 1.16 3 0 4.29-2.61 5.23-5.1 5.51.4.35.76 1.02.76 2.06v3.06c0 .3.2.65.77.54A11.2 11.2 0 0 0 12 .8Z"/></svg><span>GitHub 저장소</span></a><nav className="hv-footer-links"><button className="hv-text-link" onClick={() => setTab("announcements")}>공지사항</button><button className="hv-text-link" onClick={() => setTab("qna")}>Q&A</button><button className="hv-text-link" onClick={() => setTab("support")}>고객센터</button><button className="hv-text-link" onClick={() => setTab("bug-report")}>오류 제보</button><a href="/intro/">훈버스 소개</a><a href="https://blossomwiki.miraheze.org/wiki/%EB%8C%80%EB%AC%B8" target="_blank" rel="noopener noreferrer">벚꽃위키 ↗</a><a href="/chatbot/">캐봇 AI 대화</a><a href="/creator-earnings/">창작자 수익센터</a><a href="/updates/">훈버스 업데이트 로그</a><a href="/cherry-wiki/">벚꽃위키 소개</a></nav><nav className="hv-footer-links"><a href="/terms/">📄 서비스 이용약관</a><a href="/privacy/">🔐 개인정보 처리방침</a><a href="/youth-safety/">🛡️ 청소년 보호방침</a></nav><div className="hv-footer-contact"><span>👤 담당자 한채호</span><span>✉️ <a href="mailto:hanchaeho0914@gmail.com">hanchaeho0914@gmail.com</a></span><span>📍 사업장 소재지 서울특별시</span></div><small>© HOONVERSE. All rights reserved.</small></footer>
    </main>
  );
}
