# PoraTech

[Open the live study platform](https://poratech.vercel.app/study/)

PoraTech brings vocabulary practice, GRE and IELTS study materials, reading progress and offline media into one web app.

## What this repository contains

Vercel automatically builds pushes to `main` for [poratech.vercel.app](https://poratech.vercel.app). The public repository excludes private content, learner records and credentials. A fresh clone alone cannot reproduce the site.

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

## Deployment

Vercel runs `node build.mjs` under Node.js 24. The build reads a versioned private bundle using the project's Blob integration, checks its SHA-256 digest, and restores the archive parts, catalog, illustration lookup and Google OAuth client ID in the build workspace. Missing or changed inputs fail the build. The script then runs `base.mjs` and `patch.mjs` to generate `public/`.

Keep the Blob store and production environment variables attached to the existing project. The application uses `PORA_ADMIN`, `PORA_KEY`, `PORA_ROOTS`, `GOOGLE_DRIVE_API_KEY`, `GOOGLE_CLIENT_SECRET`, `CRON_SECRET` and `BLOB_READ_WRITE_TOKEN`. Never commit their values, generated files or private assets. Use trusted code only for builds with private storage access.

Admin → Google Drive and the visitor library provide a PoraTech file browser with search and in-page Google previews for the public folders configured by `PORA_ROOTS`. Set each folder's Google Drive General access to “Anyone with the link” with the Viewer role. Enable the Google Drive API in Google Cloud, create an API key restricted to that API, and set it as `GOOGLE_DRIVE_API_KEY` in Vercel Production, then redeploy; the key is used only by the server to list public files. This public-link mode does not require `GOOGLE_CLIENT_SECRET`, but it is outside PoraTech's learner blocking controls. The separate server-managed catalog/media flow still uses the build-injected OAuth client ID and matching `GOOGLE_CLIENT_SECRET`; keep that secret in Vercel Production and never commit it.

Before changing offline behavior, check the service worker, cache names and stored progress formats in a preview. Keep the production hostname stable. Roll back to a known good deployment in Vercel if needed.
