// Fails if any inline <script> or <style> in dist/ is missing from its page's CSP meta tag.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist';
let bad = 0;
for (const page of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(join(dir, page), 'utf8');
  const csp = html.match(/<meta http-equiv="content-security-policy" content="([^"]*)"/i)?.[1];
  if (!csp) {
    console.error(`${page}: no CSP meta tag`);
    bad++;
    continue;
  }
  for (const [, tag, , body] of html.matchAll(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    if (!body.trim()) continue;
    const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
    if (!csp.includes(hash)) {
      console.error(`${page}: inline <${tag}> not allowed by the CSP (add ${hash}): ${body.trim().slice(0, 60)}`);
      bad++;
    }
  }
}
if (bad) process.exit(1);
console.log('CSP covers every inline script and style');
