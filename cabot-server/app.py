import hmac
import logging
import os
import threading
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("cabot-server")

MODEL_PATH = os.getenv("CABOT_MODEL_PATH", "")
MODEL_NAME = os.getenv("CABOT_MODEL_NAME", "Qwen3-14B-Q4_K_M")
API_TOKEN = os.getenv("CABOT_API_TOKEN", "")
N_CTX = int(os.getenv("CABOT_N_CTX", "2048"))
N_GPU_LAYERS = int(os.getenv("CABOT_N_GPU_LAYERS", "-1"))
MAX_INPUT_CHARS = int(os.getenv("CABOT_MAX_INPUT_CHARS", "20000"))

engine = None
inference_lock = threading.Lock()


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1, max_length=12000)


class ChatCompletionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    model: str | None = None
    messages: list[ChatMessage] = Field(min_length=1, max_length=24)
    temperature: float = Field(default=0.6, ge=0.0, le=1.2)
    max_tokens: int = Field(default=512, ge=1, le=1024)


@asynccontextmanager
async def lifespan(_: FastAPI):
    global engine
    if not API_TOKEN:
        raise RuntimeError("CABOT_API_TOKEN must be configured before startup.")
    if not MODEL_PATH or not os.path.isfile(MODEL_PATH):
        raise RuntimeError("CABOT_MODEL_PATH must point to an existing GGUF file.")
    from llama_cpp import Llama

    logger.info("Loading model %s", MODEL_NAME)
    engine = Llama(
        model_path=MODEL_PATH,
        n_ctx=N_CTX,
        n_gpu_layers=N_GPU_LAYERS,
        verbose=False,
    )
    logger.info("Model ready: %s", MODEL_NAME)
    yield
    if engine is not None:
        engine.close()
        engine = None


app = FastAPI(
    title="HOONVERSE CABOT AI Inference API",
    version="0.1.0",
    lifespan=lifespan,
)


def require_service_token(authorization: str | None = Header(default=None)) -> None:
    expected = f"Bearer {API_TOKEN}"
    if not API_TOKEN or not authorization or not hmac.compare_digest(authorization, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized",
            headers={"WWW-Authenticate": "Bearer"},
        )


@app.get("/healthz")
def healthz():
    return {
        "status": "ok" if engine is not None else "loading",
        "model": MODEL_NAME,
        "ready": engine is not None,
    }


@app.post("/v1/chat/completions", dependencies=[Depends(require_service_token)])
def chat_completions(request: ChatCompletionRequest):
    if engine is None:
        raise HTTPException(status_code=503, detail="Model is not ready.")

    total_chars = sum(len(message.content) for message in request.messages)
    if total_chars > MAX_INPUT_CHARS:
        raise HTTPException(status_code=413, detail="Input is too large.")

    try:
        # Keep the initial worker single-flight to avoid concurrent GPU memory spikes.
        with inference_lock:
            result = engine.create_chat_completion(
                messages=[message.model_dump() for message in request.messages],
                temperature=request.temperature,
                max_tokens=request.max_tokens,
            )
        return result
    except Exception as exc:
        logger.exception("Inference failed (%s)", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Inference temporarily unavailable.") from exc
