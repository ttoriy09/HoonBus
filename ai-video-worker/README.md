# HOONVERSE Wan2.2 GPU Runner

This process polls Firestore; it does not expose an HTTP server and does not create a public tunnel.

## Runtime requirements

- Python 3.10/3.11 recommended.
- NVIDIA CUDA GPU.
- Wan2.2 official TI2V-5B model files.
- The official Wan2.2 README states the 720p TI2V-5B single-GPU path needs at least 24 GB VRAM. A smaller free GPU may fail with CUDA OOM. The Colab notebook stops early if detected VRAM is below 24 GiB.
- One runner process per GPU runtime. The runner processes one generation at a time.

## Install in Colab

Use `notebooks/hoonverse-wan22-video-worker.ipynb`. It clones the official Wan2.2 repository and this project branch, installs dependencies, downloads `Wan-AI/Wan2.2-TI2V-5B`, checks GPU VRAM, reads credentials from Colab Secrets and starts the queue runner.

## Required Colab Secrets

- `FIREBASE_SERVICE_ACCOUNT_JSON`: JSON contents of a dedicated Firebase service account with only the Firestore read/write permissions required for `aiVideoJobs`.
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET`: private bucket name, normally `hoonverse-ai-video`.

Do not paste these values into ChatGPT, notebook source, GitHub, or public logs. Never use a broad project Owner key for this worker. The R2 bucket must remain private.

## Job behavior

- Reads `aiVideoJobs` where `status == queued`.
- Uses a Firestore transaction to claim one job as `processing`.
- Reads an optional input image from private R2.
- Runs official `Wan2.2/generate.py --task ti2v-5B`; without `--image` it performs text-to-video, with `--image` it performs image-to-video.
- Uploads output to `ai-video-output/{uid}/{jobId}.mp4` in private R2.
- Writes `completed`, `outputKey`, and progress to Firestore.
- The Cloudflare Worker issues 15-minute signed preview links to the owner. It serves a permanent public route only after the matching work/short document is approved in Firestore.

A Colab session ending stops the runner, not the Firestore queue. When a compatible GPU runtime is started again, the runner resumes queued jobs. An interrupted job older than two hours is recovered at startup, subject to its retry limit.
