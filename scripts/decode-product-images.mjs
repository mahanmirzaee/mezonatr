// Product photos are stored base64-encoded under assets/product-images/
// because the GitHub connection used to publish this repo only carries
// UTF-8 text files. This script materializes the real JPG files into
// apps/web/public/products/ where the storefront serves them.
// It runs automatically on `npm install` (prepare) and can be re-run
// any time with `npm run images:decode`. Idempotent: unchanged files
// are left untouched.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const jobs = [
  { src: path.join(root, 'assets', 'product-images'), out: path.join(root, 'apps', 'web', 'public', 'products'), ext: '.jpg.b64' },
  // Brand logo + favicon (owner's artwork), same text-only transport.
  { src: path.join(root, 'assets', 'brand'), out: path.join(root, 'apps', 'web', 'public', 'brand'), ext: '.png.b64' },
];

async function walk(dir, ext) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full, ext)));
    else if (entry.name.endsWith(ext)) files.push(full);
  }
  return files;
}

let total = 0;
let written = 0;
for (const job of jobs) {
  if (!existsSync(job.src)) continue;
  const files = await walk(job.src, job.ext);
  total += files.length;
  for (const file of files) {
    const rel = path.relative(job.src, file).replace(/\.b64$/, '');
    const target = path.join(job.out, rel);
    const decoded = Buffer.from(await readFile(file, 'utf8'), 'base64');
    if (existsSync(target)) {
      const current = await readFile(target);
      if (current.equals(decoded)) continue;
    }
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, decoded);
    written += 1;
  }
}
console.log(`brand+product assets: ${total} files ready (${written} written)`);
