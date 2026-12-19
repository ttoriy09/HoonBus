# HOONIVERSE (훈버스)

크리에이터를 위한 만화, 애니메이션, 영화, 음악 창작 스트리밍 플랫폼.

## Current direction

The project is moving toward an integrated Firebase + Next.js architecture to reduce deployment and server-management complexity.

- **Next.js** — responsive web application and server-side operations
- **Firebase App Hosting** — managed hosting and GitHub-connected deployments
- **Firebase Authentication** — secure account identity; no app-stored passwords
- **Cloud Firestore** — profiles, channels, works, comments, reactions, subscriptions and activity
- **Cloud Storage for Firebase** — artwork, thumbnails, PDFs, audio and original uploads
- **Dedicated video delivery provider (later)** — transcoding, adaptive streaming and live delivery

The supplied HTML prototype is the design and product reference. Preserve its dark violet/cyan glass visual direction and existing Korean product language while migrating its host-specific data integrations.

## Repository status

- `main` retains the initial Cloudflare/D1 scaffold as a historical baseline.
- `feature/firebase-foundation` is the isolated migration branch.
- `docs/firebase-migration-plan.md` describes the target architecture, data model, security requirements and staged implementation.
- The supplied HTML currently depends on `claude.use('db')`, `claude.use('user')` and `claude.use('assets')`; these integrations must be replaced before ordinary hosting can run the app.
- The prototype's client-side password hash is not a production authentication system. Use Firebase Authentication instead.
- The prototype's upload keyword check is not an actual AI copyright review; membership is also demo-only.

## Product features in the supplied prototype

- Home feed and creative library for animation, films and PDF books
- Work detail, playback, comments, reactions, reports and continue-watching
- Creator channels, subscriptions, community posts and demo memberships
- Creator dashboard and upload flow
- YouTube collaboration area
- MUSIC ON creator music library

## Deployment

Firebase App Hosting can connect to GitHub for managed builds and deployments. App Hosting and Firebase Storage may require the Blaze billing plan; review billing and budgets with an adult account owner before enabling paid usage.

See [docs/firebase-migration-plan.md](docs/firebase-migration-plan.md) for the migration plan. The application is not yet deployed to Firebase; do not treat the plan as a completed deployment.


## Local setup

See [docs/local-development.md](docs/local-development.md). The Firebase Project ID is configured as `hooniverse-6dc53`; Firebase Web App configuration is still required before SDK services initialize. Firestore and Storage rules currently deny all access by default.
