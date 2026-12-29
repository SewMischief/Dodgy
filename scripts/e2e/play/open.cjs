// Opens the game's own page (play.html) for the checks in this folder: run.cjs, and the ones that use real touches.
// It builds the page once into a temporary folder, unminified and with a way in (__ev), so a check can read and set the
// game's own names. The app's builds never have that.
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { extname, join, resolve } = require('node:path');
const { tmpdir } = require('node:os');

const root = resolve(__dirname, '../../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

const APP = `<!doctype html><style>body{margin:0}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><script>
onmessage = (e) => (e.data.play === 'ready' ? e.source.postMessage({ play: 'setup', setup }, '*') : (said = e.data.play));
</script>`;

async function serve() {
  const out = mkdtempSync(join(tmpdir(), 'play-check-'));
  const { build } = await import('vite');
  await build({
    root,
    base: './',
    configFile: false,
    logLevel: 'error',
    build: { outDir: out, emptyOutDir: true, minify: false, rolldownOptions: { input: join(root, 'play.html') } },
    plugins: [{
      name: 'way-in',
      transform(code, id) {
        if (id.endsWith('/src/play/game.js')) return code + '\nglobalThis.THREE = THREE;\nglobalThis.__ev = (s) => eval(s);\n';
        if (id.endsWith('/src/play/main.ts')) return code + '\nglobalThis.__alone = alone;\n';
      },
    }],
  });
  const server = createServer((req, res) => {
    try {
      const file = new URL(req.url, 'http://x').pathname;
      // What the app does (PlayGame.tsx), for a check that brings its own fields: window.setup goes in when the game is ready.
      const body = file === '/app.html' ? APP : readFileSync(join(out, file));
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/play.html`, stop: () => (server.closeAllConnections(), server.close(), rmSync(out, { recursive: true, force: true })) };
}

// The game is up once its cover is gone, and everyone's there once you have your own arms and marker: those come last.
const up = () => globalThis.__ev && !document.getElementById('load') && globalThis.__ev('!!hand');

module.exports.launch = async () => {
  const site = await serve();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  return {
    close: () => browser.close().finally(site.stop),
    /** A page that runs what it's given inside the game. `open()` loads the game fresh, keeping what it saved. */
    async page(options) {
      const page = await (await browser.newContext(options)).newPage();
      page.on('pageerror', (e) => console.log('ERR', e.message, (e.stack || '').split('\n')[1]));
      page.on('console', (m) => m.type() === 'error' && console.log('CON', m.text().slice(0, 300)));
      const inPage = page.evaluate.bind(page);
      page.evaluate = (what, arg) => inPage((s) => globalThis.__ev(s), typeof what === 'function' ? `(${what})(${JSON.stringify(arg) ?? ''})` : what);
      page.until = (what) => page.waitForFunction((s) => globalThis.__ev(s), what, { polling: 50, timeout: 60000 });
      page.open = async () => {
        await page.goto(site.url, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(up, null, { polling: 100 });
      };
      /** The game inside a page that acts as the app. `change` gets the standalone setup and returns what the app would send. */
      page.openInApp = async (change) => {
        await page.open();
        const setup = await inPage(() => globalThis.__alone);
        await page.goto(new URL('app.html', site.url).href);
        await inPage((s) => {
          window.setup = s;
          const f = document.createElement('iframe');
          f.src = './play.html#field';
          document.body.append(f);
        }, change(setup));
        const frame = await (await page.waitForSelector('iframe')).contentFrame();
        await frame.waitForFunction(up, null, { polling: 100 });
        return { frame, ev: (s) => frame.evaluate((x) => globalThis.__ev(x), s), said: () => inPage(() => window.said) };
      };
      return page;
    },
  };
};
