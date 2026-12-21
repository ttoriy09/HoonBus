"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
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
  const [checkingLink, setCheckingLink] = useState(true);
  const [completed, setCompleted] = useState(false);
  const [recoveryTheme, setRecoveryTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    let active = true;
    try { setRecoveryTheme(window.localStorage.getItem("hoonverse-theme") === "dark" ? "dark" : "light"); } catch { setRecoveryTheme("light"); }
    const params = new URLSearchParams(window.location.search);
    const actionCode = params.get("oobCode");
    if (params.get("mode") !== "resetPassword" || !actionCode) {
      setCheckingLink(false);
      return () => { active = false; };
    }
    setCode(actionCode);
    setHasActionCode(true);
    if (!auth) {
      setNotice("계정 인증 서비스를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
      setCheckingLink(false);
      return () => { active = false; };
    }
    verifyPasswordResetCode(auth, actionCode)
      .then((accountEmail) => {
        if (!active) return;
        setVerifiedEmail(accountEmail);
        setEmail(accountEmail);
      })
      .catch(() => {
        if (!active) return;
        setHasActionCode(false);
        setCode("");
        setNotice("재설정 링크가 만료되었거나 이미 사용되었습니다. 이메일 주소를 입력해 새 링크를 요청해 주세요.");
      })
      .finally(() => { if (active) setCheckingLink(false); });
    return () => { active = false; };
  }, []);

  async function requestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth) { setNotice("계정 인증 서비스를 사용할 수 없습니다. 잠시 후 다시 시도해 주세요."); return; }
    const cleanEmail = email.trim();
    if (!cleanEmail) { setNotice("가입한 이메일 주소를 입력해 주세요."); return; }
    setBusy(true);
    setNotice("");
    try {
      await sendPasswordResetEmail(auth, cleanEmail, {
        url: `${window.location.origin}/reset-password`,
        handleCodeInApp: false
      });
      setNotice("요청을 접수했습니다. 이메일 받은편지함과 스팸함을 확인해 주세요. 보안을 위해 계정 존재 여부는 별도로 안내하지 않습니다.");
    } catch (error) {
      const errorCode = (error as { code?: string }).code ?? "unknown";
      const messages: Record<string, string> = {
        "auth/invalid-email": "이메일 주소 형식을 확인해 주세요.",
        "auth/too-many-requests": "요청이 많습니다. 잠시 기다린 뒤 다시 시도해 주세요.",
        "auth/unauthorized-domain": "현재 사이트 주소가 Firebase Authentication의 승인된 도메인에 등록되어 있지 않습니다.",
        "auth/operation-not-allowed": "Firebase Authentication에서 이메일/비밀번호 로그인이 활성화되어 있는지 확인해 주세요.",
        "auth/network-request-failed": "네트워크 연결을 확인한 뒤 다시 시도해 주세요."
      };
      setNotice(messages[errorCode] ?? `재설정 이메일을 보내지 못했습니다. 오류 코드: ${errorCode}`);
    } finally {
      setBusy(false);
    }
  }

  async function completeReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth || !code) { setNotice("재설정 링크를 다시 요청해 주세요."); return; }
    if (newPassword.length < 12) { setNotice("새 비밀번호는 12자 이상으로 설정해 주세요."); return; }
    if (newPassword !== confirmPassword) { setNotice("새 비밀번호가 서로 일치하지 않습니다."); return; }
    setBusy(true);
    setNotice("");
    try {
      await confirmPasswordReset(auth, code, newPassword);
      setCompleted(true);
      setCode("");
      setNewPassword("");
      setConfirmPassword("");
      window.history.replaceState(window.history.state, "", "/reset-password");
    } catch (error) {
      const errorCode = (error as { code?: string }).code ?? "";
      setNotice(errorCode === "auth/expired-action-code" || errorCode === "auth/invalid-action-code"
        ? "재설정 링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요."
        : "비밀번호를 변경하지 못했습니다. 입력 내용을 확인하거나 새 재설정 링크를 요청해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`hv-recovery-page ${recoveryTheme === "dark" ? "theme-dark" : "theme-light"}`}>
      <div className="hv-recovery-orb hv-recovery-orb-one" aria-hidden="true" />
      <div className="hv-recovery-orb hv-recovery-orb-two" aria-hidden="true" />
      <header className="hv-recovery-header">
        <Link href="/" className="hv-recovery-brand"><span className="hv-recovery-mark">✦</span><span>훈버스 <b>HOONVERSE</b><small>CREATOR UNIVERSE</small></span></Link>
        <Link href="/" className="hv-recovery-home">← 홈으로 돌아가기</Link>
      </header>

      <section className="hv-recovery-layout">
        <aside className="hv-recovery-aside">
          <span className="hv-recovery-kicker">ACCOUNT RECOVERY CENTER</span>
          <h1>계정의 열쇠를<br/><em>다시 찾아보세요.</em></h1>
          <p>안전한 본인 확인을 거쳐 훈버스 계정에 다시 접속할 수 있도록 도와드립니다.</p>
          <div className="hv-recovery-steps">
            <div><span>01</span><section><b>이메일 확인</b><small>가입한 이메일로 재설정 링크를 받습니다.</small></section></div>
            <div><span>02</span><section><b>본인 확인</b><small>이메일로 전달된 일회용 링크를 확인합니다.</small></section></div>
            <div><span>03</span><section><b>새 비밀번호 설정</b><small>새 비밀번호를 설정하고 다시 로그인합니다.</small></section></div>
          </div>
          <div className="hv-recovery-security"><span>🔒</span><p><b>계정 보안 안내</b><small>비밀번호와 이메일 인증 링크는 다른 사람과 공유하지 마세요. 고객센터에서도 비밀번호나 인증번호를 요구하지 않습니다.</small></p></div>
        </aside>

        <section className="hv-recovery-card" aria-live="polite">
          <div className="hv-recovery-card-top"><span className="hv-recovery-icon">{completed ? "✓" : checkingLink ? "…" : hasActionCode && verifiedEmail ? "✧" : "⌑"}</span><span className="hv-recovery-chip">HOONVERSE SECURITY</span></div>
          {checkingLink ? <>
            <h2>재설정 링크 확인 중</h2><p className="hv-recovery-intro">잠시만 기다려 주세요. 안전한 링크인지 확인하고 있습니다.</p>
            <div className="hv-recovery-loading"><i/><i/><i/></div>
          </> : completed ? <>
            <span className="hv-recovery-success">PASSWORD UPDATED</span>
            <h2>비밀번호 변경 완료</h2>
            <p className="hv-recovery-intro">새 비밀번호가 안전하게 변경되었습니다. 이제 새 비밀번호로 훈버스에 로그인할 수 있습니다.</p>
            <Link href="/" className="hv-recovery-submit">훈버스 로그인하러 가기 <span>→</span></Link>
          </> : hasActionCode && verifiedEmail ? <>
            <span className="hv-recovery-success">VERIFIED ACCOUNT</span>
            <h2>새 비밀번호 설정</h2>
            <p className="hv-recovery-intro">이메일 확인이 완료되었습니다. 계정을 보호할 새 비밀번호를 입력해 주세요.</p>
            <div className="hv-recovery-account"><small>확인된 계정</small><b>{verifiedEmail}</b></div>
            <form className="hv-recovery-form" onSubmit={completeReset}>
              <label>새 비밀번호<input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required placeholder="12자 이상 입력"/></label>
              <label>새 비밀번호 확인<input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required placeholder="새 비밀번호 다시 입력"/></label>
              <small className="hv-recovery-hint">12자 이상으로 설정하고 다른 사이트에서 사용한 비밀번호는 피해주세요.</small>
              <button className="hv-recovery-submit" disabled={busy}>{busy ? "변경 중..." : "새 비밀번호 저장"} <span>→</span></button>
            </form>
          </> : <>
            <span className="hv-recovery-success">RESET YOUR PASSWORD</span>
            <h2>비밀번호를 잊으셨나요?</h2>
            <p className="hv-recovery-intro">가입할 때 사용한 이메일 주소를 입력하면 비밀번호 재설정 링크를 보내드립니다.</p>
            <form className="hv-recovery-form" onSubmit={requestReset}>
              <label>가입 이메일 주소<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="name@example.com"/></label>
              <button className="hv-recovery-submit" disabled={busy}>{busy ? "이메일 전송 중..." : "재설정 링크 받기"} <span>→</span></button>
            </form>
            <div className="hv-recovery-support">
              <span>도움이 필요하신가요?</span>
              <b>이메일 주소도 기억나지 않나요?</b>
              <p>가입 이메일을 찾을 수 없다면 고객센터로 문의해 주세요. 계정 확인 절차를 안내해 드립니다.</p>
              <a href={`mailto:${SUPPORT_EMAIL}?subject=HOONVERSE%20%EA%B3%84%EC%A0%95%20%EC%9D%B4%EB%A9%94%EC%9D%BC%20%ED%99%95%EC%9D%B8%20%EB%AC%B8%EC%9D%98`}>고객센터에 문의하기 ↗</a>
            </div>
          </>}
          {notice && <p className="hv-recovery-notice" role="status">{notice}</p>}
          <div className="hv-recovery-card-footer"><Link href="/">훈버스 홈</Link><span>·</span><a href={`mailto:${SUPPORT_EMAIL}`}>고객센터</a><span>·</span><Link href="/">로그인으로 돌아가기</Link></div>
        </section>
      </section>
      <footer className="hv-recovery-footer">© HOONVERSE · 계정 보호를 위한 안전한 인증 절차</footer>
    </main>
  );
}
