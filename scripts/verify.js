'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const failures = [];

function check(condition, message) {
  if (!condition) failures.push(message);
}

// 1. JavaScript syntax check on all app/script/test files
const jsFiles = [
  'safety-engine.js',
  'app.js',
  'src/api-client.js',
  'src/shared-nav.js',
  'src/auth-modal.js',
  'server/config.js',
  'server/db.js',
  'server/auth.js',
  'server/app.js',
  'server/index.js',
  'scripts/verify.js',
  'scripts/dev-server.js',
  'tests/safety-engine.test.js',
  'tests/server-api.test.js'
];
for (const rel of jsFiles) {
  const abs = path.join(root, rel);
  try {
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
  } catch (err) {
    failures.push(`Syntax check failed for ${rel}: ${err.stderr ? err.stderr.toString().trim() : err.message}`);
  }
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const engineJs = fs.readFileSync(path.join(root, 'safety-engine.js'), 'utf8');
const vercelJsonRaw = fs.readFileSync(path.join(root, 'vercel.json'), 'utf8');

// 2. Strict CSP & no inline scripts/styles/handlers
const scriptTags = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) || [];
for (const tag of scriptTags) {
  const hasSrc = /\bsrc\s*=\s*["'][^"']+["']/i.test(tag);
  const body = tag.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
  check(hasSrc && body.length === 0, `Inline <script> block detected in index.html: ${tag.slice(0, 80)}`);
}
check(!/\son[a-z]+\s*=/i.test(html), 'Inline event handler (on*=) detected in index.html');
check(!/\son[a-z]+\s*=/i.test(appJs), 'Inline event handler (on*=) detected in app.js');
check(!/\son[a-z]+\s*=/i.test(engineJs), 'Inline event handler (on*=) detected in safety-engine.js');
check(!/\bstyle\s*=\s*["']/i.test(html), 'Inline style="" attribute detected in index.html (breaks strict style-src)');
check(!/\bstyle\s*=\s*["']/i.test(appJs), 'Inline style="" attribute detected in app.js (breaks strict style-src)');
check(!/\.innerHTML\s*=/.test(appJs.replace(/\.innerHTML\s*=\s*''/g, '')), 'Non-empty innerHTML assignment detected in app.js');
check(!/\b(eval\s*\(|new Function\s*\(|document\.write\s*\()/.test(appJs + engineJs), 'Unsafe dynamic code execution detected');

// 3. No external runtime HTTP/HTTPS asset loads in index.html
const externalAssetMatches = html.match(/\b(src|href)\s*=\s*["']https?:\/\/[^"']+["']/gi) || [];
check(externalAssetMatches.length === 0, `External HTTP/HTTPS asset references found in index.html: ${externalAssetMatches.join(', ')}`);

// 4. Verify referenced local files exist
const localRefs = [
  'style.css',
  'safety-engine.js',
  'src/api-client.js',
  'src/shared-nav.js',
  'src/auth-modal.js',
  'app.js',
  'bear_mascot.jpg'
];
for (const ref of localRefs) {
  check(fs.existsSync(path.join(root, ref)), `Referenced local asset missing: ${ref}`);
}

// 5. DOM ID contract: every static getElementById in app.js exists in index.html
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const dynamicIds = new Set(['demo-mock-image', 'demo-image-overlay']);
for (const match of appJs.matchAll(/getElementById\('([^']+)'\)/g)) {
  const id = match[1];
  if (dynamicIds.has(id)) continue;
  check(htmlIds.has(id), `app.js references missing DOM id: #${id}`);
}

// 6. Critical CSS class contract
const requiredSelectors = [
  '.x-scenario-tab',
  '.x-inner-tab',
  '.walkthrough-banner.active',
  '.toast-notification',
  '.vault-item',
  '.slide-heading',
  '.image-shield-card',
  '.avatar-empathy.mood-warn'
];
for (const sel of requiredSelectors) {
  check(css.includes(sel), `style.css missing required selector: ${sel}`);
}
check(/\.image-shield-card\s*\{[^}]*position\s*:\s*relative/.test(css), '.image-shield-card must declare position: relative');

// 7. Vercel security headers check
let vercelConfig = null;
try {
  vercelConfig = JSON.parse(vercelJsonRaw);
} catch (err) {
  failures.push(`Invalid vercel.json: ${err.message}`);
}
if (vercelConfig) {
  const globalRule = (vercelConfig.headers || []).find((h) => h.source === '/(.*)');
  check(Boolean(globalRule), 'vercel.json missing global header rule for /(.*)');
  const headerNames = new Set(((globalRule && globalRule.headers) || []).map((h) => h.key.toLowerCase()));
  for (const requiredHeader of [
    'content-security-policy',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'permissions-policy',
    'strict-transport-security'
  ]) {
    check(headerNames.has(requiredHeader), `vercel.json missing security header: ${requiredHeader}`);
  }
  const cspHeader = ((globalRule && globalRule.headers) || []).find((h) => h.key.toLowerCase() === 'content-security-policy');
  check(
    cspHeader && (cspHeader.value.includes("connect-src 'none'") || cspHeader.value.includes("connect-src 'self'")),
    "CSP header must enforce connect-src 'none' or 'self'"
  );
  check(cspHeader && cspHeader.value.includes("script-src 'self'"), "CSP header must enforce script-src 'self'");
}

// 8. Basic secret-pattern scan across tracked-style source files
const secretPatterns = [
  /AKIA[0-9A-Z]{16}/,
  /ghp_[A-Za-z0-9]{36}/,
  /sk-[A-Za-z0-9]{20,}/,
  /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/
];
const scanFiles = ['index.html', 'style.css', 'safety-engine.js', 'app.js', 'vercel.json', 'README.md', 'SAFEGUARDING_FRAMEWORK.md'];
for (const rel of scanFiles) {
  const content = fs.readFileSync(path.join(root, rel), 'utf8');
  for (const pattern of secretPatterns) {
    check(!pattern.test(content), `Potential secret pattern ${pattern} detected in ${rel}`);
  }
}

// 9. Verify no Math.random used for security IDs/hashes
check(!/\bMath\.random\s*\(/.test(appJs + engineJs), 'Math.random() detected; use Web Crypto instead');

if (failures.length > 0) {
  console.error('VERIFICATION FAILED:');
  for (const msg of failures) console.error(`  - ${msg}`);
  process.exit(1);
}

console.log('VERIFICATION PASSED: syntax, CSP, DOM-ID contracts, CSS contracts, headers, and static security checks OK.');
