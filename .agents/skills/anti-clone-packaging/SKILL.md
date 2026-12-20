---
name: anti-clone-packaging
description: >-
  Reduce the value of copied Karnameh Plus builds and make clones provable.
  Use when working on signed server content packs (subject catalog, print
  templates), ECDSA pack verification, offline pack caching, store-compliant
  minification in scripts/package-extension.js, build canary IDs, the About /
  branding surface, or release evidence for store takedown requests. Also use
  before any packaging or extension-release change.
---

# Anti-Clone Packaging - Signed Content Packs and Store-Safe Hardening

Rulebook for making a copied extension build **incomplete, traceable, and
actionable**, without pretending client-side code can be made uncopyable.

The threat model is narrow: a person copies the extension and resells it under
another name. The goal is not to stop a determined reverse engineer. The goal is:

1. The clone ships without the annual subject catalog and paid print templates.
2. The clone cannot forge a content pack.
3. A leaked or resold build can be traced and reported.

---

## 0. Non-negotiable rules

1. **No remote executable code.** MV3 blocks `eval`, `new Function`, remote
   `<script>`, and `blob:` imports. Content packs carry **data only**.
2. **No heavy obfuscation.** Firefox AMO prohibits obfuscated code even outside
   AMO; minified code is explicitly allowed when sources and build instructions
   are submitted to reviewers. Chrome/Edge expect readable code too.
3. **Minification is the ceiling.** Mangle names, strip comments, logs, and
   source maps. Never encrypt strings or flatten control flow.
4. **Private signing key never leaves the server.** Only the public JWK ships in
   the extension.
5. **No source maps, tests, docs, `.env`, or private keys in any store zip.**
6. **Core product is never held hostage.** Sida extraction, grade entry, viewing
   data, Excel export, and backup/restore always work, even with no pack.

---

## 1. Four layers, four different jobs

| Layer | What it actually does | Does it stop copying? |
| :--- | :--- | :--- |
| Signed server content packs | Clone lacks annual content and cannot forge packs | Partly: clone must rebuild content |
| Minification | Raises time/cost to read and reuse code | No, but raises friction |
| Build canary | Proves a clone came from your build | No, but enables evidence |
| Brand / About page | Clone keeps your brand (obvious) or removes it (intentional) | No, supports takedown |

Do not add device locks, school-code watermarks, or endpoint hiding for this
threat model. They add support burden with no anti-clone value.

---

## 2. Signed content pack contract

### 2.1 Envelope

The transport envelope has exactly four fields:

```json
{
  "keyId": "kp-pack-2026-01",
  "alg": "ES256",
  "payload": "base64url(utf8(json))",
  "signature": "base64url(ecdsa-signature)"
}
```

**Rule 2.1 - sign the base64 string, not the parsed JSON.** The signature is
computed over the ASCII bytes of `payload`. This removes key-ordering and
whitespace ambiguity. Parse only after verification succeeds.

**Rule 2.2 - every security field lives inside the signed payload.** Outer
fields are not signed, so `expiresAt`, `schoolCode`, and `packType` must never
be read from the envelope.

### 2.2 Payload

```json
{
  "schemaVersion": 1,
  "packType": "subject-catalog",
  "packVersion": "1404.2",
  "schoolCode": "12345678",
  "academicYear": "1404-1405",
  "issuedAt": 1764633600000,
  "expiresAt": 1767225600000,
  "minAppVersion": "1.4.0",
  "data": {}
}
```

### 2.3 Algorithms and key handling

- `ECDSA` + `P-256` + `SHA-256`. Prefer it over RSA-2048: shorter signatures,
  faster verification, reliable WebCrypto support.
- Private key: PKCS8 base64 in `PACK_SIGNING_KEY` via `wrangler secret put`.
- Key id: `PACK_SIGNING_KEY_ID` via `wrangler secret put`.
- Public key: JWK (`kty`, `crv`, `x`, `y`) in
  `apps/extension/src/shared/pack-public-key.js`.
- Rotation keeps the previous public key for at least one release so cached
  packs with an older `keyId` still verify.

Server signing sketch:

```js
const key = await crypto.subtle.importKey(
  'pkcs8', pkcs8Bytes,
  { name: 'ECDSA', namedCurve: 'P-256' },
  false, ['sign']
);
const signature = await crypto.subtle.sign(
  { name: 'ECDSA', hash: 'SHA-256' },
  key,
  new TextEncoder().encode(payloadBase64Url)
);
```

Client verification sketch:

```js
const valid = await crypto.subtle.verify(
  { name: 'ECDSA', hash: 'SHA-256' },
  publicKey,
  base64UrlToBytes(envelope.signature),
  new TextEncoder().encode(envelope.payload)
);
```

**Pitfall:** WebCrypto ECDSA uses raw `r || s` signatures (64 bytes for P-256),
not ASN.1/DER. If Node produces DER, convert before shipping or use a Node
WebCrypto path that returns raw bytes.

### 2.4 Client verification order (fail closed)

1. `keyId` is known and enabled.
2. `payload` and `signature` decode as base64url.
3. Signature verifies over the ASCII payload string.
4. `JSON.parse` succeeds.
5. `schemaVersion` is supported.
6. `packType` matches the requested type.
7. `schoolCode` matches the active session (empty only for public packs).
8. `Date.now() < expiresAt`.
9. App version is at least `minAppVersion` (semver compare, not string compare).
10. `data` passes the minimal structural validator for that pack type.

Any failure: discard the pack, keep the last valid cache, and fall back to the
bundled baseline. Never crash the dashboard because a pack is bad.

### 2.5 Expiry and offline policy

- Server: `expiresAt = min(licenseExpiresAt, now + 30 days)`.
- Client refresh when `now > expiresAt - 7 days`, at most once per 24 hours.
- Offline: cached pack remains usable until `expiresAt`.
- After expiry, offline: use the bundled fallback; premium options show a clear
  message instead of breaking.
- Cache in `chrome.storage.local` under `kplus_content_packs_v1`, keyed by
  `schoolCode + packType`. Do not store packs in the academic-year IndexedDB;
  that would duplicate identical data per year.

---

## 3. What may move into a pack

| Pack type | Contents | Bundled fallback |
| :--- | :--- | :--- |
| `subject-catalog` | Courses, hours, coefficients, bells per grade/year | Current academic year only |
| `print-templates` | A4 multi-exam, landscape, A5, A6 layouts | Basic A4 only |

**Rule 3.1 - current-year catalog stays bundled forever.** Existing customers
must not break when offline or when the pack server is down. Only new years and
paid templates depend on the pack.

**Rule 3.2 - Sida logic never enters a pack.** If Sida changes, the extension
must be updatable through a normal store release, not through content.

**Rule 3.3 - server entitlement is the source of truth.** Reuse the existing
session and `resolveSchoolAccess`; return `402 PACK_FORBIDDEN` when the license
is inactive. Do not build a second licensing system.

---

## 4. Store-safe minification

### 4.1 Pipeline rules

- Run minification on the **staging copy** in `dist/.temp_build`, never on
  `apps/extension` source.
- Use `esbuild` per file with `--minify --format=esm
  --target=es2020 --legal-comments=none --sourcemap=no`.
- Do **not** bundle: the extension relies on ESM imports and dynamic paths.
- Exclude `src/vendor/**` (already minified).
- Drop `debugger`; keep `console.error` and `console.warn`.
- Do not minify `manifest.json`, HTML, or CSS in the first pass. Lower risk,
  little gain.
- **Content scripts are classic scripts sharing one global scope.** Never mangle
  identifiers under `src/content/**`; use `minifyWhitespace` + `minifySyntax`
  only (`minifyIdentifiers: false`). Renaming top-level names there breaks
  cross-file references such as `window.SidaAdapter`.
- Persian UI strings and long identifiers limit gains. Measure the real number
  and record it; do not promise a fixed percentage. A measured 25-35 percent
  reduction across non-vendor JS is normal.

Example:

```powershell
npx esbuild "src/shared/auth-sync-client.js" --minify --format=esm `
  --target=chrome109,firefox109 --legal-comments=none --sourcemap=no `
  --outfile="dist/.temp_build/edge/src/shared/auth-sync-client.js"
```

**Rule 4.1 - Firefox needs sources.** Keep the private repository and a short
`BUILD.md` with exact install/build commands. Submit source only through the
AMO reviewer channel when asked. Never ship source maps.

### 4.2 Packaging acceptance

- No `.map` files in the zip.
- No `sourceMappingURL` in any JS file (packaging must fail if one is found).
- No `.test.js`, `.md`, `package.json`, `.env`, `.dev.vars`.
- Every non-vendor JS file is minified; content scripts keep identifiers.
- Record the measured before/after JS size. Do not use zip size as the
  criterion: vendor bundles and icons dominate the archive.
- Service worker and dashboard still load in Chrome and Firefox.
- Every visible version label matches `package.json`/`manifest.json`; the
  release check must pass before packaging.
- The independent artifact verifier (`scripts/verify-release-artifacts.js`)
  reopens every zip and rejects stale builds, wrong hashes, forbidden files,
  source-map references, debugger statements, a private JWK component, missing
  key files, or a missing esbuild minifier.

### 4.3 Release version lockstep

Version drift across surfaces is a release defect, not a cosmetic issue. A
store build can be correct while the admin panel, web portal, popup, or Sida
widget still shows an old version, which makes support and store review
ambiguous.

Rules:

- `package.json` at the repository root is the only source of truth.
- Never hand-edit release versions. Run `npm run version:sync -- X.Y.Z`, then
  inspect the changed files before committing.
- `npm run version:check` must pass. It is also a unit test and the
  `prepackage` gate, so `npm run package` fails on drift.
- The check covers: root and workspace `package.json` files, `package-lock.json`,
  `manifest.json`, `/api/health`, extension version fallbacks (`content-pack-client`,
  `dashboard`, `sida-extractor`, `extract-classes`), `scripts/package-extension.js`,
  visible version labels in extension/admin/web HTML, current-version lines in
  `README.md`, `.agents/ARCHITECTURE.md`, `docs/DEPLOYMENT-GUIDE.md`, and the
  current release block of `HANDOFF.md`.
- Historical release notes are excluded. Do not rewrite old versions.
- `PACK_MIN_APP_VERSION` is a content-pack compatibility floor, not a release
  label. Do not bump it just because a new app version ships.

Commands:

```bash
npm run version:sync -- X.Y.Z
npm run version:check
npm run release:build
```

`npm run release:build` runs the version check, syntax, zero-emoji, unit tests,
packaging and the independent artifact verifier. Do not call `npm run package`
alone for a release.

After deployment, run `npm run release:live` and verify the live `/api/health`,
admin, web portal, and extension labels all report `X.Y.Z`. Record the live
deploy versions, build ID, and SHA-256 in `HANDOFF.md`.

---

## 5. Build canary

- Generate **one** unique `BUILD_ID` per release:
  `KP-<version>-<gitCommit8>-<YYYYMMDDHHmmss>-<random4>`.
- Write the same id into every staged platform (Edge, Chrome, Firefox) at
  `src/shared/build-info.js`; keep a committed development stub so local dev
  still runs.
- Show it on the About page and include it in exported metadata where practical.
- Produce `dist/build-manifest-v<version>.json` with:
  `version`, `gitCommit`, `builtAt`, `buildId`, `minifier`, and SHA-256 plus byte
  size for each zip.
- Archive the manifest privately. It is the evidence that a leaked build came
  from your release, not from an independent reimplementation.

**Rule 5.1 - one build id per release, shared by every zip.** Edge, Chrome, and
Firefox must report the same `BUILD_ID`; otherwise a leaked build cannot be
attributed to a single release. If any input changes, rebuild and generate a new
id. Never reuse an old canary.

---

## 6. Brand and About surface

The About section must contain:

- Official product name and domain (`https://modir-plus.ir`).
- Official support channel (`@Karnameh_plus_bot`) and support link.
- Installed version from `chrome.runtime.getManifest().version`.
- `BUILD_ID`.
- Content pack status: remote, cache, or bundled fallback.
- Copyright line and a clear notice: only builds from official channels are
  supported and licensed.
- A short license note: school subscription required for premium content.

Rules:

- SVG icons only; zero emoji.
- External links use `target="_blank"` and `rel="noopener noreferrer"`.
- Works in both dark and light themes; no layout shift.
- Keep it small. The About page is evidence and trust, not a marketing page.

---

## 7. Required tests

1. Signer round-trip: generated signature verifies with the public key.
2. Tamper: one changed payload byte fails verification.
3. Unknown `keyId` is rejected.
4. Expired pack is rejected.
5. Different `schoolCode` is rejected.
6. `minAppVersion` higher than the installed version is rejected.
7. `packType` does not match the requested pack type is rejected.
8. `data` shape does not match the pack type is rejected.
9. Inactive license returns `402 PACK_FORBIDDEN`.
10. Offline with a valid cache uses the cached pack.
11. Offline with an expired cache falls back without throwing.
12. Packaged zip: no `.map`, no `sourceMappingURL`, no tests or docs.
13. Build manifest hashes match the generated zips and all zips share one
    `BUILD_ID`.
14. Release version check passes across packages, manifest, UI labels, docs, and
    build evidence.

Run before every release:

```powershell
npm run version:sync -- X.Y.Z
npm run release:build
npm run release:live
```

---

## 8. Do not do

- Do not obfuscate for the store build.
- Do not put the private key, a signing helper, or a "test bypass" in the client.
- Do not hide the API endpoint as a security measure.
- Do not lock backup, Excel export, grade entry, or student data.
- Do not sign parsed JSON or trust unsigned envelope fields.
- Do not minify in place or bundle the extension into one file.
- Do not ship source maps "for debugging" in a store build.
- Do not add device fingerprints, school watermarks, or per-seat locks for this
  threat model.

---

## 9. Release checklist

- [ ] Pack contract and schema version documented.
- [ ] Private key only in `wrangler secret`; public JWK committed.
- [ ] `GET /api/content/pack` returns `402` for inactive licenses.
- [ ] Client verifies signature, school, expiry, pack type, data shape, and app version.
- [ ] Current-year catalog and basic A4 template work with no pack.
- [ ] Minified staging build passes load tests in Chrome and Firefox.
- [ ] No source maps, tests, docs, or secrets in the zip.
- [ ] One `BUILD_ID` generated for the release and injected into every zip.
- [ ] Hash manifest records `gitCommit`, `builtAt`, `BUILD_ID`, and SHA-256 for every zip.
- [ ] About page shows official domain, version, and `BUILD_ID`.
- [ ] `npm run release:build` passes, including the independent artifact verifier.
- [ ] Worktree was clean at build time and the packaged source still matches the recorded `gitCommit`.
- [ ] `npm run version:check` passes; every visible version label matches `manifest.json`.
- [ ] Admin was deployed even if only its version label changed.
- [ ] Live `/api/health`, admin, web portal, and extension labels all report the same version.
- [ ] `npm run release:live` passes for every surface.
- [ ] Zero-emoji, syntax, and unit tests pass.
- [ ] `HANDOFF.md` records the release and evidence location, including SHA-256 and deploy IDs.

---

## 10. How to evolve this skill

When a store rejects a build, a pack fails verification, or a real clone is
found: reproduce it, fix the code, then update the matching numbered rule and
the pitfalls in this file in the same commit. A lesson that is not written here
will be repeated next release.
