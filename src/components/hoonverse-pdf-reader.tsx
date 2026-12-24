"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

type Props = { src: string; title: string };

export default function HoonversePdfReader({ src, title }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(760);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const updateWidth = () => setContainerWidth(Math.max(280, Math.floor(element.clientWidth - 24)));
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const onLoadSuccess = useCallback(({ numPages: count }: { numPages: number }) => {
    setNumPages(count);
    setLoadError("");
  }, []);

  const onLoadError = useCallback(() => {
    setLoadError("PDF를 불러오지 못했습니다. 파일 접근 권한과 네트워크 연결을 확인해 주세요.");
  }, []);

  if (!src) return <div className="hv-pdf-error">PDF 파일 주소를 찾을 수 없습니다.</div>;

  return (
    <section className="hv-pdf-reader" aria-label={title + " 웹툰형 PDF 뷰어"}>
      <div className="hv-pdf-copyright" role="note">
        <strong>저작권 보호 콘텐츠</strong>
        <span>불법 다운로드 · 화면 캡처 · 화면 녹화 · 촬영 · 복제 · 재배포 금지</span>
        <small>권리자의 허락 없는 이용은 저작권 침해가 될 수 있으며, 위반 시 관련 법령에 따른 책임이 발생할 수 있습니다.</small>
      </div>
      <div className="hv-pdf-toolbar">
        <div><b>세로형 도서 뷰어</b><small>{numPages ? `총 ${numPages}페이지` : "PDF 불러오는 중"}</small></div>
        <div className="hv-pdf-tools">
          <button type="button" aria-label="축소" disabled={scale <= 0.7} onClick={() => setScale(value => Math.max(0.7, Number((value - 0.1).toFixed(1))))}>−</button>
          <span>{Math.round(scale * 100)}%</span>
          <button type="button" aria-label="확대" disabled={scale >= 1.6} onClick={() => setScale(value => Math.min(1.6, Number((value + 0.1).toFixed(1))))}>＋</button>
          <button type="button" onClick={() => setScale(1)}>맞춤</button>
        </div>
      </div>
      <div className="hv-pdf-scroll" ref={containerRef}>
        {loadError ? <div className="hv-pdf-error">{loadError}</div> : (
          <Document
            file={src}
            onLoadSuccess={onLoadSuccess}
            onLoadError={onLoadError}
            loading={<div className="hv-pdf-loading">도서 페이지를 준비하고 있습니다…</div>}
            error={<div className="hv-pdf-error">PDF를 표시할 수 없습니다.</div>}
            className="hv-pdf-document"
          >
            {Array.from({ length: numPages }, (_, index) => (
              <article className="hv-pdf-page" key={`${src}-${index + 1}`}>
                <Page
                  pageNumber={index + 1}
                  width={Math.min(containerWidth, 1000) * scale}
                  renderAnnotationLayer={false}
                  renderTextLayer={false}
                  loading={<div className="hv-pdf-loading">페이지 {index + 1} 불러오는 중…</div>}
                />
                <div className="hv-pdf-page-mark">HOONVERSE · 저작권 보호 콘텐츠 · 무단 복제 및 촬영 금지</div>
              </article>
            ))}
          </Document>
        )}
      </div>
      <p className="hv-pdf-footnote">이 뷰어는 웹 감상용입니다. 화면 캡처나 촬영을 기술적으로 완전히 차단할 수는 없으며, 저작권 안내는 무단 이용 금지 고지입니다.</p>
    </section>
  );
}
