import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { exec } from 'node:child_process';

const PORT = Number(process.env.PORT ?? 5175);
const HTML = 'dist/ui.html';

if (!existsSync(HTML)) {
  console.error('[dev:ui] dist/ui.html is missing. Run "pnpm build" first.');
  process.exit(1);
}

const server = createServer(async (req, res) => {
  const requestUrl = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  const pathname = requestUrl.pathname;
  if (pathname === '/' || pathname === '/index.html') {
    const html = await readFile(HTML, 'utf8');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  if (pathname === '/publish') {
    const html = await readFile(new URL('./publish.html', import.meta.url), 'utf8');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  if (pathname === '/icon.png') {
    const icon = await readFile(new URL('../assets/icon.png', import.meta.url));
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
    res.end(icon);
    return;
  }
  if (pathname === '/frame') {
    const width = Math.min(720, Math.max(320, Number(requestUrl.searchParams.get('width') ?? 360)));
    const fixture = requestUrl.searchParams.get('fixture') ?? 'default';
    const theme = requestUrl.searchParams.get('theme') === 'dark' ? 'dark' : 'light';
    const src = `/?fixture=${encodeURIComponent(fixture)}&theme=${theme}&mock=1`;
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>Font Swap frame</title>` +
        `<style>html,body{margin:0;background:#888}iframe{display:block;width:${width}px;height:640px;border:0;background:#fff}</style>` +
        `</head><body><iframe title="Font Swap at ${width}px" src="${src}"></iframe>` +
        `<script>` +
        `const frame=document.querySelector('iframe');` +
        `window.addEventListener('message',(event)=>{` +
        `const data=event.data;if(!data||data.type!=='font-swap:resize')return;` +
        `const w=Math.round(Number(data.width)),h=Math.round(Number(data.height));` +
        `if(!Number.isFinite(w)||!Number.isFinite(h))return;` +
        `frame.style.width=Math.min(1400,Math.max(320,w))+'px';` +
        `frame.style.height=Math.min(1000,Math.max(320,h))+'px';` +
        `});` +
        `</script>` +
        `</body></html>`,
    );
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('not found');
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PORT}/`;
  console.log(`[dev:ui] UI harness running at ${url}`);
  console.log('[dev:ui] Fixtures: ?fixture=default|empty|long-names|many|mixed');
  console.log('[dev:ui] Theme:    ?theme=light|dark');
  const cmd =
    process.platform === 'win32'
      ? `start "" "${url}"`
      : process.platform === 'darwin'
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => undefined);
});
