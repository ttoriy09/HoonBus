# Cloudflare R2 upload Worker

This Worker receives only authenticated image uploads for Wan2.2 Image-to-Video input. It does not run AI inference.

## Configure

1. Create an R2 Standard bucket named `hoonverse-ai-video` (or change `bucket_name` in `wrangler.toml`).
2. From this directory, install dependencies with `npm install`.
3. Deploy with `npx wrangler deploy`.
4. Copy the deployed Worker URL into the private Hosting build environment as `NEXT_PUBLIC_AI_VIDEO_UPLOAD_URL` (include no trailing slash).
5. Keep the bucket private. The GPU worker reads/writes objects through its own R2 S3 credentials; do not publish input images.
6. Use the Firebase project ID and allowed origin in `wrangler.toml`. The Worker validates Firebase ID-token signature, issuer and audience before accepting an upload.

## API

- `GET /healthz`: health check.
- `POST /uploads`: Bearer Firebase ID token, raw request body, and one of `image/jpeg`, `image/png`, or `image/webp`; maximum 10 MiB. Returns `{ "key": "ai-video-input/{uid}/{uuid}.jpg" }`.

No Firebase Admin key or R2 secret is included in browser code. Do not commit secrets. R2 access keys are stored only in the private Colab Secrets panel for the GPU worker.

## Cost guardrails

R2 free allowance currently includes 10 GB-month Standard storage, 1 million Class A operations and 10 million Class B operations per month; internet egress is free. Usage beyond the included allowance may incur charges. Keep the bucket Standard, monitor usage, and do not enable paid add-ons. If a no-billing-account guarantee is mandatory, verify current Cloudflare account and payment requirements before creating the bucket; this repository cannot guarantee third-party account eligibility.
