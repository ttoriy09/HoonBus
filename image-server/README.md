---
title: HOONVERSE Image Server
emoji: 🎨
colorFrom: blue
colorTo: purple
sdk: docker
app_port: 7860
pinned: false
---

# HOONVERSE 이미지 생성 서버

이 디렉터리는 훈버스 이미지 생성 API의 서버 소스입니다. GitHub 저장소에서 버전 관리하고, Hugging Face Spaces(Docker) 같은 별도 실행 환경에 배포하도록 구성했습니다.

## API

- `GET /health`: 서버 상태 및 모델/실행 장치 확인
- `POST /generate`: 텍스트-이미지 생성 또는 참고 이미지 기반 변환
- 기본 모델: `stabilityai/sd-turbo`
- 기본 출력: 512×512 PNG
- 기본 제한: IP당 분당 2회
- 환경 변수:
  - `HOONVERSE_IMAGE_MODEL`: 사용할 Diffusers 모델 ID
  - `HOONVERSE_IMAGE_API_KEY`: 필수 · Bearer 인증 키 (미설정 시 생성 요청은 차단됨)

요청 예시:

```json
{
  "prompt": "따뜻한 봄날의 작은 시계탑, 밝은 2D 애니메이션 배경",
  "width": 512,
  "height": 512,
  "seed": 1234
}
```

참고 이미지가 있으면 `reference_image`에 base64 이미지 데이터를 추가합니다. 이미지 데이터는 8MB 이하로 제한됩니다.

## GitHub → Hugging Face Spaces 배포 연결

1. Hugging Face에서 **Docker Space**를 만듭니다.
2. GitHub 저장소의 Settings → Secrets and variables → Actions에 다음 값을 설정합니다.
   - Secret `HF_TOKEN`: 해당 Space에 쓰기 권한이 있는 Hugging Face 토큰
   - Variable `HF_SPACE_ID`: `계정이름/Space이름` 형식
3. `image-server/` 안의 파일이 변경되면 `.github/workflows/deploy-image-server.yml`이 이 디렉터리만 Space의 `main` 브랜치로 동기화합니다.
4. Space 설정의 Variables/Secrets에 `HOONVERSE_IMAGE_API_KEY`를 설정하면 API에 Bearer 인증이 적용됩니다.

**중요한 운영 한계**

- GitHub는 소스 코드와 배포 자동화를 담당하며 이미지 추론을 실행하는 상시 서버가 아닙니다.
- Hugging Face Spaces 무료 CPU는 절전/대기 상태가 될 수 있고, SD-Turbo도 CPU에서는 생성 시간이 길어질 수 있습니다. 무료 GPU가 항상 배정되는 것은 아닙니다.
- 안정적인 실시간 생성에는 GPU 런타임이 필요합니다. 이 저장소만으로 GPU 서버가 자동 제공되지는 않습니다.
- 브라우저에 API 키를 직접 넣지 마세요. 훈버스 본 서비스와 연결할 때는 Firebase 인증을 확인하는 서버 측 프록시를 통해 호출해야 합니다.
- 이 프로토타입은 서버 프로세스 내부의 간단한 IP별 요청 제한을 사용합니다. 다중 인스턴스 운영 전에는 공유형 rate limit과 큐를 추가해야 합니다.
