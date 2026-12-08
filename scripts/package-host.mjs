import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const OUT_DIR = path.join(ROOT_DIR, 'dist-host');
const ZIP_NAME = 'modir-plus-ir-host.zip';
const ZIP_PATH = path.join(OUT_DIR, ZIP_NAME);

const HTACCESS_CONTENT = `# Modir Plus (modir-plus.ir) - Apache Production Rules
DirectoryIndex index.html index.php

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{HTTPS} !=on
  RewriteCond %{HTTP:X-Forwarded-Proto} !https [NC]
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
</IfModule>

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
</IfModule>
`;

function runNpmBuild() {
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'cmd.exe' : 'npm';
  const args = isWin ? ['/d', '/s', '/c', 'npm run build'] : ['run', 'build'];
  execFileSync(cmd, args, { cwd: ROOT_DIR, stdio: 'inherit' });
}

function createZipArchive(sourceDir, zipPath) {
  if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
  }
  if (process.platform === 'win32') {
    const psCmd = `Compress-Archive -Path '${sourceDir}\\*' -DestinationPath '${zipPath}' -Force`;
    execFileSync('powershell.exe', ['-NoProfile', '-Command', psCmd], { stdio: 'inherit' });
    return;
  }
  execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: sourceDir, stdio: 'inherit' });
}

console.log('[host:package] Building Astro production bundle...');
runNpmBuild();

if (!fs.existsSync(DIST_DIR) || !fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  throw new Error('Build output missing dist/index.html');
}

fs.writeFileSync(path.join(DIST_DIR, '.htaccess'), HTACCESS_CONTENT, 'utf8');
fs.mkdirSync(OUT_DIR, { recursive: true });
createZipArchive(DIST_DIR, ZIP_PATH);

const stats = fs.statSync(ZIP_PATH);
console.log(`[host:package] Created ${path.relative(ROOT_DIR, ZIP_PATH)} (${stats.size} bytes)`);
