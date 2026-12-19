# HOONIVERSE (훈버스)

크리에이터를 위한 만화, 애니메이션, 영화, 음악 창작 스트리밍 플랫폼.

## Project status

This repository currently contains the initial database design and a read-only Cloudflare Worker API scaffold. The original HTML prototype has not yet been added to this repository, so the frontend has intentionally not been replaced with a new design.

## Structure

- `database/schema.sql` — complete initial D1 schema
- `database/migrations/0001_initial.sql` — initial Wrangler D1 migration
- `backend/src/index.js` — read-only API scaffold
- `backend/wrangler.toml` — Worker and D1 binding template
- `docs/architecture.md` — architecture and security requirements

## API scaffold

- `GET /api/health`
- `GET /api/videos`
- `GET /api/videos/:id`
- `GET /api/channels`

The API requires a D1 binding named `DB`. Configure the actual D1 database ID in your local/deployment configuration; do not commit secrets.

## Next steps

1. Add the supplied HTML prototype to the repository and integrate its layout without losing the existing visual direction.
2. Create a Cloudflare D1 database and configure the Worker binding.
3. Apply the initial migration.
4. Implement secure authentication and ownership checks before enabling uploads, comments, likes, or creator management.
5. Connect object storage and a real video/live delivery pipeline.

See [docs/architecture.md](docs/architecture.md).
