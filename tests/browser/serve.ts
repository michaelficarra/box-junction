import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE } from './site.ts';

// Serves `dist` in the way that GitHub Pages does: under a sub-path, with a plain 404 for anything that is not there.
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const root = fileURLToPath(new URL('../../dist/', import.meta.url));
const { port, pathname: base } = new URL(SITE);

async function find(url: string): Promise<{ path: string; body: Buffer } | null> {
  const { pathname } = new URL(url, SITE);
  if (!pathname.startsWith(base)) return null;
  const path = join(root, normalize(`/${pathname.slice(base.length) || 'index.html'}`));
  try {
    return { path, body: await readFile(path) };
  } catch {
    return null;
  }
}

createServer((request, response) => {
  void find(request.url ?? '/').then(file => {
    if (file) response.writeHead(200, { 'content-type': TYPES[extname(file.path)] ?? 'application/octet-stream' }).end(file.body);
    else response.writeHead(404, { 'content-type': 'text/html' }).end('<!DOCTYPE html><title>Not found</title>');
  });
}).listen(Number(port));
