# HoonBus architecture

HoonBus (HOONIVERSE) is a creator-focused streaming platform for comics, animation, films, music, and live broadcasts.

## Initial architecture

- **Frontend:** responsive web app; preserve the supplied HTML design as the UI reference when it is added to this repository.
- **API:** Cloudflare Worker in `backend/src/index.js`.
- **Database:** Cloudflare D1 (SQLite), schema in `database/schema.sql`.
- **Media storage:** object storage such as Cloudflare R2. Store object keys in D1, not large media files.
- **Playback:** use a video delivery/transcoding service or an HLS pipeline. A file upload alone does not provide production-grade streaming.
- **Live:** integrate a real WebRTC/RTMP ingest and HLS/WebRTC playback provider. A looping local video is only a UI prototype, not a live service.

## Data model

- `users`: account identity and password hash.
- `channels`: public creator profile.
- `videos`: metadata, publication state, visibility, and media object keys.
- `comments`, `video_likes`, `subscriptions`: community interactions.
- `playlists`, `playlist_videos`, `watch_history`: viewer library.
- `live_streams`, `live_messages`: live sessions and chat.
- `reports`: moderation and safety reports.

## Security requirements before public launch

1. Use a proven authentication/session implementation; never store plaintext passwords.
2. Enforce ownership and role checks on every write endpoint.
3. Validate uploads by size, actual media type, duration, and allowed formats; scan or process uploads before publication.
4. Use short-lived signed upload/playback URLs where supported.
5. Rate-limit comments, login attempts, uploads, and live chat.
6. Provide reporting, blocking/moderation, privacy controls, and account deletion.
7. Keep secrets and real database identifiers out of committed source files.

## Current implementation boundary

The first API scaffold is deliberately read-only. Authentication, upload authorization, comments, likes, subscriptions, and live chat must not be enabled until their security checks and storage integrations are implemented and tested.
