---
name: publish-to-stores
description: Publish the built Karnameh Plus extension release to both official extension stores: Mozilla Firefox (AMO) and Microsoft Edge Add-ons. Use whenever the user says «بذار روی استور»، «بذار رو استور»، «روی استور بذار»، «بذار روی استورها»، «منتشرش کن روی استور» or asks to publish/upload the extension to the stores. Always complete both stores in the same run unless the user explicitly names only one.
---

# Publish to Stores (Firefox AMO + Microsoft Edge Add-ons)

Use this skill **in full** whenever the user asks to put the current Karnameh Plus version on the stores. By default, "store" means **both** Mozilla Firefox Add-ons (AMO) and Microsoft Edge Add-ons. Do not ask which store and do not stop after the first one unless the user explicitly limits the request to one store.

## Non-negotiable rules

1. **Never rebuild or modify an already-built version.** The only source of truth is `package.json` version plus the existing `dist/karnameh-plus-{firefox,edge,chrome}-vX.Y.Z.zip` and `dist/build-manifest-vX.Y.Z.json`.
   - If the target zips/manifest are missing or fail verification, stop and follow `.agents/RELEASE-RUNBOOK.md` to build the release from a clean committed tree first.
   - After uploading to either store, do not run `npm run release:build` for that same version.
   - Never bump the version as part of store publishing unless the user explicitly asks for a new release.
2. **Publish the official artifacts only.** Firefox gets `karnameh-plus-firefox-vX.Y.Z.zip`; Edge gets `karnameh-plus-edge-vX.Y.Z.zip`. Do not upload the Chrome zip to Edge, do not rename zips, and do not upload loose files.
3. **No Chrome store action.** This project has no Chrome Web Store listing. Do not submit to Chrome unless the user explicitly asks for a new Chrome listing.
4. **Never expose secrets.** `.env` contains `FIREFOX_AMO_JWT_ISSUER` and `FIREFOX_AMO_JWT_SECRET`; never print, echo, paste into chat, commit, or place them in command-line arguments or URLs. Do not commit browser profiles, cookies, JWTs, or temporary scripts. Follow `security-zero-leak`.
5. **Official channels only.** Firefox uploads go through the official AMO API v5. Edge submissions go through the official Microsoft Partner Center in the browser. Do not upload packages to third-party sites.
6. **Report real status.** A submitted Edge extension remains `In review` until Microsoft approves it; never report an in-review version as live. Verify everything through the public APIs/pages after submitting.
7. Keep the repository and docs **zero-emoji**.

## Fixed identities and URLs

| Item | Value |
| :--- | :--- |
| Current version source | `package.json` -> `version` (also `dist/build-manifest-vX.Y.Z.json`) |
| Firefox zip | `dist/karnameh-plus-firefox-vX.Y.Z.zip` |
| Edge zip | `dist/karnameh-plus-edge-vX.Y.Z.zip` |
| Firefox AMO add-on numeric ID | `3144106` |
| Firefox AMO slug | `کارنامه-پلاس-karnameh-plus` |
| Firefox AMO GUID | `karnameh-plus@karnameh-plus.ir` |
| Firefox public listing | `https://addons.mozilla.org/en-US/firefox/addon/%DA%A9%D8%A7%D8%B1%D9%86%D8%A7%D9%85%D9%87-%D9%BE%D9%84%D8%A7%D8%B3-karnameh-plus/` |
| Firefox AMO API base | `https://addons.mozilla.org/api/v5/` |
| Edge Product ID | `b512127d-d74d-440e-bb1e-7a25587d12f5` |
| Edge Store ID | `0RDCKFMX29J6` |
| Edge CRX ID | `kfkfailbechbfilpdhpndmkgdgpigdbf` |
| Edge Partner Center | `https://partner.microsoft.com/en-us/dashboard/microsoftedge/b512127d-d74d-440e-bb1e-7a25587d12f5/packages/dashboard` |
| Edge public listing | `https://microsoftedge.microsoft.com/addons/detail/kfkfailbechbfilpdhpndmkgdgpigdbf` |
| Required Website URL | `https://modir-plus.ir` |
| Required Privacy policy URL | `https://modir-plus.ir/guide/` |

Always derive `X.Y.Z` from `package.json`; never hardcode the version in this procedure.

## Step 0 - Preflight before touching either store

Run in the `karnameh-plus` repository:

```bash
npm run version:check
npm run release:verify
git status --short
```

Confirm all of the following before uploading:

- `version:check` reports `PASS X.Y.Z`.
- `release:verify` reports `PASS` and shows the expected `BUILD_ID`, file sizes, and SHA-256 prefixes for `edge`, `chrome`, and `firefox`.
- Both target zips and `dist/build-manifest-X.Y.Z.json` exist and match the manifest.
- `https://modir-plus.ir` and `https://modir-plus.ir/guide/` return HTTP 200 (metadata URLs must not be broken).
- Read `HANDOFF.md` and confirm this version has not already been submitted to either store. If either store already has the target version, do not create a duplicate submission; verify its status and continue only with the store that still needs action.

Record `BUILD_ID`, zip sizes, and SHA-256 hashes from `dist/build-manifest-X.Y.Z.json` for the final record.

## Step 1 - Mozilla Firefox (AMO) via official API v5

### 1.1 Check existing versions first

Request the public API (send `Accept: application/json`):

- Add-on metadata: `GET https://addons.mozilla.org/api/v5/addons/addon/3144106/`
- Versions: `GET https://addons.mozilla.org/api/v5/addons/addon/3144106/versions/`

The public versions list only returns approved versions. To see pending listed versions as well, use the JWT from 1.2 with `GET https://addons.mozilla.org/api/v5/addons/addon/3144106/versions/?filter=all_without_unlisted`.

Before uploading, search the versions list for `version === "X.Y.Z"` and `channel === "listed"`.

- If the target version is already `public`, do not upload it again; record its version ID and file/XPI URL.
- If it is already uploaded and `file.status` is `unreviewed` (pending review), do not create a duplicate; record its version ID and status.
- If it is present but `file.status` is `disabled` (failed/rejected), stop and report the exact state; AMO does not accept a second upload for the same version number, so a new release version would be needed after fixing the cause.

### 1.2 Generate the AMO JWT from `.env` without printing it

Read `.env` inside the Node process only:

- `FIREFOX_AMO_JWT_ISSUER` -> `iss`
- `FIREFOX_AMO_JWT_SECRET` -> HS256 signing secret

Create a short-lived JWT for each API call:

- header: `{ "alg": "HS256", "typ": "JWT" }`
- payload: `iss` (issuer), `jti` (new random UUID), `iat` (current Unix time minus a small skew, e.g. 5 seconds), `exp` (current Unix time plus 60 seconds)
- send it as `Authorization: JWT <token>` (not as a query parameter, and never log the token).

If either environment variable is missing, stop and ask the user to put both in the repo-root `.env` without asking them to paste secrets into chat.

### 1.3 Upload the listed Firefox package (two-step official flow)

AMO v5 uses two calls. Do **not** post the zip bytes directly to the versions endpoint; that endpoint only accepts the upload UUID.

Step A - upload and validate the XPI:

- `POST https://addons.mozilla.org/api/v5/addons/upload/`
- Headers: `Authorization: JWT <token>`, `Accept: application/json`
- Multipart form-data:
  - `upload`: the Firefox zip bytes with filename `karnameh-plus-firefox-vX.Y.Z.zip` and `Content-Type: application/zip`
  - `channel`: `listed`

Use Node `fetch`/`FormData` or an equivalent programmatically constructed multipart request. Do not pass secrets in shell arguments, do not save temporary scripts containing secrets, and remove any temporary working file after use.

From the upload response, save `uuid` and `version`, confirm `version === "X.Y.Z"`, and confirm `channel === "listed"`.

Step B - poll validation:

- `GET https://addons.mozilla.org/api/v5/addons/upload/{uuid}/?full_check=true&addon=3144106` with a fresh JWT.
- Poll with bounded waiting (e.g. up to 60-90 seconds, short intervals) until `processed === true`.
- Check `valid === true` and inspect `validation.messages` for error count and warning count. Warnings are acceptable only when there are zero errors and `valid` stays true.
- If `valid` is false or there are errors, stop for AMO and report the exact messages; do **not** create the version and do **not** claim it was published. Then still handle Edge per Step 2 unless Edge is blocked too.

Step C - create the version:

- `POST https://addons.mozilla.org/api/v5/addons/addon/3144106/versions/` with a fresh JWT and `Content-Type: application/json`
- JSON body: `{ "upload": "<uuid>" }`
- HTTP success (`200`/`201`) returns the created version object; record `id` (AMO version ID), `version`, `channel`, `file.status`, and `file.url` if present.
- The file should normally be approved automatically for listed submissions with no errors; check status as described in 1.4.

### 1.4 Verify AMO result

Re-fetch `GET https://addons.mozilla.org/api/v5/addons/addon/3144106/` and the versions endpoint:

- If `current_version.version` is `X.Y.Z`, report it as **public** and verify the public listing URL and `current_version.file.url` (XPI) return HTTP 200.
- If `X.Y.Z` exists on the listed channel but is still awaiting review, report **submitted / pending review** with the version ID; do not report it as live.
- Record the AMO listing URL, version ID, validation counts, and status.

## Step 2 - Microsoft Edge via Partner Center (browser)

### 2.1 Prepare the browser session

Load the `browser` skill before any browser tool call. Use the in-app browser's existing Partner Center session if available; otherwise open the Edge dashboard URL above. If Partner Center asks for login, CAPTCHA, or 2FA, ask the user to complete that in the open browser tab once. Never ask for the user's password or bypass authentication.

Use `browser.tabs.list` first. If a Partner Center tab already exists, inspect it; otherwise open:

- Overview/packages: `https://partner.microsoft.com/en-us/dashboard/microsoftedge/b512127d-d74d-440e-bb1e-7a25587d12f5/packages/dashboard`
- Public listing: `https://microsoftedge.microsoft.com/addons/detail/kfkfailbechbfilpdhpndmkgdgpigdbf`

### 2.2 Check the current submission state

Inspect the Extension overview with `browser.snapshot`. Confirm the product name is `کارنامه پلاس | Karnameh Plus`, Product ID `b512127d-d74d-440e-bb1e-7a25587d12f5`, Store ID `0RDCKFMX29J6`, and CRX ID `kfkfailbechbfilpdhpndmkgdgpigdbf`.

Look at the `UPDATE` section and the `Live` section:

- If the `UPDATE` version is already `X.Y.Z` and status is `In review` (or similar pending state), do not submit a duplicate. Verify metadata URLs below and report that it is already in review.
- If the Live version is already `X.Y.Z`, no upload is needed; verify the public listing and report it as live.
- Otherwise start a new update submission.

### 2.3 Upload the Edge package

Start the update flow from Extension overview / Packages (`Update` or equivalent button). In the package/upload step:

- Upload exactly `dist/karnameh-plus-edge-vX.Y.Z.zip` using `browser.files.upload` on the file input (use the exact workspace path; read the snapshot to identify the current file input ref).
- Wait for the page to show the uploaded package/version information. Confirm it reports version `X.Y.Z` and that the package was accepted with no blocking validation error.
- If package validation fails, stop for Edge and report the exact error; do not submit a broken package.

### 2.4 Complete every required submission step

Proceed through the submission wizard using `Save & Continue` after each section. Verify and correct these fields:

- **Properties**
  - Category: keep existing `Productivity`
  - Website: `https://modir-plus.ir` (replace any broken `/support` URL)
  - Support contact: keep existing contact unless it is invalid; do not invent personal data
  - Mature content: unchecked / false
- **Privacy**
  - Privacy policy URL: `https://modir-plus.ir/guide/`
  - Keep existing permission justifications accurate; do not claim permissions the extension does not use.
- **Store listing / certification notes**
  - Preserve the existing approved listing text, icon, screenshots, and locale (including Persian/English content); do not rewrite unrelated copy.
  - Ensure required certification notes are present and truthful (the extension works locally/offline; public site is `https://modir-plus.ir`). Never put real credentials, tokens, student data, or personal phone numbers in notes.
  - If a field is already saved from a previous approved version and is still accurate, leave it unchanged.
- Before saving/submitting, verify in the site or via fetch that `https://modir-plus.ir` and `https://modir-plus.ir/guide/` are HTTP 200.

Use snapshots after each navigation/action to find the real button/field labels and refs; never click by guessed coordinates.

### 2.5 Submit and verify status

On the final Review/Submit step, click the final Publish/Submit action. Confirm the page returns to the Extension overview (or shows an explicit submission confirmation), then snapshot the overview:

- The `UPDATE` section should show version `X.Y.Z` with status `In review` (or `Published` if Microsoft says so).
- The `Live` section normally still shows the previous live version until approval.
- Verify the public listing URL returns HTTP 200.
- Record the Product ID, Store ID, CRX ID, submitted version, status, and current live version.

Edge review can take several business days (Partner Center may mention up to 7 business days). Do not wait indefinitely and do not claim the version is live while it is `In review`.

## Step 3 - Record evidence and report

After both store actions (or after clearly recording any store that was blocked), update `HANDOFF.md` with a dated release-store entry:

- version `X.Y.Z` and `BUILD_ID`;
- zip sizes and SHA-256 for Firefox and Edge;
- AMO: validation result (errors/warnings), version ID, channel `listed`, status (public vs pending), listing URL, and XPI URL if public;
- Edge: submitted version, status (`In review`/Published), current live version, Product ID, Store ID, CRX ID, and listing URL;
- metadata URL checks (`https://modir-plus.ir`, `https://modir-plus.ir/guide/`);
- any pending review or blocker.

Follow the repo's commit/push rule for the documentation update (e.g. `docs(release): record X.Y.Z store submissions`) without touching unrelated dirty files. Do not rebuild the release zips after uploading.

Reply to the user in Persian with a clear per-store result:

- Firefox AMO: version ID, validation errors/warnings, public vs pending review, listing link;
- Edge: submitted version, Product ID, `In review` vs live, listing link, and the current live version if still old;
- any missing credential, validation error, login blocker, or store that still needs action.

## Site and store links

Store publishing alone does **not** modify `modir-plus-ir`. If the user also asks to put the version on the website (or asks to enable/update store links), run `publish-to-modir-plus` separately. When the site product page is updated, Firefox and Edge store links may be enabled/kept active; Chrome remains disabled unless a real Chrome Web Store listing exists.

## Stop / escalate conditions

Stop only the affected store and report the exact step for:

- missing/invalid `version` or `dist` artifacts, failed `release:verify`;
- missing AMO credentials or AMO authentication/validation errors;
- duplicate version already uploaded with a failed state;
- Partner Center login/2FA/CAPTCHA that needs the user;
- package upload validation failure in Partner Center;
- any page asking for a secret in chat or a non-official upload path.

Never silently skip one of the two stores. If one store is blocked, finish the other if independently possible and report both outcomes honestly.
