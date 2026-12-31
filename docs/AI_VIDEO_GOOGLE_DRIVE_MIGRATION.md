# HOONVERSE AI Video: Google Drive 무료 저장소 전환 계획

## 결정 사항

Cloudflare R2, Cloudflare Workers, R2 API 토큰, 유료 저장소는 사용하지 않는다. 기본 운영 원칙은 무료 범위만 사용하고, 결제 또는 유료 전환이 필요한 단계는 사용자의 별도 사전 승인을 받기 전에는 진행하지 않는 것이다.

## 무료 우선 구조

- 웹 UI와 로그인: 기존 HOONVERSE Firebase Hosting / Firebase Authentication
- 작업 상태: 기존 Cloud Firestore의 aiVideoJobs 컬렉션
- GPU 생성: 사용자가 직접 시작하는 Google Colab 무료 런타임(할당 여부와 VRAM은 보장되지 않음)
- 생성 결과 저장: Colab에서 사용자가 마운트한 본인 Google Drive의 HOONVERSE/AI Videos 폴더
- 생성 결과 확인: 소유자 전용 Google Drive 파일 링크. 파일 권한은 기본 비공개로 유지
- 게시: Drive 비공개 파일을 공개 웹사이트에 직접 노출하지 않는다. 우선 사용자가 Drive에서 파일을 내려받은 뒤 훈버스의 기존 작품/숏카 업로드 절차로 게시한다.

## 입력 이미지(I2V) 처리

R2 업로드 API를 제거한 뒤에는 브라우저에서 Colab으로 직접 파일을 전달하는 상시 서버가 없다. 1차 무료 방식에서는 사용자가 시작 이미지를 Google Drive의 HOONVERSE/AI Video Inputs 폴더에 직접 올리고, 해당 파일 ID를 작업에 지정한다. Colab은 사용자의 Drive 마운트를 통해 파일을 읽는다. 이미지 파일은 비공개로 유지한다.

## 제한 사항

- Google Drive 무료 저장 공간은 Google 계정의 기존 사용량과 공유되며 무제한이 아니다.
- Colab 무료 GPU는 세션, GPU 종류, VRAM, 사용량이 보장되지 않는다. Wan2.2 TI2V-5B는 공식 안내상 24GB VRAM이 필요하므로 무료 런타임에서 생성이 불가능할 수 있다.
- Colab이 중지되면 생성도 중단된다. Firestore 작업은 대기 상태로 남을 수 있다.
- Drive 링크는 소유자 계정으로 로그인해야 열린다. 공개 링크 권한을 자동으로 부여하지 않는다.
- Google Drive API 또는 OAuth 앱 등록이 추가로 필요해지는 경우, 그 설정이 무료인지 확인한 뒤 진행한다. 결제, 유료 Workspace 구독, 유료 API가 요구되면 중단하고 사용자에게 알린다.

## 보안

- 서비스 계정 JSON, OAuth 토큰, 비밀번호, API 키를 웹 프론트엔드나 GitHub에 저장하지 않는다.
- Colab 비밀값은 노트북 소스 셀에 직접 입력하지 않는다.
- 결과 파일은 기본 비공개이며, 공유 권한은 사용자가 직접 검토한다.
- 작품 게시 시 저작권/초상권 확인과 운영자 검수 정책은 기존 HOONVERSE 정책을 유지한다.

## 구현 단계

1. R2 의존성 제거: Python runner, requirements, Colab notebook에서 boto3와 R2 secret을 제거한다.
2. Google Drive 저장: Colab Drive mount를 사용해 생성 MP4를 Drive 폴더에 저장한다.
3. Firestore 메타데이터: aiVideoJobs에 outputDriveFileId, outputDriveUrl, outputDrivePath를 기록한다. 기존 outputKey 필드는 신규 작업에서 사용하지 않는다.
4. 웹 UI: R2 업로드 URL 설정 없이 텍스트-투-비디오 작업을 등록하고, 완료된 작업의 Drive 링크를 소유자에게 표시한다.
5. 이미지-투-비디오: Drive 입력 폴더의 이미지 파일명을 UI에서 받아 작업 문서의 `inputDrivePath`에 저장하고, Firestore 규칙과 워커에서 파일명·경로를 검증한다.
6. 게시: Drive 파일을 공개 공유하지 않고, 사용자가 파일을 내려받아 기존 업로드 UI로 게시하도록 안내한다.
7. 검증: Python 정적 검사와 웹 빌드를 실행한다. 무료 GPU가 제공되지 않으면 실제 생성 테스트는 수행하지 않고 그 사실을 명시한다.

## 비용 안전장치

- R2, Cloudflare Workers, 유료 GPU, 유료 API, 유료 Workspace, 유료 구독을 신규 도입하지 않는다.
- 결제 정보 입력이나 유료 플랜 업그레이드가 표시되면 다음 단계로 넘어가지 않는다.
- 무료 한도 초과가 예상되면 생성/업로드를 중단하고 사용자에게 사전 안내한다.
