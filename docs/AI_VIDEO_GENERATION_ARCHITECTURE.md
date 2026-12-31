> **전환 안내 (2026-12-31):** 이 문서의 기존 R2/Cloudflare 구성은 이전 설계입니다. 현재 승인된 무료 우선 설계는 [Google Drive 전환 계획](./AI_VIDEO_GOOGLE_DRIVE_MIGRATION.md)을 기준으로 합니다. R2 설정·결제·토큰 발급은 진행하지 마세요.

# 훈버스 AI 비디오 생성 설계서

## 1. 목표와 현실적인 무료 운영 조건

모델은 **Wan-AI/Wan2.2-TI2V-5B**를 사용합니다. 공식 모델 카드와 저장소는 Apache-2.0을 표시하며, TI2V-5B는 텍스트-투-비디오와 이미지-투-비디오를 하나의 모델로 지원합니다. 단, Apache-2.0은 모델 저장소의 라이선스이며 학습 데이터, 입력 이미지의 권리, 초상권 및 생성물의 법적 적합성까지 자동으로 보증하지 않습니다.

공식 실행 안내는 TI2V-5B의 720p 단일 GPU 실행에 **최소 24GB VRAM**을 권장합니다. 따라서 무료 GPU 환경을 상시 서비스로 간주하면 안 됩니다.

### 권장 무료 우선 구성

| 영역 | 구성 | 무료 범위/제약 |
|---|---|---|
| 웹 프론트 | 기존 Firebase Hosting | 기존 서비스 유지 |
| 로그인/계정 | Firebase Authentication | 기존 설정 유지 |
| 작업 큐/메타데이터 | Cloud Firestore | Spark 무료 할당량 안에서 사용 |
| 입력 이미지 및 생성 영상 | Cloudflare R2 | Standard 기준 매월 10GB-month, Class A 100만, Class B 1,000만 요청, 인터넷 egress 무료 |
| 업로드 API | Cloudflare Workers Free + R2 binding | 하루 100,000 요청, 요청당 CPU 10ms |
| GPU 생성 | Colab 또는 Hugging Face ZeroGPU 실험 | 무료 자원·세션·쿼터가 보장되지 않음 |
| GPU 워커 큐 소비 | Python runner가 Firestore를 폴링 | Colab 세션 종료 시 작업은 Firestore에 남고 워커가 재시작 후 재개 |

**중요한 무료 인프라 한계**
- Firebase Cloud Functions는 Spark 플랜에서 사용할 수 없으므로, 이 기능의 작업 큐에는 새 Cloud Functions를 추가하지 않습니다.
- Firebase Storage는 2024년 이후 새 기본 버킷 생성 및 기존 버킷 유지에 Blaze 요금제가 요구되는 변경이 있습니다. 이 기능은 R2를 사용해 해당 의존성을 피합니다.
- Cloudflare Workers Free는 경량 업로드 중계에만 사용합니다. GPU 추론은 Workers에서 실행하지 않습니다.
- Colab은 GPU 유형·세션·사용량이 동적으로 제한되고 무료 세션은 최대 12시간일 수 있습니다. 항상 켜진 API 서버로 보장되지 않습니다.
- Hugging Face ZeroGPU는 무료 계정에 하루 5분 GPU 할당량이 안내되어 있어 모델 시험용이지 일반 사용자 서비스용이 아닙니다. 현재 ZeroGPU는 Gradio SDK 중심으로 동작합니다.
- Kaggle 무료 GPU는 주간 사용량/세션 제한이 있으며 공식 안내의 P100은 Wan2.2 TI2V-5B 공식 권장 VRAM보다 작습니다. 실험적 최적화 없이는 우선순위가 낮습니다.
- Render/Vercel 무료 웹 호스팅은 Wan 추론 GPU 대체재가 아닙니다.

따라서 “무료로 구축”은 **무료 할당량 안에서 테스트 및 소규모 비동기 운영**을 뜻합니다. 무제한·상시·빠른 생성은 약속할 수 없습니다. 무료 할당량 초과로 자동 결제가 발생하지 않도록 각 서비스의 결제/지출 한도를 확인하고, 유료 전환 없이 제한에 도달하면 작업을 대기 상태로 유지합니다.

## 2. 아키텍처

```text
[훈버스 웹 /ai-video]
  ├─ Firebase Auth: 로그인 사용자 확인
  ├─ Cloudflare Worker: Firebase ID 토큰 검증 후 입력 이미지 R2 업로드
  └─ Firestore aiVideoJobs: status=queued 문서 생성
                 │
                 ▼
       [Cloud Firestore 작업 큐]
       queued → processing → completed / failed
                 ▲
                 │ Firestore Admin SDK polling + transaction claim
                 │
       [Colab GPU Runner - 필요할 때 실행]
       ├─ R2에서 입력 이미지 다운로드
       ├─ Wan2.2 TI2V-5B 실행
       ├─ R2에 MP4 업로드
       └─ Firestore 작업 상태/결과 URL 갱신
                 │
                 ▼
       [훈버스 MY / AI 비디오 보관함]
       ├─ 미리보기 및 다운로드
       ├─ 숏카 게시 → shorts 문서
       └─ 창작 애니 게시 → works 문서
          (기본은 운영자 검수 대기)
```

### 비동기 데이터 흐름

1. 사용자가 로그인 후 프롬프트를 작성하고 선택적으로 시작 이미지를 첨부합니다.
2. 이미지는 Firebase ID 토큰을 검증하는 Cloudflare Worker를 통해 R2에 업로드됩니다.
3. 브라우저는 Firestore `aiVideoJobs/{jobId}` 문서를 `queued` 상태로 생성합니다.
4. GPU Runner는 Firestore에서 대기 작업을 가져와 트랜잭션으로 `processing` 상태를 선점합니다.
5. Runner는 R2에서 입력 이미지를 내려받고 공식 Wan2.2 `generate.py`를 실행합니다.
6. 생성 MP4를 R2에 올리고 Firestore 문서를 `completed`로 갱신합니다.
7. 웹은 Firestore 실시간 구독으로 상태를 표시합니다. MY 보관함에서 결과를 확인하고 숏카 또는 창작 애니 게시를 선택합니다.
8. 게시물은 저작권 확인을 거쳐 생성되며 기본 `manual_review`로 저장되어 운영자 검수 후 공개됩니다.

## 3. Firestore 스키마

### aiVideoJobs/{jobId}
- `ownerUid: string`
- `mode: "text-to-video" | "image-to-video"`
- `model: "Wan2.2-TI2V-5B"`
- `prompt: string` (최대 1,200자)
- `inputImageKey: string | null` (R2 객체 키)
- `status: "queued" | "processing" | "completed" | "failed" | "cancelled"`
- `progress: number` (0~100, 현재 runner 단계의 추정값)
- `outputKey: string | null`
- `outputUrl: string | null`
- `errorCode: string | null`
- `attemptCount: number`
- `workerId: string | null`
- `createdAt, updatedAt, startedAt, completedAt: Timestamp`
- `publishState: "private" | "published"`

### 기존 컬렉션과 연결
- `users/{uid}`: 기존 사용자 프로필 및 키즈 계정 상태
- `channels/{channelId}`: 기존 채널 소유권 확인
- `works/{workId}`: 창작 애니 게시 시 기존 필드(title, description, category, channelId, ownerUid, fileUrl, aiUsed, moderationStatus 등) 사용
- `shorts/{shortId}`: 숏카 게시 시 기존 필드(title, caption, videoURL, channelId, ownerUid, kidsSafe, moderationStatus 등) 사용
- `aiVideoJobs/{jobId}`: 생성 이력 및 MY 보관함의 원본

영상 파일 자체는 Firestore에 넣지 않습니다. R2에 저장하고 Firestore에는 객체 키와 공개 URL만 기록합니다.

## 4. 보안/안전

- 브라우저에 R2 secret key 또는 Firebase Admin 서비스 계정 키를 절대 포함하지 않습니다.
- Cloudflare Worker는 Firebase ID token의 서명, issuer, audience를 확인하고 사용자별 R2 경로를 강제합니다.
- Firestore 규칙은 사용자가 본인 작업만 생성/읽기/취소할 수 있게 제한합니다. 워커의 Admin SDK만 작업 상태를 갱신합니다.
- 생성 영상은 기본 비공개 보관 상태입니다. 게시할 때 저작권/초상권 확인을 다시 받고, 운영자 검수 대기로 등록합니다.
- 키즈 계정 콘텐츠는 항상 별도 운영자 검수 후 공개합니다.
- 생성 요청 길이, 입력 이미지 MIME/크기, 사용자별 대기 작업 수, 워커 동시 실행 수를 제한합니다.
- Colab 세션이 종료되어도 Firestore 작업 문서는 유지됩니다. `processing` 상태가 오래된 작업은 재시도 가능하도록 복구합니다.

## 5. 모델 라이선스 확인

- 모델: https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B
- 공식 코드: https://github.com/Wan-Video/Wan2.2
- 공식 코드 라이선스: https://github.com/Wan-Video/Wan2.2/blob/main/LICENSE.txt
- 모델 저장소는 Apache-2.0을 표시합니다. 상업적 사용을 고려하더라도 라이선스 고지/NOTICE 유지, 상표·초상권·저작권 등 별도 권리 확인이 필요합니다.

## 6. 적용 순서

1. 이 브랜치에서 코드/규칙/문서 검토
2. Cloudflare R2 버킷과 Worker 설정 (무료 한도 내)
3. Colab에서 GPU 메모리 확인 후 Wan2.2 모델 다운로드 및 단일 작업 테스트
4. Firebase 프로젝트에 Firestore 규칙 배포
5. Hosting 빌드/배포 승인 후 /ai-video 페이지 공개
6. 실제 T2V/I2V 테스트 및 숏카/창작 애니 검수 흐름 확인

실제 GPU 생성 테스트는 사용자가 Colab 런타임을 실행하고 GPU가 할당된 뒤에만 가능합니다.


## 7. 구현된 1차 코드의 실제 저장/공개 정책

- R2 버킷은 **비공개**로 유지합니다. 입력 이미지와 생성 MP4 모두 R2에 저장합니다.
- 사용자 미리보기는 Cloudflare Worker가 Firebase ID token으로 소유자를 확인한 뒤 15분짜리 HMAC 서명 URL을 발급합니다.
- 게시 버튼은 기존 Firebase Storage로 파일을 복사하지 않습니다. Firestore의 `shorts` 또는 `works` 문서에 `aiVideoOutputKey`를 저장하고, Worker의 공개 미디어 경로를 URL로 등록합니다.
- 공개 미디어 경로는 Firestore REST API에서 문서를 확인합니다. 숏카는 `moderationStatus == approved`, 창작 애니는 `published == true`, `visibility == public`, `moderationStatus == approved`인 경우에만 R2 객체를 반환합니다.
- 따라서 게시 신청 직후에는 본인만 임시 미리보기를 볼 수 있고, 운영자 승인 전에는 일반 방문자에게 영상이 노출되지 않습니다.
- Worker의 `FIREBASE_WEB_API_KEY`는 Firebase 클라이언트 공개 키이며, Admin 서비스 계정 키와는 다릅니다. Worker의 `DOWNLOAD_SIGNING_SECRET`와 GPU Runner의 R2 비밀키/서비스 계정 JSON은 비밀 저장소에만 둡니다.

## 8. 코드 위치

- UI: `src/app/ai-video/page.tsx`
- 훈버스 메뉴: `src/components/hoonverse-app.tsx`
- 스타일: `src/app/globals.css`
- Firestore 보안 규칙: `firestore.rules`
- Cloudflare Worker: `cloudflare/ai-video-upload-worker/`
- GPU Runner: `ai-video-worker/runner.py`
- Colab 노트북: `notebooks/hoonverse-wan22-video-worker.ipynb`

## 9. 운영상 제한

이 1차 코드는 비동기 작업 큐와 연결 구조를 구현하지만, GPU 워커가 실행 중이지 않으면 작업은 계속 `queued` 상태에 남습니다. 생성 완료까지 걸리는 시간은 GPU 할당, VRAM, 모델 다운로드, 세션 제한에 좌우됩니다. Colab에서 24GB VRAM 미만 GPU가 할당되면 노트북은 실행을 중단합니다. 이 제한은 우회하지 않습니다.
