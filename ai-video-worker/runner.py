"""Firestore-polled Wan2.2 worker. Run one process per GPU runtime; no public tunnel is required."""
from __future__ import annotations

import json
import logging
import os
import shutil
import subprocess
import tempfile
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import boto3
import firebase_admin
from firebase_admin import credentials, firestore
from google.cloud.firestore_v1 import transactional

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("hoonverse-ai-video")

PROJECT_ID = os.environ["FIREBASE_PROJECT_ID"]
SERVICE_ACCOUNT_JSON = os.environ["FIREBASE_SERVICE_ACCOUNT_JSON"]
R2_ACCOUNT_ID = os.environ["R2_ACCOUNT_ID"]
R2_ACCESS_KEY_ID = os.environ["R2_ACCESS_KEY_ID"]
R2_SECRET_ACCESS_KEY = os.environ["R2_SECRET_ACCESS_KEY"]
R2_BUCKET = os.environ["R2_BUCKET"]
WAN_REPO_DIR = Path(os.getenv("WAN_REPO_DIR", "/content/Wan2.2"))
WAN_MODEL_DIR = Path(os.getenv("WAN_MODEL_DIR", "/content/Wan2.2-TI2V-5B"))
POLL_SECONDS = max(5, int(os.getenv("POLL_SECONDS", "15")))
MAX_ATTEMPTS = 2
MAX_PROMPT_CHARS = 1200
WORKER_ID = os.getenv("WORKER_ID", f"colab-{uuid.uuid4().hex[:8]}")

if not firebase_admin._apps:
    service_account = json.loads(SERVICE_ACCOUNT_JSON)
    firebase_admin.initialize_app(credentials.Certificate(service_account), {"projectId": PROJECT_ID})
db = firestore.client()
r2 = boto3.client(
    "s3",
    endpoint_url=f"https://{R2_ACCOUNT_ID}.r2.cloudflarestorage.com",
    aws_access_key_id=R2_ACCESS_KEY_ID,
    aws_secret_access_key=R2_SECRET_ACCESS_KEY,
    region_name="auto",
)

def update_job(ref, **fields: Any) -> None:
    fields["updatedAt"] = firestore.SERVER_TIMESTAMP
    ref.update(fields)

@transactional
def release_slot_transaction(transaction, job_ref):
    snapshot = job_ref.get(transaction=transaction)
    if not snapshot.exists:
        return False
    data = snapshot.to_dict() or {}
    if data.get("activeCountReleased") is True or data.get("status") not in {"completed", "failed", "cancelled"}:
        return False
    owner_uid = data.get("ownerUid")
    if not isinstance(owner_uid, str) or not owner_uid:
        return False
    usage_ref = db.collection("aiVideoUsage").document(owner_uid)
    usage_snapshot = usage_ref.get(transaction=transaction)
    usage = usage_snapshot.to_dict() if usage_snapshot.exists else {}
    active_count = max(0, int((usage or {}).get("activeJobs", 0)) - 1)
    transaction.set(usage_ref, {"activeJobs": active_count, "updatedAt": firestore.SERVER_TIMESTAMP}, merge=True)
    transaction.update(job_ref, {"activeCountReleased": True, "updatedAt": firestore.SERVER_TIMESTAMP})
    return True

def release_active_slot(job_ref) -> None:
    release_slot_transaction(db.transaction(), job_ref)

@transactional
def claim_job(transaction, ref):
    snapshot = ref.get(transaction=transaction)
    if not snapshot.exists:
        return None
    data = snapshot.to_dict() or {}
    if data.get("status") != "queued":
        return None
    attempts = int(data.get("attemptCount", 0)) + 1
    transaction.update(ref, {
        "status": "processing",
        "progress": 5,
        "workerId": WORKER_ID,
        "attemptCount": attempts,
        "startedAt": firestore.SERVER_TIMESTAMP,
        "updatedAt": firestore.SERVER_TIMESTAMP,
        "errorCode": None,
    })
    return {**data, "attemptCount": attempts}

def find_next_job():
    # Single-field status index only; sort a small batch locally to avoid a composite index.
    docs = list(db.collection("aiVideoJobs").where("status", "==", "queued").limit(20).stream())
    docs.sort(key=lambda snap: (snap.to_dict() or {}).get("createdAt").timestamp()
              if (snap.to_dict() or {}).get("createdAt") else 0)
    for snap in docs:
        ref = db.collection("aiVideoJobs").document(snap.id)
        transaction = db.transaction()
        claimed = claim_job(transaction, ref)
        if claimed is not None:
            return ref, claimed
    return None, None

def recover_interrupted_jobs() -> None:
    # Only called once at process startup. A long-running generation is never reset by this loop.
    cutoff = datetime.now(timezone.utc) - timedelta(hours=2)
    for snap in db.collection("aiVideoJobs").where("status", "==", "processing").limit(50).stream():
        data = snap.to_dict() or {}
        started = data.get("startedAt")
        if not started or started.replace(tzinfo=timezone.utc) > cutoff:
            continue
        ref = db.collection("aiVideoJobs").document(snap.id)
        attempts = int(data.get("attemptCount", 0))
        if attempts < MAX_ATTEMPTS:
            update_job(ref, status="queued", progress=0, workerId=None, errorCode="worker_interrupted")
        else:
            update_job(ref, status="failed", progress=0, workerId=None, errorCode="worker_interrupted")
            release_active_slot(ref)

def run_generation(job: dict[str, Any], job_id: str, work_dir: Path) -> Path:
    prompt = str(job.get("prompt", "")).strip()
    if not prompt or len(prompt) > MAX_PROMPT_CHARS:
        raise ValueError("invalid_prompt")
    if job.get("model") != "Wan2.2-TI2V-5B":
        raise ValueError("unsupported_model")
    if not WAN_REPO_DIR.joinpath("generate.py").exists():
        raise RuntimeError("wan_repository_missing")
    if not WAN_MODEL_DIR.exists():
        raise RuntimeError("wan_model_missing")

    output_file = work_dir / f"{job_id}.mp4"
    command = [
        "python", str(WAN_REPO_DIR / "generate.py"),
        "--task", "ti2v-5B",
        "--size", os.getenv("WAN_VIDEO_SIZE", "1280*704"),
        "--ckpt_dir", str(WAN_MODEL_DIR),
        "--offload_model", "True",
        "--convert_model_dtype",
        "--t5_cpu",
        "--frame_num", os.getenv("WAN_FRAME_NUM", "49"),
        "--sample_steps", os.getenv("WAN_SAMPLE_STEPS", "20"),
        "--prompt", prompt,
        "--save_file", str(output_file),
    ]

    image_key = job.get("inputImageKey")
    if job.get("mode") == "image-to-video":
        if not isinstance(image_key, str) or not image_key.startswith("ai-video-input/"):
            raise ValueError("invalid_input_image_key")
        image_path = work_dir / "input-image"
        response = r2.get_object(Bucket=R2_BUCKET, Key=image_key)
        with image_path.open("wb") as target:
            shutil.copyfileobj(response["Body"], target)
        command.extend(["--image", str(image_path)])
    elif job.get("mode") != "text-to-video":
        raise ValueError("invalid_generation_mode")

    log.info("Starting job %s (%s)", job_id, job.get("mode"))
    completed = subprocess.run(
        command,
        cwd=str(WAN_REPO_DIR),
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        timeout=int(os.getenv("GENERATION_TIMEOUT_SECONDS", "5400")),
        check=False,
    )
    if completed.returncode != 0:
        tail = completed.stdout[-4000:]
        log.error("Wan generation failed for %s: %s", job_id, tail)
        if "out of memory" in tail.lower() or "cuda oom" in tail.lower():
            raise RuntimeError("gpu_out_of_memory")
        raise RuntimeError("wan_generation_failed")
    if not output_file.exists() or output_file.stat().st_size < 1024:
        raise RuntimeError("empty_generation_output")
    return output_file

def delete_input_image(job: dict[str, Any]) -> None:
    key = job.get("inputImageKey")
    owner_uid = job.get("ownerUid")
    if isinstance(key, str) and isinstance(owner_uid, str) and key.startswith(f"ai-video-input/{owner_uid}/"):
        try:
            r2.delete_object(Bucket=R2_BUCKET, Key=key)
        except Exception:
            log.exception("Could not remove input image object")

def process_job(ref, job: dict[str, Any]) -> None:
    job_id = ref.id
    with tempfile.TemporaryDirectory(prefix=f"hoonverse-{job_id}-") as temp:
        work_dir = Path(temp)
        try:
            update_job(ref, progress=15)
            output_file = run_generation(job, job_id, work_dir)
            update_job(ref, progress=90)
            output_key = f"ai-video-output/{job['ownerUid']}/{job_id}.mp4"
            r2.upload_file(
                str(output_file), R2_BUCKET, output_key,
                ExtraArgs={"ContentType": "video/mp4", "CacheControl": "private, no-store"},
            )
            update_job(
                ref,
                status="completed",
                progress=100,
                outputKey=output_key,
                outputUrl=None,
                completedAt=firestore.SERVER_TIMESTAMP,
                workerId=WORKER_ID,
                errorCode=None,
                publishState="private",
            )
            log.info("Completed job %s", job_id)
            try:
                release_active_slot(ref)
                delete_input_image(job)
            except Exception:
                log.exception("Could not release active job slot for %s", job_id)
        except subprocess.TimeoutExpired:
            update_job(ref, status="failed", progress=0, errorCode="generation_timeout", workerId=WORKER_ID)
            try:
                release_active_slot(ref)
                delete_input_image(job)
            except Exception:
                log.exception("Could not release active job slot for %s", job_id)
        except Exception as error:
            code = str(error)[:80] or "generation_failed"
            attempts = int(job.get("attemptCount", 1))
            if attempts < MAX_ATTEMPTS and code in {"worker_interrupted", "network_error", "r2_upload_failed"}:
                update_job(ref, status="queued", progress=0, errorCode=code, workerId=None)
            else:
                update_job(ref, status="failed", progress=0, errorCode=code, workerId=WORKER_ID)
                try:
                    release_active_slot(ref)
                    delete_input_image(job)
                except Exception:
                    log.exception("Could not release active job slot for %s", job_id)
            log.exception("Job %s failed (%s)", job_id, code)

def main() -> None:
    log.info("HOONVERSE Wan2.2 worker online: %s", WORKER_ID)
    recover_interrupted_jobs()
    while True:
        try:
            ref, job = find_next_job()
            if ref is None:
                time.sleep(POLL_SECONDS)
                continue
            process_job(ref, job)
        except KeyboardInterrupt:
            log.info("Worker stopped by user")
            return
        except Exception:
            log.exception("Worker polling error")
            time.sleep(POLL_SECONDS)

if __name__ == "__main__":
    main()
