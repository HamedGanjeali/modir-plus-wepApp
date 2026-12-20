---
name: publish-to-modir-plus
description: Publish the built Karnameh Plus extension packages to the Modir Plus site (modir-plus.ir downloads). Use whenever the user says «بذار رو سایت مدیر پلاس»، «روی سایت بذار»، «منتشرش کن روی سایت»، «دانلودش رو روی سایت بگذار» or asks to put the new version on the site for download — in the karnameh-plus repo, the modir-plus-ir repo, or both.
---

# Publish to Modir Plus Site (انتشار بسته افزونه روی سایت مدیر پلاس)

Use this skill **in full, in order**, whenever the user asks to put the new Karnameh Plus
version on the Modir Plus site for download. Do not improvise a shorter path, do not upload
zips by hand to the server, and do not edit the live site directly.

## Inputs (verify first, guess nothing)

1. Current version: `version` field of `karnameh-plus/package.json`.
2. Built packages must already exist in `karnameh-plus/dist/`:
   `karnameh-plus-{chrome,edge,firefox}-vX.Y.Z.zip` for exactly that version.
   - If the zip for the current version is missing, **stop**: a release build is needed first.
     Follow `.agents/RELEASE-RUNBOOK.md` (`npm run release:build` on a clean, committed tree).
     Never hand-build a zip, never rebuild an already-published version.
3. Site repo: `D:\Ham\Code___\for_fiverr\modir-plus-ir` (Astro site, deploys to MihanHost cPanel).

## Procedure

### 1. Replace download files in the site repo

Copy the three new zips into `modir-plus-ir/public/downloads/karnameh-plus/`
and delete the previous version's zips from that folder (replace, do not accumulate versions).

### 2. Update `src/data/products.ts`

Update **every** occurrence of the old version for the Karnameh Plus product:

- product-level `version:` field
- each `installTargets[].directDownload`: `fileUrl`, `fileName`, `version`
- each target `note:` text that mentions the version (…نسخهٔ قبلی…)
- `fileSizeLabel` per browser from the actual file size: `round(bytes / 1024)` کیلوبایت,
  formatted with Persian digits and thousands separator (e.g. `۱٬۹۲۵ کیلوبایت`).
  Chrome/Edge and Firefox sizes can differ by a few KB — compute each file separately.

Verify afterwards: searching `products.ts` for the old version string (Latin and Persian
digits) must return zero hits.

### 3. Check the site repo

```bash
cd D:\Ham\Code___\for_fiverr\modir-plus-ir
npm run check
```

(zero-emoji scan + syntax check + site tests — all must pass.)

### 4. Commit and push only this change

Stage only:

- `src/data/products.ts`
- `public/downloads/karnameh-plus/` (new zips added, old zips deleted)

Commit on `main` (Direct-to-Main), e.g. `feat(downloads): publish Karnameh Plus X.Y.Z extension packages`, and push.
Never stage unrelated dirty files that happen to be in either working tree; if the site tree
has unrelated uncommitted changes, report them — the deploy in step 5 builds the whole working
tree, so call out anything extra that would go live with it.

### 5. Deploy the site

Requires `.env` at the site repo root with a valid `IRAN_CPANEL_TOKEN`.
**Never read, print, or commit that token.** If it is missing, stop and ask the user to create
one in cPanel → Security → Manage API Tokens and put it in `.env` (see site repo `AGENTS.md`).

```bash
cd D:\Ham\Code___\for_fiverr\modir-plus-ir
npm run deploy:host
```

This builds the Astro site, packages `dist/`, uploads and extracts on MihanHost, and verifies
`https://modir-plus.ir/` returns HTTP 200.

### 6. Verify live (all three checks)

```bash
curl -I https://modir-plus.ir/downloads/karnameh-plus/karnameh-plus-chrome-vX.Y.Z.zip
curl -I https://modir-plus.ir/downloads/karnameh-plus/karnameh-plus-edge-vX.Y.Z.zip
curl -I https://modir-plus.ir/downloads/karnameh-plus/karnameh-plus-firefox-vX.Y.Z.zip
```

- Each returns HTTP 200 and `Content-Length` exactly equal to the local dist file size.
- The product page (`/products/karnameh-plus/`) shows the new version number.

### 7. Report

Tell the user: published version, commit hash in the site repo, deploy result, and the live
verification (sizes/links). Do not claim success from the upload step alone — step 6 is the proof.

## Guardrails

- The site never invents a version: the only version source is `karnameh-plus/package.json` + its `dist/` build manifest.
- Never edit files directly on the server; the site always deploys from git-tracked source.
- Never commit `dist/`, `dist-host/`, or `.env` in the site repo.
- If any step fails (missing zip, failing check, deploy error, live mismatch), stop and report the exact failing step instead of improvising around it.
