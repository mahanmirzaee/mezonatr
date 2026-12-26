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
const srcDir = path.join(root, 'assets', 'product-images');
const outDir = path.join(root, 'apps', 'web', 'public', 'products');

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (entry.name.endsWith('.jpg.b64')) files.push(full);
  }
  return files;
}

if (!existsSync(srcDir)) {
  console.log('product-images: no encoded assets found, skipping');
  process.exit(0);
}

const files = await walk(srcDir);
let written = 0;
for (const file of files) {
  const rel = path.relative(srcDir, file).replace(/\.b64$/, '');
  const target = path.join(outDir, rel);
  const decoded = Buffer.from(await readFile(file, 'utf8'), 'base64');
  if (existsSync(target)) {
    const current = await readFile(target);
    if (current.equals(decoded)) continue;
  }
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, decoded);
  written += 1;
}
console.log(`product-images: ${files.length} photos ready (${written} written)`);
