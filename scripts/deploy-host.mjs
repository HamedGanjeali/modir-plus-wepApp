import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const ZIP_PATH = path.join(ROOT_DIR, 'dist-host', 'modir-plus-ir-host.zip');

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || process.env[key] === '') {
      process.env[key] = value;
    }
  }
}

function makeTempCurlConfig(lines) {
  const file = path.join(os.tmpdir(), `modir-deploy-${process.pid}-${Date.now()}.cfg`);
  fs.writeFileSync(file, `${lines.join('\n')}\n`, { encoding: 'utf8', mode: 0o600 });
  return file;
}

function runCurl(args) {
  return spawnSync('curl', args, { encoding: 'utf8' });
}

function callCpanelFileop(baseUrl, configFile, params) {
  const args = [
    '--silent',
    '--show-error',
    '--fail',
    '--insecure',
    '--config',
    configFile,
  ];
  for (const [k, v] of Object.entries(params)) {
    args.push('--data-urlencode', `${k}=${v}`);
  }
  args.push(`${baseUrl}/Fileman/fileop`);

  const res = runCurl(args);
  if (res.status !== 0) {
    throw new Error((res.stderr || res.stdout || `curl exit ${res.status}`).trim());
  }
  const parsed = JSON.parse(res.stdout || '{}');
  if (!parsed.status) {
    throw new Error((parsed.errors || ['cPanel fileop failed']).join('; '));
  }
  return parsed;
}

async function verifyLiveSite(siteUrl) {
  const url = `${siteUrl.replace(/\/+$/, '')}/`;
  const res = await fetch(url, { redirect: 'follow' });
  const body = await res.text();
  if (!res.ok) {
    throw new Error(`Live check failed: ${url} returned HTTP ${res.status}`);
  }
  if (!body.includes('modir-plus') && !body.includes('مدیرپلاس')) {
    throw new Error(`Live check failed: ${url} response did not match Modir Plus HTML`);
  }
  console.log(`[deploy:host] Live verification PASSED: ${url} -> HTTP ${res.status}`);
}

async function main() {
  loadDotEnv(path.join(ROOT_DIR, '.env'));

  const host = String(process.env.IRAN_CPANEL_HOST || '89.32.248.113').trim();
  const port = String(process.env.IRAN_CPANEL_PORT || '2083').trim() || '2083';
  const user = String(process.env.IRAN_CPANEL_USER || 'dojdvzys').trim();
  const token = String(process.env.IRAN_CPANEL_TOKEN || '').trim();
  const remoteDir = String(process.env.IRAN_CPANEL_DIR || `/home/${user}/public_html`).trim();
  const siteUrl = String(process.env.IRAN_SITE_URL || 'https://modir-plus.ir').trim();
  const skipBuild = process.argv.includes('--skip-build');

  if (!token) {
    console.error('[deploy:host] FAILED: IRAN_CPANEL_TOKEN is missing.');
    console.error('Create a token in cPanel -> Security -> Manage API Tokens and set IRAN_CPANEL_TOKEN in .env (see .env.example).');
    process.exit(1);
  }

  if (!skipBuild) {
    console.log('[deploy:host] Running host:package...');
    execFileSync(process.execPath, [path.join(ROOT_DIR, 'scripts', 'package-host.mjs')], {
      cwd: ROOT_DIR,
      stdio: 'inherit',
    });
  }

  if (!fs.existsSync(ZIP_PATH)) {
    throw new Error(`Package not found at ${ZIP_PATH}`);
  }

  const zipName = path.basename(ZIP_PATH);
  const remoteZip = `${remoteDir.replace(/\/+$/, '')}/${zipName}`;
  const baseUrl = `https://${host}:${port}/execute`;
  const configFile = makeTempCurlConfig([
    `header = "Authorization: cpanel ${user}:${token.replace(/"/g, '\\"')}"`,
    'connect-timeout = 20',
    'max-time = 180',
  ]);

  try {
    console.log(`[deploy:host] Uploading ${zipName} to ${host}:${port} (${remoteDir})...`);
    const upload = runCurl([
      '--silent',
      '--show-error',
      '--fail',
      '--insecure',
      '--config',
      configFile,
      '-F',
      `dir=${remoteDir}`,
      '-F',
      'overwrite=1',
      '-F',
      `file-1=@${ZIP_PATH}`,
      `${baseUrl}/Fileman/upload_files`,
    ]);
    if (upload.status !== 0) {
      throw new Error((upload.stderr || upload.stdout || `curl exit ${upload.status}`).trim());
    }
    const uploadJson = JSON.parse(upload.stdout || '{}');
    if (!uploadJson.status) {
      throw new Error((uploadJson.errors || ['Upload rejected by cPanel']).join('; '));
    }

    console.log('[deploy:host] Extracting archive on server...');
    callCpanelFileop(baseUrl, configFile, {
      op: 'extract',
      sourcefiles: remoteZip,
      destfiles: remoteDir,
    });

    console.log('[deploy:host] Removing temporary archive from server...');
    callCpanelFileop(baseUrl, configFile, {
      op: 'unlink',
      sourcefiles: remoteZip,
    });
  } finally {
    if (fs.existsSync(configFile)) {
      fs.unlinkSync(configFile);
    }
  }

  await verifyLiveSite(siteUrl);
}

main().catch((err) => {
  console.error(`[deploy:host] ERROR: ${err.message}`);
  process.exit(1);
});
