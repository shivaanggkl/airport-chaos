import { existsSync, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

type Asset = { size: number; mtimeMs: number; hash: string; gzip?: number };
const directory = fileURLToPath(new URL('../dist/static-gzip/', import.meta.url));
const indexPath = join(directory, 'index.json');
const assets = new Map<string, Asset>(existsSync(indexPath)
  ? Object.entries(JSON.parse(readFileSync(indexPath, 'utf8'))) : []);

export function acceptsGzip(header = ''): boolean {
  let wildcard = false;
  for (const item of header.toLowerCase().split(',')) {
    const [coding, weight] = item.trim().split(/\s*;\s*/);
    const allowed = weight === undefined || Number(weight.replace(/^q\s*=\s*/, '')) > 0;
    if (coding === 'gzip') return allowed;
    if (coding === '*') wildcard = allowed;
  }
  return wildcard;
}

export async function staticAsset(root: string, path: string, file: AssetStat, response: ServerResponse) {
  const raw = { path, length: file.size };
  const asset = assets.get(relative(root, path));
  // A web-only rebuild can leave the previous server bundle in place.
  if (!asset || asset.size !== file.size || asset.mtimeMs !== file.mtimeMs) return raw;
  const headers = response.req.headers;
  if (asset.gzip) response.appendHeader('Vary', 'Accept-Encoding');
  if (response.getHeader('Cache-Control') !== 'no-store') {
    const tag = '"' + asset.hash + '"';
    response.setHeader('ETag', 'W/' + tag);
    if (headers['if-none-match']?.split(',').some(t => t.trim().replace(/^W\//, '') === tag || t.trim() === '*')) {
      response.writeHead(304);
      response.end();
      return;
    }
  }
  if (!asset.gzip || headers.range || !acceptsGzip(headers['accept-encoding'])) return raw;
  const compressed = join(directory, asset.hash + '.gz');
  if ((await stat(compressed).catch(() => undefined))?.size !== asset.gzip) return raw;
  response.setHeader('Content-Encoding', 'gzip');
  return { path: compressed, length: asset.gzip };
}

type AssetStat = Pick<Asset, 'size' | 'mtimeMs'>;
