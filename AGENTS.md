# Modir Plus Web App (`modir-plus.ir`) — Agent Guide

This repository contains the landing page and extension download portal for **Modir Plus** (`https://modir-plus.ir`), built with Astro (`dist/`).

## 1. Mandatory Quality & Security Rules

1. **Zero-Emoji Policy:** Emojis are strictly forbidden across all code, docs, Astro components, CSS, and scripts. Always run `npm run verify`.
2. **Zero-Secret-Leakage:** Never commit `.env`, API tokens, passwords, or private keys. Only `.env.example` is tracked in git.
3. **Pre-Deploy Verification:** Before any commit or deploy, run:
   ```bash
   npm run check
   ```
   This runs `verify` (zero-emoji scan), `check:syntax`, and `test`.

## 2. Automated Production Deployment (cPanel HTTPS UAPI)

When the user asks to **deploy** `modir-plus.ir` (or after updating extension zip downloads in `public/downloads/karnameh-plus/`):

1. Ensure `.env` exists at the repository root (copied from `.env.example`) with a valid `IRAN_CPANEL_TOKEN`.
   - Default target server: `89.32.248.113` (port `2083`, HTTPS cPanel UAPI — bypasses blocked FTP port 21)
   - Default cPanel user: `dojdvzys`
   - Default document root: `/home/dojdvzys/public_html`
2. Run the automated build, package, upload, extract, cleanup, and live verification pipeline:
   ```bash
   npm run check
   npm run deploy:host
   ```
3. What `npm run deploy:host` (`scripts/deploy-host.mjs`) does automatically:
   - Calls `scripts/package-host.mjs` (`npm run host:package`):
     - Runs `npm run build` (`astro build` -> `dist/`).
     - Writes `dist/.htaccess` with `DirectoryIndex index.html index.php`, HTTP-to-HTTPS 301 redirect, and security headers (`nosniff`, `SAMEORIGIN`, `Referrer-Policy`).
     - Packages `dist/` into `dist-host/modir-plus-ir-host.zip`.
   - Uploads `dist-host/modir-plus-ir-host.zip` to `IRAN_CPANEL_DIR` via cPanel UAPI `Fileman/upload_files` (`overwrite=1`) using a temporary curl config file (`chmod 600`) so the token is never exposed in process arguments.
   - Extracts the archive directly inside `IRAN_CPANEL_DIR` via `Fileman/fileop` (`op=extract`).
   - Deletes the remote zip via `Fileman/fileop` (`op=unlink`).
   - Fetches `https://modir-plus.ir/` and verifies HTTP `200` and valid HTML content.

## 3. Troubleshooting for Agents

- If `IRAN_CPANEL_TOKEN` is missing, **do not** fall back to manual zip instructions if the user wants automation; instruct the user once to generate a token in **cPanel -> Security -> Manage API Tokens** and add `IRAN_CPANEL_TOKEN=...` to `.env`, then re-run `npm run deploy:host`.
- To test packaging locally without uploading, run:
  ```bash
  npm run host:package
  ```
- Never commit `dist/`, `dist-host/`, or `.env`.
