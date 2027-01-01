import base64
import io
import os
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Optional

import torch
from diffusers import AutoPipelineForImage2Image, AutoPipelineForText2Image
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

MODEL_ID = os.getenv("HOONVERSE_IMAGE_MODEL", "stabilityai/sd-turbo")
API_KEY = os.getenv("HOONVERSE_IMAGE_API_KEY", "")
DEVICE = "cpu" if os.getenv("HOONVERSE_FORCE_CPU", "1") == "1" else ("cuda" if torch.cuda.is_available() else "cpu")
DTYPE = torch.float16 if DEVICE == "cuda" else torch.float32

app = FastAPI(title="HOONVERSE Image Server", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://hooniverse-6dc53-22025.web.app",
        "https://hooniverse-6dc53.web.app",
        "http://localhost:3000",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)

_text_pipeline = None
_image_pipeline = None
_pipeline_lock = Lock()
_rate_lock = Lock()
_requests = defaultdict(deque)


class GenerateRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=1200)
    reference_image: Optional[str] = Field(default=None, max_length=12_000_000)
    width: int = Field(default=512, ge=256, le=768)
    height: int = Field(default=512, ge=256, le=768)
    seed: Optional[int] = Field(default=None, ge=0, le=2**31 - 1)


def check_rate_limit(ip: str) -> None:
    now = time.time()
    with _rate_lock:
        queue = _requests[ip]
        while queue and now - queue[0] > 60:
            queue.popleft()
        if len(queue) >= 2:
            raise HTTPException(status_code=429, detail="분당 생성 요청은 2회까지 가능합니다.")
        queue.append(now)


def get_pipeline(with_reference: bool):
    global _text_pipeline, _image_pipeline
    with _pipeline_lock:
        if with_reference:
            if _image_pipeline is None:
                _image_pipeline = AutoPipelineForImage2Image.from_pretrained(
                    MODEL_ID, torch_dtype=DTYPE
                )
                _image_pipeline.to(DEVICE)
            return _image_pipeline
        if _text_pipeline is None:
            _text_pipeline = AutoPipelineForText2Image.from_pretrained(
                MODEL_ID, torch_dtype=DTYPE
            )
            _text_pipeline.to(DEVICE)
        return _text_pipeline


def decode_reference(value: str) -> Image.Image:
    if "," in value and value.startswith("data:"):
        value = value.split(",", 1)[1]
    try:
        raw = base64.b64decode(value, validate=True)
        if len(raw) > 8 * 1024 * 1024:
            raise ValueError("too-large")
        image = Image.open(io.BytesIO(raw)).convert("RGB")
        return ImageOps.fit(image, (512, 512), method=Image.Resampling.LANCZOS)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="참고 이미지 데이터를 읽을 수 없습니다.") from exc


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_ID, "device": DEVICE}


@app.post("/generate")
def generate(payload: GenerateRequest, request: Request, authorization: Optional[str] = Header(default=None)):
    client_host = request.client.host if request.client else ""
    is_loopback = client_host in ("127.0.0.1", "::1", "localhost")
    if not is_loopback:
        if not API_KEY:
            raise HTTPException(status_code=503, detail="원격 요청은 비활성화되어 있습니다.")
        if authorization != f"Bearer {API_KEY}":
            raise HTTPException(status_code=401, detail="인증이 필요합니다.")
    client_ip = "local-pc" if is_loopback else request.headers.get("x-forwarded-for", client_host or "unknown").split(",")[0].strip()
    check_rate_limit(client_ip)

    prompt = payload.prompt.strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="프롬프트를 입력해 주세요.")

    try:
        has_reference = bool(payload.reference_image)
        pipeline = get_pipeline(has_reference)
        generator = None
        if payload.seed is not None:
            generator = torch.Generator(device=DEVICE).manual_seed(payload.seed)

        kwargs = {
            "prompt": prompt,
            "width": payload.width,
            "height": payload.height,
            "num_inference_steps": 1,
            "guidance_scale": 0.0,
        }
        if generator is not None:
            kwargs["generator"] = generator
        if has_reference:
            kwargs["image"] = decode_reference(payload.reference_image)
            kwargs["strength"] = 0.55

        with torch.inference_mode():
            result = pipeline(**kwargs).images[0]
        buffer = io.BytesIO()
        result.save(buffer, format="PNG", optimize=True)
        encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
        return {"image": encoded, "mime_type": "image/png", "model": MODEL_ID}
    except HTTPException:
        raise
    except Exception as exc:
        print(f"generation failed: {type(exc).__name__}: {exc}")
        raise HTTPException(status_code=503, detail="이미지 생성 서버가 현재 요청을 처리하지 못했습니다.") from exc
