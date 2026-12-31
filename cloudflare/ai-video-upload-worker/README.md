# Cloudflare R2 upload and media Worker

This Worker is a small, free-tier-friendly media gateway. It does not run AI inference.

## Configure

1. Create a private R2 Standard bucket named `hoonverse-ai-video` (or update `bucket_name` in `wrangler.toml`). **Do not enable public bucket access or attach a public R2 domain.**
2. From this directory, run `npm install`.
3. Set the Firebase Web API key in `wrangler.toml` as `FIREBASE_WEB_API_KEY`. This is a public Firebase client key, not an Admin credential.
4. Set the HMAC signing secret privately:
   `npx wrangler secret put DOWNLOAD_SIGNING_SECRET`
   Use a long random value and never commit it.
5. Deploy with `npx wrangler deploy`.
6. Set the deployed Worker base URL as the private Hosting build variable `NEXT_PUBLIC_AI_VIDEO_UPLOAD_URL` (no trailing slash).
7. Store the R2 account ID, access key ID, secret access key and bucket name only in Colab Secrets for the GPU runner.

The Worker validates Firebase ID-token signature, issuer and audience before accepting input images. It signs short-lived preview URLs for the owning user. Public video routes query Firestore and stream the private R2 object only after the corresponding work is approved and published (or the short is approved).

## API

- `GET /healthz`: health check.
- `POST /uploads`: Bearer Firebase ID token, raw request body, and one of `image/jpeg`, `image/png`, or `image/webp`; maximum 10 MiB. Returns an R2 object key under `ai-video-input/{uid}/...`.
- `POST /download-url`: Bearer Firebase ID token and JSON `{ "key": "ai-video-output/{uid}/{jobId}.mp4" }`. Returns a 15-minute signed preview URL for the caller's own output.
- `GET /outputs/{uid}/{jobId}.mp4?expires=...&sig=...`: private, short-lived preview.
- `GET /public/works/{workId}`: streams only if Firestore says `published=true`, `visibility=public`, and `moderationStatus=approved`.
- `GET /public/shorts/{shortId}`: streams only if Firestore says `moderationStatus=approved`.

## Cost and privacy guardrails

R2 Standard currently includes 10 GB-month storage, 1 million Class A requests and 10 million Class B requests per month, with internet egress free. Usage beyond included allowances can incur charges. Keep the bucket private, monitor usage, and do not enable paid add-ons. The free allowance is finite, not unlimited. Confirm current account/payment requirements and set spending alerts/limits before use.
