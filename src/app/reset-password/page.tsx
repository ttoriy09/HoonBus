"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { confirmPasswordReset, sendPasswordResetEmail, verifyPasswordResetCode } from "firebase/auth";
import { auth } from "@/lib/firebase";

const SUPPORT_EMAIL = "hanchaeho0914@gmail.com";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [hasActionCode, setHasActionCode] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const actionCode = params.get("oobCode");
    if (params.get("mode") === "resetPassword" && actionCode) {
      setCode(actionCode);
      setHasActionCode(true);
      if (!auth) { setNotice("Firebase Authentication 설정을 확인해 주세요."); return; }
      verifyPasswordResetCode(auth, actionCode)
        .then((accountEmail) => { setVerifiedEmail(accountEmail); setEmail(accountEmail); })
        .catch(() => setNotice("재설정 링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요."));
    }
  }, []);

  async function requestReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth) return setNotice("Firebase Authentication 설정이 필요합니다.");
    const cleanEmail = email.trim();
    if (!cleanEmail) return setNotice("가입한 이메일 주소를 입력해 주세요.");
    setBusy(true); setNotice("");
    try {
      await sendPasswordResetEmail(auth, cleanEmail, {
        url: `${window.location.origin}/reset-password`,
        handleCodeInApp: false
      });
      setNotice("요청을 접수했습니다. 입력한 이메일의 받은편지함과 스팸함을 확인해 주세요. 계정 존재 여부는 보안상 별도로 안내하지 않습니다.");
    } catch (error) {
      const code = (error as { code?: string }).code ?? "unknown";
      const messages: Record<string, string> = {
        "auth/invalid-email": "이메일 주소 형식이 올바르지 않습니다. 입력한 주소를 확인해 주세요.",
        "auth/too-many-requests": "요청이 너무 많습니다. 잠시 기다린 뒤 다시 시도해 주세요.",
        "auth/unauthorized-domain": "현재 웹사이트 도메인이 Firebase Authentication의 승인된 도메인에 없습니다. Firebase 콘솔의 Authentication → 설정 → 승인된 도메인에 현재 사이트 도메인을 추가해 주세요.",
        "auth/unauthorized-continue-uri": "비밀번호 재설정 링크의 이동 주소가 승인되지 않았습니다. Firebase Authentication → 설정 → 승인된 도메인에 현재 사이트 도메인을 추가해 주세요.",
        "auth/invalid-continue-uri": "비밀번호 재설정 링크의 이동 주소가 올바르지 않습니다. Firebase 설정과 사이트 주소를 확인해 주세요.",
        "auth/missing-continue-uri": "비밀번호 재설정 링크의 이동 주소가 누락되었습니다. 사이트 설정을 확인해 주세요.",
        "auth/operation-not-allowed": "Firebase Authentication에서 이메일/비밀번호 로그인이 비활성화되어 있습니다. 로그인 제공업체 설정을 확인해 주세요.",
        "auth/network-request-failed": "네트워크 요청에 실패했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요."
      };
      setNotice(messages[code] ?? `메일 요청 실패 (${code}). Firebase Authentication 설정과 승인된 도메인을 확인해 주세요.`);
    } finally { setBusy(false); }
  }

  async function completeReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || !code) return setNotice("재설정 링크를 다시 요청해 주세요.");
    if (newPassword.length < 12) return setNotice("새 비밀번호는 12자 이상으로 설정해 주세요.");
    if (newPassword !== confirmPassword) return setNotice("새 비밀번호가 서로 일치하지 않습니다.");
    setBusy(true); setNotice("");
    try {
      await confirmPasswordReset(auth, code, newPassword);
      setNotice("비밀번호가 변경되었습니다. 새 비밀번호로 다시 로그인해 주세요.");
      setCode(""); setHasActionCode(false); setNewPassword(""); setConfirmPassword("");
      window.history.replaceState({}, "", "/reset-password");
    } catch (error) {
      const errorCode = (error as { code?: string }).code ?? "";
      setNotice(errorCode === "auth/expired-action-code" || errorCode === "auth/invalid-action-code"
        ? "재설정 링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요."
        : "비밀번호를 변경하지 못했습니다. 새 재설정 링크를 요청해 주세요.");
    } finally { setBusy(false); }
  }

  return <main className="hv-document-shell"><Link className="hv-document-back" href="/">← 훈버스로 돌아가기</Link>
    <section className="hv-document hv-reset-card">
      <span className="hv-eyebrow">HOONVERSE ACCOUNT SECURITY</span>
      <h1>비밀번호 재설정</h1>
      {hasActionCode && verifiedEmail ? <form className="hv-form" onSubmit={completeReset}>
        <p>계정 이메일: {verifiedEmail}</p>
        <label>새 비밀번호<input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required placeholder="12자 이상"/></label>
        <label>새 비밀번호 확인<input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required placeholder="새 비밀번호 다시 입력"/></label>
        <button className="hv-button hv-primary" disabled={busy}>{busy ? "변경 중..." : "비밀번호 변경"}</button>
      </form> : <form className="hv-form" onSubmit={requestReset}>
        <p>훈버스 계정에 등록한 이메일 주소를 입력하면 비밀번호 재설정 링크를 보내드립니다.</p>
        <label>가입 이메일<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="이메일 주소"/></label>
        <button className="hv-button hv-primary" disabled={busy}>{busy ? "메일 요청 중..." : "재설정 이메일 보내기"}</button>
      </form>}
      <div className="hv-account-help">
        <strong>이메일 주소도 기억나지 않나요?</strong>
        <p>가입할 때 사용한 이메일을 찾기 어렵다면 훈버스 고객센터로 문의해 주세요. 본인 확인에 필요한 안내를 도와드립니다. 비밀번호나 인증번호는 이메일에 적지 마세요.</p>
        <a className="hv-button hv-primary" href={`mailto:${SUPPORT_EMAIL}?subject=HOONVERSE%20%EA%B3%84%EC%A0%95%20%EC%9D%B4%EB%A9%94%EC%9D%BC%20%ED%99%95%EC%9D%B8%20%EB%AC%B8%EC%9D%98`}>고객센터에 문의하기</a>
      </div>
      {notice && <p className="hv-reset-notice" role="status" aria-live="polite">{notice}</p>}
      <p className="hv-document-footnote">보안을 위해 이메일 계정의 존재 여부를 화면에서 구분해 알려주지 않습니다. 메일이 도착하지 않으면 스팸함도 확인해 주세요.</p>
    </section></main>;
}
