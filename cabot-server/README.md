# CABOT AI Inference Server

초기 개발용 FastAPI 추론 API입니다. GGUF 모델을 `llama-cpp-python`으로 실행하며, 서버 간 Bearer 토큰으로 요청을 보호합니다.

## Environment

- `CABOT_MODEL_PATH`: GGUF 파일의 절대 경로
- `CABOT_MODEL_NAME`: 상태/응답에 표시할 모델명
- `CABOT_API_TOKEN`: 긴 무작위 서버 간 비밀 값. 저장소나 브라우저에 넣지 않습니다.
- `CABOT_N_CTX`: 기본 2048
- `CABOT_N_GPU_LAYERS`: 기본 -1 (GPU 전체 오프로딩 시도; 환경에 맞게 조정)

## Local development

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export CABOT_MODEL_PATH=/absolute/path/to/model.gguf
export CABOT_MODEL_NAME=Qwen3-14B-Q4_K_M
export CABOT_API_TOKEN='set-a-long-random-secret-in-your-private-environment'
export CABOT_N_CTX=2048
uvicorn app:app --host 127.0.0.1 --port 8000
```

Check `GET /healthz`. Send authenticated JSON to `POST /v1/chat/completions`.

This service is an inference worker, not a public browser API. In production, keep it behind a trusted gateway. The browser must never receive `CABOT_API_TOKEN`; a Firebase-authenticated gateway will validate users, enforce quotas, and call this service server-to-server.

## Current limitations

- Non-streaming response only.
- No tool execution; model output cannot directly run platform actions.
- No persistence; conversation storage belongs to the application/gateway layer.
- No public deployment or Colab tunnel configuration.
- GPU compatibility and memory must be measured on the target runtime before choosing 8B or 14B as default.


## Firebase gateway connection

The CABOT browser UI calls Firebase Callable Functions named `cabotServerStatus` and `cabotChat`. The Functions gateway then calls this API server-to-server. The inference service must be reachable from Firebase over HTTPS.

Before deploying the Functions gateway, configure these Firebase Functions secrets through a trusted private terminal or deployment environment:

- `CABOT_INFERENCE_URL`: HTTPS base URL for this server, without a trailing slash.
- `CABOT_API_TOKEN`: the exact same secret value configured as this server's `CABOT_API_TOKEN`.

Use `firebase functions:secrets:set CABOT_INFERENCE_URL` and `firebase functions:secrets:set CABOT_API_TOKEN`; enter values only at the private CLI prompts. Never paste secret values into source code, GitHub commits, chat messages, or browser-visible environment variables. Deploy the Functions codebase after both secrets are configured.

A Colab `localhost` address is not reachable by Firebase. Do not treat a temporary notebook runtime as a permanent production endpoint. A real HTTPS inference host and a running GGUF model are required before the chat can return answers.
