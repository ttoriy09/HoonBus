# HOONIVERSE Firebase migration plan

## Goal

Move HOONIVERSE from the prototype's host-specific `claude.use(...)` data/auth/assets APIs and the initial Cloudflare Worker/D1 scaffold to a simpler integrated Firebase-based application, while preserving the supplied single-file HTML prototype's visual design and product behavior.

This plan is intentionally staged. The current `main` branch remains untouched; implementation work is isolated on `feature/firebase-foundation`.

## Product surface to preserve

The supplied prototype contains:
- Dark violet/cyan glass-style visual system, responsive header and floating mobile navigation.
- Intro/Q&A screen and home creative library.
- Video/animation/movie and PDF work detail, embedded YouTube playback, continue-watching.
- Creator channels, channel posts, subscriptions and demo membership tiers.
- Creator dashboard, upload form, work editing/deletion and reports.
- YouTube collaboration area.
- MUSIC ON track library and audio playback.

The migration should retain the existing Korean copy and visual hierarchy unless a change is needed for accessibility, security, or a clearly broken interaction.

## Target architecture

- **Next.js**: application UI, routing and server-side operations.
- **Firebase App Hosting**: managed hosting and GitHub-connected deployment.
- **Firebase Authentication**: account creation, sign-in, sign-out and verified identity. Never store or compare passwords in application documents.
- **Cloud Firestore**: structured application records and user activity.
- **Cloud Storage for Firebase**: images, thumbnails, PDFs, audio and original video uploads.
- **Server-only Firebase Admin SDK**: trusted moderation/admin operations and privileged writes. Admin credentials must never be included in browser bundles.
- **Video delivery/transcoding provider (later phase)**: adaptive bitrate playback and live streaming. Firebase Storage alone is object storage, not a complete streaming/transcoding pipeline.

## Firestore collection proposal

- `users/{uid}`: public profile fields and account metadata; private preferences in a separate owner-readable document if needed.
- `channels/{channelId}`: owner UID, name, description, category, avatar/banner paths and publication state.
- `channels/{channelId}/posts/{postId}`: community posts and attachment metadata.
- `videos/{videoId}`: owner UID, channel ID, title, description, category, source path or YouTube ID, thumbnail path, visibility, membership flag, duration, counters and timestamps.
- `videos/{videoId}/comments/{commentId}`: comment body, author UID and timestamps.
- `tracks/{trackId}`: owner UID, title, artist, genre, description, storage path or YouTube ID and publication state.
- `users/{uid}/subscriptions/{channelId}`: channel subscription relationship.
- `users/{uid}/reactions/{videoId}`: the user's selected reaction.
- `users/{uid}/watchHistory/{videoId}`: private resume position and last watched timestamp.
- `reports/{reportId}`: target, reporter UID, reason, status and moderation timestamps.
- `memberships/{membershipId}` or channel subcollection: demo membership state only until a compliant payment provider and adult-managed billing process are chosen.

Avoid storing a user's entire library, activity, comments and uploads in one large document. The prototype's single `u/{uid}` document pattern would create document-size and write-contention risks as the service grows.

## Storage path proposal

- `users/{uid}/avatar/{fileName}`
- `channels/{channelId}/banner/{fileName}`
- `videos/{uid}/{videoId}/source/{fileName}`
- `books/{uid}/{workId}/{fileName}.pdf`
- `tracks/{uid}/{trackId}/{fileName}`
- `thumbnails/{uid}/{contentId}/{fileName}`

Storage rules must verify authentication, ownership, content type and size. Uploads should use resumable uploads and store only the resulting object path and metadata in Firestore.

## Prototype integration findings

The supplied HTML currently depends on a non-standard host SDK:
- `claude.use('db')`
- `claude.use('user')`
- `claude.use('assets')`
- custom `/_blob/{id}` file retrieval

Those calls must be replaced with Firebase SDK operations. The current login code stores a salted SHA-256 password hash in an application document; this is not a suitable account system and must be replaced by Firebase Authentication. Existing prototype credentials should not be imported as real accounts.

The upload UI currently calls a keyword check a copyright/AI review. That is not a real AI copyright assessment. Until a real moderation workflow exists, label it as basic metadata/file validation and provide a report/review process. Membership pricing is explicitly demo-only and must not collect payment details.

## Security requirements

1. Firestore and Storage rules deny access by default.
2. Public reads are limited to published public content and public profile/channel fields.
3. Users may edit only their own profile, content and activity records.
4. Creator ownership is checked server-side for sensitive operations.
5. Admin/moderator actions require trusted custom claims; never trust a role sent by the browser.
6. Validate file type, size, ownership, path and publication state.
7. Apply rate limits and abuse controls to comments, likes, uploads and reports.
8. Keep API keys/configuration and Admin credentials out of committed secrets; use platform-managed environment/secrets.
9. Do not enable real payments or live streaming during the initial migration.

## Phased implementation

### Phase 1 — Foundation
- Add a Next.js application while preserving the prototype as a design reference.
- Add Firebase client/server initialization with environment-variable placeholders.
- Add Firestore and Storage rules that deny writes until the relevant authenticated flows are implemented.
- Add local setup instructions and a deployment checklist.

### Phase 2 — Identity and profiles
- Configure Firebase Authentication providers.
- Implement profile creation and owner-only profile updates.
- Add a migration notice; do not reuse the prototype's client-side password hashes.

### Phase 3 — Core creator features
- Implement channels, published works, comments, reactions, subscriptions, watch history, posts and MUSIC ON using structured Firestore records.
- Add creator ownership checks and moderation/report states.

### Phase 4 — Media
- Implement resumable uploads to Storage and secure metadata writes.
- Retain YouTube embeds as an available source type.
- Validate playback on mobile and desktop.

### Phase 5 — Deployment and expansion
- Connect the GitHub repository to Firebase App Hosting.
- Verify preview and production deployment.
- Add a dedicated video transcoding/delivery provider before promising large-file adaptive streaming.
- Consider live streaming only after the video delivery architecture is selected.

## Cost and deployment notes

Firebase App Hosting and Cloud Storage for Firebase may require the Blaze billing plan. Before enabling them, an adult account owner should review billing, budgets, alerts and usage limits. Keep paid features disabled until that review is complete. Free quotas do not mean unlimited free use.

## Acceptance criteria

- The original design is recognizably preserved on mobile and desktop.
- No user password is stored in Firestore.
- Public content can be read without exposing private watch history or account data.
- Users cannot edit or delete another creator's content.
- Uploads are authenticated, resumable and validated.
- No deployment or feature is described as complete until it has been built and tested.
