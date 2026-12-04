// serve.ts — a tiny local static server for playing Starlane Survey
// during development: `node serve.ts` serves game/ on port 8080
// (or --port N). Development convenience only; the game itself is
// plain files that any static server can host.

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = resolve(fileURLToPath(new URL('./game', import.meta.url)));
const args = process.argv.slice(2);
const portFlag = args.indexOf('--port');
const requestedPort = portFlag === -1 ? 8080 : Number(args[portFlag + 1]);
const port = Number.isInteger(requestedPort) && requestedPort > 0 && requestedPort < 65536
  ? requestedPort : 8080;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

function serveFile(requestPath: string, respond: (status: number, type: string, body?: string) => void, stream: (file: string, size: number, type: string) => void): void {
  let pathname = requestPath;
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(gameRoot, normalize(pathname)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) {
    respond(403, 'text/plain', 'forbidden');
    return;
  }
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a file');
    stream(file, stats.size, MIME_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream');
  } catch {
    respond(404, 'text/plain', 'not found');
  }
}

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  serveFile(pathname,
    (status, type, body) => {
      response.writeHead(status, { 'content-type': type }).end(body ?? '');
    },
    (file, size, type) => {
      response.writeHead(200, {
        'content-type': type,
        'content-length': size,
        'cache-control': 'no-store',
      });
      if (request.method === 'HEAD') {
        response.end();
        return;
      }
      createReadStream(file).pipe(response);
    });
}).listen(port, '127.0.0.1', () => {
  console.log(`Starlane Survey is serving game/ on port ${port}`);
});
