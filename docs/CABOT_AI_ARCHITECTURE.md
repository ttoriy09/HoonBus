# CABOT AI 자체 모델 서버 설계서

- 프로젝트: HOONVERSE / CABOT AI
- 문서 상태: 승인된 초기 설계, 구현 전 검토 기준
- 작업 브랜치: `feature/cabot-ai-server`
- 목표: 브라우저 내 소형 모델 실행에 묶여 있는 기존 캐봇 AI를 독립 추론 서버 기반으로 단계적으로 전환한다.

## 1. 현재 코드베이스 확인 결과

현재 `src/app/chatbot/page.tsx`는 `@mlc-ai/web-llm`으로 브라우저의 WebGPU에서 `Qwen3-0.6B-q4f16_1-MLC`를 직접 실행한다. 대화 기록은 `localStorage`의 `caebot-conversations-v2`에 저장된다. 따라서 현재 구현은 서버형 7B~14B 모델이 아니며, 브라우저 기기 성능과 WebGPU 지원에 의존한다.

기존 UI와 창작 특화 시스템 지침, PDF/텍스트 첨부 흐름은 보존하고 모델 실행부와 대화 저장부를 단계적으로 분리한다.

## 2. 승인된 모델 전략

### 주력 후보
- `Qwen/Qwen3-14B-GGUF`
- 14.8B parameters, Apache-2.0 모델 카드 표기
- Q4_K_M 양자화부터 시험 (공식 GGUF 파일 약 9 GB)
- 기본 컨텍스트는 2,048 토큰부터 시작하고 측정 결과에 따라 조정

### 검증/대체 후보
- `Qwen/Qwen3-8B-GGUF`
- Q4_K_M 양자화 (공식 GGUF 파일 약 5.03 GB)
- T4 등 VRAM이 제한된 런타임에서 우선 구동 검증

모델 가중치의 크기만으로 VRAM 적합성을 단정하지 않는다. KV cache, CUDA context, 계산 버퍼, 런타임 오버헤드가 추가로 필요하다. GPU 종류와 메모리는 Colab에서 매 세션 실제 감지한다. 14B가 할당된 GPU에서 로드되지 않으면 8B로 전환하며, 무한 재시도하지 않는다.

모델 카드와 GGUF 파일, 라이선스는 실제 다운로드 시점에 다시 확인한다. Apache-2.0 표기는 모델 가중치 저장소의 라이선스 정보에 근거하며, 주변 코드·데이터의 라이선스까지 자동으로 보장하지 않는다.

## 3. 권장 구성

| 계층 | 초기 기술 | 책임 |
|---|---|---|
| 사용자 인터페이스 | 기존 Next.js 캐봇 화면 | 대화 UI, 첨부 자료, 상태 표시 |
| 인증/게이트웨이 | Firebase Auth + Callable Function (`cabotServerStatus`, `cabotChat`) | ID 토큰 검증, 요청량 제한, 모델 서버 호출 |
| 추론 API | Python + FastAPI | 모델 요청 검증, 추론, 응답 정규화 |
| 추론 엔진 | llama.cpp / llama-cpp-python | GGUF 모델 실행 |
| 모델 | Qwen3-14B Q4_K_M, 대체 Qwen3-8B Q4_K_M | 한국어 대화와 도구 호출의 기반 |
| 대화 저장 | Firestore | 사용자별 대화 메타데이터와 메시지 저장 |
| 장기 기억 | 별도 메모리 검색 계층 | 사용자가 허용한 정보만 저장·검색 |

브라우저에 추론 서버의 비밀 키를 넣지 않는다. 브라우저는 Firebase 인증을 거쳐 게이트웨이에 요청하고, 게이트웨이만 서버 간 비밀 키로 추론 API를 호출한다. Colab 노트북에는 서비스 운영용 비밀 키나 서비스 계정 JSON을 저장하지 않는다.

## 4. 요청 흐름

1. 사용자가 Firebase Auth로 로그인한다.
2. 캐봇 UI가 Firebase ID 토큰과 최근 대화 문맥을 게이트웨이에 전달한다.
3. 게이트웨이가 토큰, 사용자 권한, 요청 길이 및 사용량을 검증한다.
4. 게이트웨이가 추론 서버에 서버 간 인증으로 요청한다.
5. 추론 서버가 대화 completion을 생성한다.
6. 게이트웨이가 결과를 정규화하고 Firestore 저장 정책에 따라 기록한다.
7. UI가 답변을 표시한다.

초기 단계는 비스트리밍 응답으로 구현한다. 안정성·인증·비용 제한을 검증한 뒤 스트리밍을 별도 단계로 추가한다.

## 5. Colab의 역할과 한계

Colab은 모델 다운로드, GPU/VRAM 진단, 양자화 모델 로딩, 한국어 프롬프트 벤치마크, API 호환성 확인을 위한 개발·실험 환경으로 유지한다.

Colab 무료 런타임은 GPU 종류와 사용량이 보장되지 않고 세션이 종료될 수 있다. Google은 무료 Colab을 대화형 노트북 사용에 우선하며, 관리형 런타임을 상시 웹 서비스 백엔드처럼 사용하는 형태는 종료될 수 있다고 안내한다. 따라서 Colab을 상시 서비스의 유일한 추론 서버로 간주하지 않는다.

실험 노트북은 기본적으로 localhost에서만 API를 시험하며 공개 터널을 자동 생성하지 않는다. 상시 운영 단계에서는 별도 지속형 GPU/CPU 호스트를 선택하고, Colab 종료가 훈버스 전체 기능을 중단시키지 않도록 한다.

## 6. Colab 실험 절차

1. 런타임 GPU, VRAM, RAM, CUDA 상태 기록
2. Qwen3-8B Q4_K_M을 먼저 다운로드하고 로딩
3. 짧은 한국어 대화와 긴 문맥 테스트
4. 같은 프롬프트를 Qwen3-14B Q4_K_M으로 실행
5. 로딩 성공 여부, peak VRAM, 첫 토큰 지연, 생성 속도, 오류를 기록
6. 도구 호출 형식(JSON)을 반환하는지 별도 평가
7. T4 16GB에서 실패하면 더 작은 컨텍스트/부분 GPU 오프로딩을 시험하고, 여전히 실패하면 8B를 기준 모델로 채택

테스트 프롬프트는 창작 기획, 한국어 요약, 대화 문맥 유지, 안전한 거절, 구조화된 JSON 응답으로 구성한다. 모델의 실제 품질은 벤치마크 점수 하나가 아니라 동일한 테스트 세트와 실제 응답을 비교해 결정한다.

## 7. 보안 및 미성년자 보호

- 인증되지 않은 요청 차단
- 사용자별 요청량과 출력 토큰 제한
- 프롬프트/첨부 파일 크기 제한
- 비밀 키와 서비스 계정 정보의 클라이언트 노출 금지
- 대화 로그에 인증 토큰이나 비밀 값 기록 금지
- 미성년자에게 연령에 적합한 응답과 안전 필터 적용
- 도구 호출은 허용 목록 기반으로만 실행
- 모델이 생성한 텍스트를 운영 명령이나 임의 코드로 실행하지 않음
- 대화 기록과 장기 기억은 별도 동의·삭제 정책 적용

## 8. 단계별 완료 기준

### Phase A — 설계 및 추론 실험
- [x] 현재 캐봇의 0.6B 브라우저 실행 구조 확인
- [x] 14B 주력 / 8B 대체 전략 정의
- [ ] Colab GPU 벤치마크 실행
- [ ] GGUF 모델 로딩과 한국어 품질 기록

### Phase B — 서버 API
- [ ] FastAPI 추론 API 구현
- [ ] 서버 간 인증, 입력 검증, 요청 제한
- [ ] /healthz 및 /v1/chat/completions 테스트

### Phase C — 훈버스 통합
- [ ] Firebase 게이트웨이 구현
- [ ] 캐봇 UI의 모델 호출부 교체
- [ ] 대화 저장과 사용자별 접근 제어

### Phase D — 운영 준비
- [ ] 지속형 추론 호스트 선정
- [ ] 장애 격리 및 서버 상태 표시
- [ ] 부하·보안·안전성 테스트
- [ ] 배포 승인 후 운영 환경 연결

## 9. 참고 자료

- Qwen3-14B: https://huggingface.co/Qwen/Qwen3-14B
- Qwen3-14B-GGUF: https://huggingface.co/Qwen/Qwen3-14B-GGUF
- Qwen3-8B-GGUF: https://huggingface.co/Qwen/Qwen3-8B-GGUF
- llama.cpp server: https://github.com/ggml-org/llama.cpp/tree/master/tools/server
- Google Colab FAQ: https://research.google.com/colaboratory/faq.html


## 10. UI 연결 구현 상태 (2026-12-31)

기존 `src/app/chatbot/page.tsx`의 대화 UI와 브라우저 WebLLM 모델 호출부를 Firebase Callable Functions 기반으로 전환했다.

- `cabotServerStatus`: 로그인 여부를 확인한 뒤 추론 서버의 `/healthz` 상태를 반환
- `cabotChat`: 로그인 사용자 요청 검증, 메시지 개수/길이 제한, 사용자별 분당 요청 제한 후 추론 서버에 전달
- 추론 서버 URL과 Bearer 토큰은 Firebase Functions Secret으로만 읽으며 브라우저 번들에 포함하지 않음
- 대화 기록은 기존 브라우저 로컬 저장 방식을 유지
- UI 연결 상태 및 서버 오류를 화면에 표시
- GitHub Actions에 Firebase Functions TypeScript 컴파일 검사를 추가

### 실제 연결에 필요한 운영 설정

배포 전에 추론 서버를 HTTPS로 실행할 수 있는 호스트에 올리고, 다음 Firebase Functions Secret을 안전한 비공개 입력창에서 설정해야 한다.

- `CABOT_INFERENCE_URL`: 추론 서버의 HTTPS 기본 주소 (끝에 슬래시 없이)
- `CABOT_API_TOKEN`: 추론 서버의 `CABOT_API_TOKEN`과 일치하는 강한 무작위 비밀 값

그 다음 Functions를 배포해야 한다. 이 두 값은 Git 저장소, 채팅 메시지, 브라우저 환경변수에 커밋하지 않는다. Colab의 localhost 주소만으로는 Firebase 게이트웨이에서 접근할 수 없으며, 공개 터널을 무인 자동 생성하는 구성은 포함하지 않았다.

현재 UI와 게이트웨이 코드의 연결은 구현됐지만, 실제 추론 서버 주소/비밀 값과 실행 중인 GGUF 모델이 없으므로 실시간 대화 성공은 아직 확인되지 않았다.
