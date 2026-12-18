// Keep HTTP variants out of the web bundle that Capacitor copies to devices.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const client = fileURLToPath(new URL('../client/dist/', import.meta.url));
const output = fileURLToPath(new URL('../server/dist/static-gzip/', import.meta.url));
rmSync(output, { recursive: true, force: true });
if (existsSync(client)) {
  mkdirSync(output);
  const index = Object.create(null);
  for (const entry of readdirSync(client, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const name = path.slice(client.length);
    const { size, mtimeMs } = statSync(path);
    const bytes = readFileSync(path);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const record = index[name] = { size, mtimeMs, hash };
    if (/\.(?:js|css|html|json|glb|svg)$/.test(name)) {
      const compressed = gzipSync(bytes);
      if (compressed.length < size) {
        writeFileSync(join(output, hash + '.gz'), compressed);
        record.gzip = compressed.length;
      }
    }
  }
  writeFileSync(join(output, 'index.json'), JSON.stringify(index));
}
