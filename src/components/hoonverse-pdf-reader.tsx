"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { getDownloadURL, ref } from "firebase/storage";
import { storage } from "@/lib/firebase";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Props = { src: string; storagePath?: string; title: string };

function LazyPdfPage({ pageNumber, width, scale }: { pageNumber: number; width: number; scale: number }) {
  const pageRef = useRef<HTMLElement>(null);
  const [nearViewport, setNearViewport] = useState(pageNumber <= 2);

  useEffect(() => {
    const element = pageRef.current;
    if (!element || nearViewport) return;
    if (typeof IntersectionObserver === "undefined") { setNearViewport(true); return; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setNearViewport(true);
        observer.disconnect();
      }
    }, { rootMargin: "1200px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [nearViewport]);

  const pageWidth = Math.min(width, 760) * scale;
  return (
    <article ref={pageRef} className="hv-pdf-page">
      {nearViewport
        ? <Page pageNumber={pageNumber} width={pageWidth} renderAnnotationLayer={false} renderTextLayer={false} loading={<div className="hv-pdf-loading">페이지 {pageNumber} 불러오는 중…</div>} />
        : <div className="hv-pdf-lazy-placeholder" style={{ width: pageWidth, maxWidth: "100%", aspectRatio: "0.707" }} aria-label={`페이지 ${pageNumber} 준비 중`} /> }
      <div className="hv-pdf-page-mark">HOONVERSE · 저작권 보호 콘텐츠 · 무단 복제 및 촬영 금지</div>
    </article>
  );
}

export default function HoonversePdfReader({ src, storagePath, title }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(760);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1);
  const [resolvedSrc, setResolvedSrc] = useState(src);
  const [loadError, setLoadError] = useState("");
  const [fallback, setFallback] = useState(false);
  const [refreshTried, setRefreshTried] = useState(false);
  const [resolving, setResolving] = useState(false);

  useEffect(() => { setResolvedSrc(src); setLoadError(""); setFallback(false); setRefreshTried(false); }, [src, storagePath]);

  useEffect(() => {
    if (resolvedSrc || !storagePath || !storage) return;
    let active = true;
    setResolving(true);
    getDownloadURL(ref(storage, storagePath))
      .then((url) => { if (active) setResolvedSrc(url); })
      .catch((error) => {
        console.error("HOONVERSE PDF URL resolution failed", { code: error?.code, message: error?.message, storagePath });
        if (active) setLoadError("PDF 파일 주소를 가져오지 못했습니다. 로그인 상태와 파일 보관 상태를 확인해 주세요.");
      })
      .finally(() => { if (active) setResolving(false); });
    return () => { active = false; };
  }, [resolvedSrc, storagePath]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const updateWidth = () => setContainerWidth(Math.max(280, Math.min(760, Math.floor(element.clientWidth - 24))));
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const onLoadSuccess = useCallback(({ numPages: count }: { numPages: number }) => {
    setNumPages(count); setLoadError(""); setFallback(false);
  }, []);

  const onLoadError = useCallback(async (error: Error) => {
    console.error("HOONVERSE PDF.js load failed", { message: error?.message, name: error?.name, src: resolvedSrc, storagePath });
    if (!refreshTried && storagePath && storage) {
      setRefreshTried(true);
      try {
        const freshUrl = await getDownloadURL(ref(storage, storagePath));
        setResolvedSrc(freshUrl);
        setLoadError("");
        return;
      } catch (refreshError) {
        const detail = refreshError instanceof Error ? refreshError.message : String(refreshError);
        console.error("HOONVERSE PDF URL refresh failed", detail);
      }
    }
    setLoadError("PDF.js에서 파일을 읽지 못했습니다. 아래 기본 PDF 열기를 시도해 주세요.");
    setFallback(true);
  }, [resolvedSrc, storagePath, refreshTried]);

  return (
    <section className="hv-pdf-reader" aria-label={title + " 웹툰형 PDF 뷰어"}>
      <div className="hv-pdf-copyright" role="note">
        <strong>저작권 보호 콘텐츠</strong>
        <span>불법 다운로드 · 화면 캡처 · 화면 녹화 · 촬영 · 복제 · 재배포 금지</span>
        <small>권리자의 허락 없는 이용은 저작권 침해가 될 수 있으며, 위반 시 관련 법령에 따른 책임이 발생할 수 있습니다.</small>
      </div>
      <div className="hv-pdf-toolbar">
        <div><b>세로형 도서 뷰어</b><small>{numPages ? `총 ${numPages}페이지` : resolving ? "파일 주소 확인 중" : "PDF 불러오는 중"}</small></div>
        <div className="hv-pdf-tools">
          <button type="button" aria-label="축소" disabled={scale <= 0.7} onClick={() => setScale(value => Math.max(0.7, Number((value - 0.1).toFixed(1))))}>−</button>
          <span>{Math.round(scale * 100)}%</span>
          <button type="button" aria-label="확대" disabled={scale >= 1.6} onClick={() => setScale(value => Math.min(1.6, Number((value + 0.1).toFixed(1))))}>＋</button>
          <button type="button" onClick={() => setScale(1)}>맞춤</button>
        </div>
      </div>
      <div className="hv-pdf-scroll" ref={containerRef}>
        {!resolvedSrc ? <div className="hv-pdf-error">{loadError || (resolving ? "PDF 파일 주소를 확인하고 있습니다…" : "PDF 파일 주소 또는 저장 경로가 없습니다.")}</div> :
          fallback ? <div className="hv-pdf-fallback"><div className="hv-pdf-error"><p>{loadError}</p><a className="hv-button hv-primary" href={resolvedSrc} target="_blank" rel="noopener noreferrer">새 창에서 PDF 열기 ↗</a></div><iframe title={title + " PDF 기본 뷰어"} src={resolvedSrc} className="hv-pdf-native-frame" /></div> :
          <Document
            key={resolvedSrc}
            file={resolvedSrc}
            onLoadSuccess={onLoadSuccess}
            onLoadError={onLoadError}
            loading={<div className="hv-pdf-loading">도서 페이지를 준비하고 있습니다…</div>}
            error={<div className="hv-pdf-error">PDF를 표시할 수 없습니다.</div>}
            className="hv-pdf-document"
          >
            {Array.from({ length: numPages }, (_, index) => (
              <LazyPdfPage key={`${resolvedSrc}-${index + 1}`} pageNumber={index + 1} width={containerWidth} scale={scale} />
            ))}
          </Document>
        }
      </div>
      <p className="hv-pdf-footnote">이 뷰어는 웹 감상용입니다. 화면 캡처나 촬영을 기술적으로 완전히 차단할 수는 없으며, 저작권 안내는 무단 이용 금지 고지입니다.</p>
    </section>
  );
}
