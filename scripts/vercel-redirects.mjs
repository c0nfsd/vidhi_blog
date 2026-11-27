/*
 * Vercel ignores public/_redirects (that's a Netlify/Cloudflare format), so the same 301s are
 * written into vercel.json. The migration script calls this; it can also be run on its own:
 *   node scripts/vercel-redirects.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** `/from /to 301` lines → Vercel redirect rules (`*` → `:path*`, `:splat` → `:path`). */
export function toVercel(lines) {
  return lines
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [from, to, code = '301'] = l.split(/\s+/);
      const wild = from.endsWith('/*');
      return {
        source: wild ? from.replace(/\/\*$/, '/:path*') : from,
        destination: to.replace(':splat', ':path'),
        permanent: code === '301' || code === '308',
      };
    });
}

export async function writeVercelJson(redirectLines) {
  const file = path.join(ROOT, 'vercel.json');
  let config = {};
  try {
    config = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {}
  config = { $schema: 'https://openapi.vercel.sh/vercel.json', ...config, redirects: toVercel(redirectLines) };
  await fs.writeFile(file, JSON.stringify(config, null, 2) + '\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lines = (await fs.readFile(path.join(ROOT, 'public', '_redirects'), 'utf8')).split('\n');
  await writeVercelJson(lines);
  console.log('vercel.json redirects written');
}
