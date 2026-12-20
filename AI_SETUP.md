# HOONVERSE AI 기능 연결

훈버스 웹 앱은 Firebase AI Logic JavaScript SDK의 Gemini Developer API 백엔드를 사용합니다. 모델은 `gemini-4-hydrogen`으로 설정되어 있습니다.

## 연결되는 기능

- **AI 대표 썸네일 선택**: 브라우저에서 영상의 대표 장면 후보를 추출하고 Firebase AI Logic에 전달해 가장 적합한 프레임을 선택합니다.
- **작품·숏카 AI 사전 심사**: 제목, 설명, 유형 및 영상 장면을 분석해 `approve`, `manual_review`, `reject` 결과를 제안합니다.
- **서버 재검토**: 브라우저 AI 결과만으로 게시 승인을 확정하지 않도록 기존 `reviewCreatorUpload` Cloud Function 재검토를 유지합니다. 서버 재검토가 연결되지 않으면 운영자 확인 대기 상태로 처리합니다.

## Firebase 콘솔에서 필요한 설정

1. Firebase 프로젝트 `hooniverse-6dc53`의 **AI Services → AI Logic**에서 설정 시작을 진행합니다.
2. 제공업체로 **Gemini Developer API**를 선택하고 안내에 따라 필요한 API 및 리소스를 활성화합니다.
3. Firebase App Check에서 웹 앱을 등록하고 reCAPTCHA Enterprise 제공업체를 설정합니다.
4. 웹 앱 빌드 환경변수에 `NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY`를 등록합니다. 이 값은 reCAPTCHA Enterprise 사이트 키이며, Gemini API 비밀 키를 넣는 곳이 아닙니다.
5. App Check의 Firebase AI Logic 보호 상태와 요청 지표를 확인합니다.

Firebase AI Logic은 Firebase 프록시를 통해 요청하므로 Gemini API 키를 브라우저 코드나 저장소에 직접 넣지 않습니다. App Check가 활성화되지 않거나 설정이 일치하지 않으면 AI 요청이 거부될 수 있습니다.

## 서버 재검토용 설정

기존 Cloud Function `reviewCreatorUpload`는 서버 측 추가 심사를 위해 별도의 `GEMINI_API_KEY` Secret을 사용합니다. 이 Secret은 브라우저 환경변수나 소스 코드에 넣지 말고 Firebase Secret Manager에만 등록해야 합니다.

운영 환경에서 Functions Secret을 등록할 수 있는 권한이 있는 담당자가 다음 명령을 실행합니다.

```bash
firebase functions:secrets:set GEMINI_API_KEY --project hooniverse-6dc53
```

그 후 GitHub Actions의 Cloud Functions 배포 워크플로 실행 상태를 확인합니다. Cloud Functions 배포에 필요한 프로젝트 요금제/API 활성화는 보호자 및 프로젝트 관리자와 함께 확인해야 하며, 결제 설정을 임의로 변경하지 마세요.

## 심사 한계

AI 사전 심사는 보조 수단입니다. 저작권 소유권, 라이선스 유효성 또는 법률상 침해 여부를 확정하지 않습니다. 불확실하거나 제3자 캐릭터·음원·로고 등이 감지되는 경우 사람의 검토가 필요합니다. AI 결과가 모든 유해 콘텐츠를 탐지한다고 보장할 수 없습니다.

Firebase AI Logic 설정, App Check, 모델 접근 권한 및 서버 재검토가 모두 확인되기 전에는 AI 기능이 완전히 활성화되었다고 볼 수 없습니다.
