import Link from "next/link";

export const dynamic = "force-static";

export default function PrivacyPage() {
  return (
    <main className="hv-document-shell">
      <Link className="hv-document-back" href="/">← 훈버스 홈으로</Link>
      <article className="hv-document">
        <span className="hv-eyebrow">HOONIVERSE · PRIVACY</span>
        <h1>개인정보 처리방침</h1>
        <p className="hv-document-date">시행 예정일: 2026년 12월 20일</p>
        <div className="hv-policy-notice"><strong>운영 준비 중인 개인정보 처리방침 초안</strong><br/>정식 공개 전 개인정보 보호책임자 성명·연락처, 운영 주체, Firebase 데이터 저장 지역과 국외 이전 세부사항, 보유기간 및 법적 근거를 확인해 확정해야 합니다. 실제 정보가 확정되기 전에는 이 문서를 최종 고지로 간주하지 마세요.</div>
        <h2>1. 개인정보 처리 목적</h2>
        <p>훈버스(HOONIVERSE)는 회원 계정 생성 및 로그인, 프로필과 크리에이터 채널 운영, 작품 게시·재생, 문의 대응, 서비스 보안 및 부정 이용 방지를 위해 필요한 범위에서 개인정보를 처리합니다.</p>
        <h2>2. 처리하는 개인정보 항목</h2>
        <ul>
          <li><strong>회원 계정:</strong> 이메일 주소, 닉네임, Firebase Authentication 사용자 식별자</li>
          <li><strong>프로필:</strong> 회원이 선택해 입력한 프로필 사진과 자기소개</li>
          <li><strong>서비스 이용 정보:</strong> 채널, 게시 작품의 제목·설명·파일, 팔로우 관계 및 서비스 기능 이용에 필요한 기록</li>
          <li><strong>문의 및 신고:</strong> 이용자가 문의 또는 신고 과정에서 직접 제공한 내용</li>
        </ul>
        <p>비밀번호 원문은 서비스 데이터베이스에 저장하지 않습니다. 로그인 인증은 Firebase Authentication을 통해 처리됩니다. 주민등록번호, 금융정보, 민감정보 등 서비스 이용에 불필요한 정보는 입력하지 마세요.</p>
        <h2>3. 개인정보의 보유 및 이용 기간</h2>
        <p>개인정보는 처리 목적 달성 및 회원 탈퇴 시 지체 없이 삭제하는 것을 원칙으로 합니다. 다만 관계 법령에 따라 보존이 필요한 정보는 해당 법령이 정한 기간 동안 별도 보관할 수 있습니다. 구체적인 법정 보존 항목과 기간은 정식 운영 전에 확정해 고지합니다.</p>
        <h2>4. 개인정보 처리업무의 위탁 및 서비스 제공업체</h2>
        <p>현재 서비스는 Firebase Authentication, Cloud Firestore 및 Firebase Storage를 이용하도록 구성되어 있습니다. 관련 인프라 제공업체는 Google/Firebase입니다. 실제 적용되는 계약 주체, 처리 국가·지역, 국외 이전 항목·목적·시기·방법 및 보관 위치는 프로젝트 설정과 제공업체 약관을 확인한 뒤 이 항목에 구체적으로 기재해야 합니다.</p>
        <h2>5. 개인정보의 제3자 제공</h2>
        <p>서비스는 원칙적으로 회원의 개인정보를 외부에 판매하거나 임의로 제공하지 않습니다. 법령에 근거가 있거나 회원의 별도 동의가 있는 경우 등 적법한 사유가 있을 때에만 필요한 범위에서 제공할 수 있습니다.</p>
        <h2>6. 회원의 권리와 행사 방법</h2>
        <p>회원은 자신의 개인정보에 대해 열람, 정정, 삭제 및 처리정지를 요청할 수 있습니다. 서비스의 프로필 편집 및 회원 탈퇴 기능을 이용하거나, 정식 등록된 개인정보 보호책임자에게 요청할 수 있습니다. 현재 담당자 연락처는 지정·등록 준비 중입니다.</p>
        <h2>7. 개인정보의 파기</h2>
        <p>보유기간이 끝나거나 처리 목적이 달성된 개인정보는 복구할 수 없는 방법으로 삭제하는 것을 원칙으로 합니다. 백업본 및 법령상 보존 대상 정보의 파기 시점과 절차는 실제 운영 환경에 맞춰 별도로 정합니다.</p>
        <h2>8. 개인정보의 안전성 확보 조치</h2>
        <p>서비스는 Firebase 인증을 통한 사용자 확인, 데이터베이스 및 파일 저장소의 접근 규칙 등 기술적 보호조치를 적용하도록 설계되어 있습니다. 운영자는 접근 권한을 필요한 범위로 제한하고 보안 규칙을 지속적으로 점검해야 합니다. 어떤 기술도 모든 위험을 완전히 제거한다고 보장할 수는 없습니다.</p>
        <h2>9. 아동·청소년 이용자 안내</h2>
        <p>아동·청소년은 보호자의 지도 아래 서비스를 이용해야 합니다. 공개 프로필이나 작품 설명에 집 주소, 전화번호, 학교, 실명 등 개인을 식별할 수 있는 정보를 게시하지 마세요. 법령상 보호가 필요한 이용자의 정보는 관련 법령과 보호 원칙에 따라 처리합니다.</p>
        <h2>10. 개인정보 보호책임자 및 문의</h2>
        <p><strong>개인정보 보호책임자:</strong> 운영자 지정 예정</p>
        <p><strong>관리자 연락처:</strong> 공식 문의 이메일 등록 예정</p>
        <p>개인정보 침해 관련 신고·상담은 정식 운영 시 공지할 담당 창구를 통해 접수할 수 있도록 준비 중입니다.</p>
        <h2>11. 처리방침 변경</h2>
        <p>법령, 서비스 기능 또는 개인정보 처리 방식이 변경되면 변경 내용과 시행일을 서비스 내에 공지합니다.</p>
        <p className="hv-document-footnote">이 문서는 구현된 기능을 바탕으로 작성한 초안입니다. 실제 데이터 흐름, Firebase 프로젝트의 데이터 지역, 운영 주체와 연락처를 확인하고 관련 법률 전문가의 검토를 거쳐 확정해야 합니다.</p>
        <Link className="hv-document-back" href="/terms/">서비스 이용약관 보기 →</Link>
      </article>
      <footer className="hv-footer"><span>훈버스 HOONVERSE · HOON 카툰 스튜디오</span><nav className="hv-footer-links"><Link href="/terms/">📄 서비스 이용약관</Link><Link href="/privacy/">🔐 개인정보 처리방침</Link></nav><div className="hv-footer-contact"><span>👤 담당자 한채호</span><span>✉️ <a href="mailto:hanchaeho0914@naver.com">hanchaeho0914@naver.com</a></span><span>📍 사업장 소재지 서울특별시</span></div><small>© HOONVERSE. All rights reserved.</small></footer>
    </main>
  );
}
