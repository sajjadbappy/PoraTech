# PoraTech

[Open the live study platform](https://poratech.vercel.app/study/)

PoraTech brings vocabulary practice, GRE and IELTS study materials, reading progress and offline media into one web app.

## What this repository contains

This is a public source snapshot of the application code. **A fresh clone cannot build the production site by itself.** The private content archive, source catalog, learner records and credentials are excluded. The live deployment is managed separately.

| Files | Purpose |
| --- | --- |
| `native.js`, `path.js`, `sequence.js`, `v2.css` | Study interface, learning paths and media navigation |
| `range.js`, `probe.js` | Offline media requests and storage checks |
| `engine.mjs`, `vault.mjs`, `storage.mjs` | Study state, backups and encrypted storage |
| `api/relay.mjs`, `account.mjs`, `library.mjs`, `connect.html` | Account access, sync and Google Drive integration |
| `build.mjs`, `base.mjs`, `patch.mjs`, `vercel.json` | Site assembly, service worker changes and routing |

## Check the code

Use Node.js 24. These syntax checks work without credentials or private content.

```sh
node --check api/relay.mjs
node --check engine.mjs
node --check native.js
```

## Rebuilding with authorized materials

1. Run `npm install` in the repository root.
2. Supply the matching private archive parts `pack-000` through `pack-022` and `sources-v1.bin` locally. The build extracts a gzip-compressed tar archive and checks the expected file layout and digests. Only use trusted inputs.
3. Configure your own Google OAuth client ID in `connect.html`, `native.js` and `library.mjs`. Configure `PORA_ADMIN`, `PORA_KEY`, `PORA_ROOTS` (comma-separated Drive folder IDs) and `GOOGLE_CLIENT_SECRET` in the hosting environment. Configure Vercel Blob storage separately.
4. Review the production origins, upstream sync service and OAuth redirect URLs before running a separate instance. Use isolated storage and your own backend for testing.
5. Run `node build.mjs` with Node.js 24 and tar available. Output goes to `public/`.

The public snapshot omits a deployment-specific diagnostic route and the embedded vocabulary illustration dataset. The latter is represented by an empty lookup in `engine.mjs`. Keep private materials and generated output out of Git.
