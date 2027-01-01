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

// What a check uses to aim at someone, since the game itself never does: where your barrel points and its line starts, where to look to hit them, drop and leading included, and where
// a shot would land.
const TOOLS = `
const aimOf=(p=P[0])=>{const a=barrel(px(p),py(p),p.ez);return[a.yaw,a.pitch+a.lift]},bareline=p=>{const a=barrel(px(p),py(p),p.ez);return under(px(p),py(p),p.ez,a.yaw,a.pitch)};
function lookFor(p,up,yaw=view.yaw){const was=[view.yaw,view.pitch],at=v=>{view.yaw=yaw;view.pitch=v;const a=barrel(px(p),py(p),p.ez);return a.pitch+a.lift-up},flat=!third()||eyeOn;let best=0,m=9;if(flat)best=up-tipUp();else{for(let v=-1.1,l=at(v);v<1;v+=.01){const n=at(v+.01);let a=v,b=v+.01;if(l*n<0)for(let i=0;i<14;i++){const c=(a+b)/2;at(c)*l>0?a=c:b=c}const k=Math.abs(at(b));if(k<m-1e-5){m=k;best=b}l=n}}view.yaw=was[0];view.pitch=was[1];return best}
function toHit(p,e){const dx=px(e)-px(p),dy=py(e)-py(p),d=Math.max(2,hyp(dx,dy));return{d,yaw:Math.atan2(dy,dx),pitch:lookFor(p,Math.atan2(topOf(e)*.64-p.ez+bore0(),d),Math.atan2(dy,dx)),...leadTo(p,e)}}
function leadTo(p,e){const x=px(p),y=py(p);let tx=px(e),ty=py(e),d=hyp(tx-x,ty-y);for(let i=0;i<3;i++){const t=flight(d,vel(p));tx=px(e)+e.vx*t;ty=py(e)+e.vy*t;d=Math.max(2,hyp(tx-x,ty-y))}const a=Math.atan2(ty-y,tx-x);return{ay:a-(p.vy*Math.cos(a)-p.vx*Math.sin(a))/vel(p),ap:lookFor(p,Math.atan2(topOf(e)*.62-p.ez+bore0()+drop(d,vel(p)),d),a)}}
function landing(p){const[a,b]=aimOf(),V=vel(p),c=Math.cos(b),[X,Y,Z]=bareline(p),h=1/720;let x=X,y=Y,z=Z,vx=Math.cos(a)*c*V+p.vx,vy=Math.sin(a)*c*V+p.vy,vz=Math.sin(b)*V,t=0,d=0;
 for(let i=0;i<7200;i++){const k=1-KD*hyp(vx,vy,vz)*h,ax=x,ay=y,az=z;vx*=k;vy*=k;vz=vz*k-G*h;x+=vx*h;y+=vy*h;z+=vz*h;t+=h;const w=az>16?null:through(ax,ay,az,x,y,z);if(w){x=w.x;y=w.y;z=w.z}d=hyp(x-X,y-Y);if(z<=0)return{x,y,z:0,d,k:'turf'};
  for(const e of P)if(e.side&&!e.out&&z<topOf(e)&&hyp(x-e.x-e.lx*bend(e,z)-e.vx*t,y-e.y-e.ly*bend(e,z)-e.vy*t)<wide(e))return{x,y,z,d,k:'opp',e};if(w)return{x,y,z,d,k:'bunker'}}return{x,y,z,d,k:'none'}}
`;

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
        if (id.endsWith('/src/play/game.js')) return code + TOOLS + '\nglobalThis.THREE = THREE;\nglobalThis.__ev = (s) => eval(s);\n';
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
