# HOONVERSE Wan2.2 Colab Worker — Google Drive edition

이 워커는 R2나 Cloudflare Worker를 사용하지 않습니다.

## 무료 우선 구성

1. Colab에서 본인 Google Drive를 `/content/drive`에 마운트합니다.
2. 생성 MP4는 `MyDrive/HOONVERSE/AI Videos`에 저장됩니다.
3. I2V 입력 이미지는 `MyDrive/HOONVERSE/AI Video Inputs`에 사용자가 직접 올립니다.
4. Firestore에는 작업 상태와 Drive 내 상대 경로만 기록합니다.

## Colab Secrets

필수 Secret은 `FIREBASE_SERVICE_ACCOUNT_JSON` 하나입니다. Firestore 작업 큐에 필요한 최소 권한의 서비스 계정을 사용하세요. JSON 비밀값을 노트북 셀, GitHub, 채팅에 입력하지 마세요.

## Firestore job fields

- T2V: `mode: "text-to-video"`
- I2V: `mode: "image-to-video"`, `inputDrivePath`는 `AI Video Inputs` 폴더 기준 상대 경로
- 완료 결과: `outputDrivePath`, `outputDriveUrl` (비공개 Drive 계정에서 직접 확인)

## 제한 및 비용 보호

- Colab 무료 GPU는 보장되지 않습니다. GPU가 없거나 VRAM이 부족하면 실행하지 말고 나중에 재시도하세요.
- 유료 Colab, 유료 Drive/Workspace, 유료 API를 선택하지 마세요.
- Drive 무료 용량은 Google 계정의 기존 저장 공간과 공유됩니다.
- 결과 파일은 비공개로 저장되며 자동으로 공개 공유하지 않습니다.
- Drive에서 파일을 내려받은 뒤 훈버스의 기존 업로드 기능으로 게시하는 수동 흐름을 우선 사용합니다.

실행 노트북: `notebooks/hoonverse-wan22-video-worker.ipynb`
