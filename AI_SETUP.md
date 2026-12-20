# HOONVERSE AI 기능 연결

훈버스의 AI 대표 장면 선택과 AI 콘텐츠 사전 심사는 Firebase callable Cloud Functions로 실행됩니다.

## 필요한 설정

1. Firebase 프로젝트 `hooniverse-6dc53`에서 Cloud Functions가 배포 가능한 상태인지 확인합니다.
2. 운영자는 Gemini API 사용 권한과 요금·쿼터를 확인한 뒤 API 키를 Firebase Functions Secret Manager에 등록합니다.
3. Secret 이름은 반드시 `GEMINI_API_KEY`로 지정합니다.
4. 저장소의 GitHub Actions에서 **Deploy HOONVERSE secure Cloud Functions** 워크플로를 수동 실행합니다.

Firebase CLI를 사용하는 운영 환경에서는 다음 명령으로 Secret을 등록할 수 있습니다.

```bash
firebase functions:secrets:set GEMINI_API_KEY --project hooniverse-6dc53
```

API 키를 웹 코드, GitHub 저장소, 공개 문서 또는 채팅에 직접 넣지 마세요. Secret Manager에만 저장해야 합니다. 계정 연령, 서비스 약관, 무료 사용량 및 과금 여부는 제공자 정책을 확인하고 보호자와 함께 검토하세요.

## 연결되는 함수

- `chooseThumbnailFrame`: 브라우저에서 추출한 영상 후보 프레임 5장을 Gemini에 전달해 대표 프레임 번호를 반환합니다.
- `reviewCreatorUpload`: 제목·설명·유형과 후보 프레임을 바탕으로 유해성 및 플랫폼 정책 위반 가능성을 1차 점검합니다.

## 심사 한계

AI 사전 심사는 보조 수단입니다. 저작권 소유권, 라이선스 유효성 또는 법률상 침해 여부를 확정하지 않습니다. 불확실하거나 제3자 캐릭터·음원·로고 등이 감지되는 경우 사람의 검토가 필요합니다. AI 결과가 모든 유해 콘텐츠를 탐지한다고 보장할 수 없습니다.

Secret 등록과 Cloud Functions 배포가 완료되기 전에는 화면에서 AI 연결 실패 또는 운영자 확인 대기 상태로 표시됩니다.
