import {createReadStream, existsSync, statSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, join, resolve} from 'node:path';

const soundPreview = process.argv.includes('--sound');
const localOnly = soundPreview || process.argv.includes('--local');
const PORT = soundPreview ? 0 : Number(process.env.PREVIEW_PORT || 4321);
const HOST = '127.0.0.1';
const OUT_DIR = resolve(process.cwd(), 'out');
const UPSTREAM = 'https://wenyuecheng.cn';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function resolveStatic(pathname) {
  const clean = decodeURIComponent(pathname.split('?')[0]);
  const safe = resolve(OUT_DIR, '.' + clean);
  if (safe !== OUT_DIR && !safe.startsWith(OUT_DIR + '/')) return null;
  if (existsSync(safe) && statSync(safe).isFile()) return safe;
  const index = join(safe, 'index.html');
  if (existsSync(index) && statSync(index).isFile()) return index;
  const html = `${safe}.html`;
  if (existsSync(html) && statSync(html).isFile()) return html;
  return null;
}

const server = createServer(async (req, res) => {
  const url = req.url || '/';
  if (localOnly) res.setHeader('Cache-Control', 'no-store');
  if (localOnly && url.startsWith('/api/')) {
    res.writeHead(401, {'Content-Type': 'application/json'});
    res.end('{}');
    return;
  }
  if (url.startsWith('/api/portal/')) {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const name of ['content-type', 'authorization', 'cookie', 'accept']) {
        const value = req.headers[name];
        if (typeof value === 'string') headers.set(name, value);
      }
      headers.set('origin', UPSTREAM);
      const upstream = await fetch(`${UPSTREAM}${url}`, {
        method: req.method,
        headers,
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
      });
      const outHeaders = {};
      upstream.headers.forEach((value, key) => {
        if (!['content-encoding', 'transfer-encoding', 'content-length', 'connection'].includes(key.toLowerCase())) {
          outHeaders[key] = value;
        }
      });
      const data = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(upstream.status, outHeaders);
      res.end(data);
    } catch (error) {
      res.writeHead(502, {'Content-Type': 'application/json; charset=utf-8'});
      res.end(JSON.stringify({error: 'Local preview proxy failed', detail: String(error)}));
    }
    return;
  }

  const file = resolveStatic(url);
  if (!file) {
    const notFound = join(OUT_DIR, '404.html');
    res.writeHead(404, {'Content-Type': 'text/html; charset=utf-8'});
    if (existsSync(notFound)) createReadStream(notFound).pipe(res);
    else res.end('Not found');
    return;
  }

  const stat = statSync(file);
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(range);
    if (m) {
      const start = Number(m[1]);
      const end = Math.min(m[2] ? Number(m[2]) : stat.size - 1, stat.size - 1);
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
      });
      createReadStream(file, {start, end}).pipe(res);
      return;
    }
  }

  res.writeHead(200, {'Content-Type': type, 'Content-Length': String(stat.size), 'Accept-Ranges': 'bytes'});
  createReadStream(file).pipe(res);
});

server.listen(PORT, HOST, async () => {
  const origin = `http://${HOST}:${server.address().port}`;
  if (!soundPreview) {
    console.log(localOnly ? `Local-only preview at ${origin}/` :
      `Preview server running at ${origin}/ (proxying /api/portal/* -> ${UPSTREAM})`);
    return;
  }

  // Disposable Chrome profile. Never change autoplay in the user's everyday browser.
  let browser;
  try {
    const {chromium} = await import('@playwright/test');
    browser = await chromium.launch({
      channel: 'chrome',
      headless: false,
      chromiumSandbox: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    });
    browser.once('disconnected', () => server.close());
    const page = await browser.newPage({viewport: null, serviceWorkers: 'block'});
    page.once('close', () => void browser.close());
    await page.context().route('**/*', route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.goto(origin + '/zh/', {waitUntil: 'domcontentloaded'});
    console.log('Local audio preview ready. Close the preview window to exit.');
  } catch (error) {
    await browser?.close();
    server.close();
    throw error;
  }
});
