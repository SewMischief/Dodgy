// Runs the relay on this computer, in Cloudflare's own runtime. For the checks only.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rolldown } from 'rolldown';

/** The Worker as one file. For a check, idle is how many ms with no touch stop a match, in place of 10 minutes. */
export async function bundle(idle) {
  const sooner = { name: 'sooner', transform: (code, id) => (id.endsWith('/rules.ts') ? code.replace('10 * 60_000', idle) : undefined) };
  const b = await rolldown({ input: new URL('./worker.ts', import.meta.url).pathname, external: ['cloudflare:workers'], logLevel: 'warn', plugins: idle ? [sooner] : [] }), { output } = await b.generate({ format: 'esm', minify: true });
  await b.close();
  return output[0].code;
}

/** env is what the Worker is set up with. host is where it listens, and run is what to start it with (another network space, say). */
export async function serve(env, { host = '127.0.0.1', port = 8000 + Math.floor(Math.random() * 1900), run = [], idle } = {}) {
  const at = mkdtempSync(join(tmpdir(), 'relay-')), bin = process.env.WORKERD;
  if (!bin) throw new Error('Set WORKERD to the workerd program');
  mkdirSync(join(at, 'kept'));
  writeFileSync(join(at, 'worker.js'), await bundle(idle));
  writeFileSync(join(at, 'all.capnp'), `using Workerd = import "/workerd/workerd.capnp";
const all :Workerd.Config = (services = [(name = "main", worker = .w), (name = "internet", network = (allow = ["public", "private"])), (name = "kept", disk = (path = "${join(at, 'kept')}", writable = true))], sockets = [(name = "http", address = "${host}:${port}", http = (), service = "main")]);
const w :Workerd.Worker = (modules = [(name = "worker.js", esModule = embed "worker.js")], compatibilityDate = "2026-12-01",
  durableObjectNamespaces = [(className = "Room", uniqueKey = "room", enableSql = true), (className = "Files", uniqueKey = "files", enableSql = true)], durableObjectStorage = (localDisk = "kept"),
  bindings = [(name = "ROOM", durableObjectNamespace = "Room"), (name = "FILES", durableObjectNamespace = "Files")${Object.entries(env).map(([k, v]) => `, (name = "${k}", text = ${JSON.stringify(v)})`).join('')}]);
`);
  const [cmd, ...args] = [...run, bin, 'serve', join(at, 'all.capnp')];
  let p, log = '';
  const start = async () => {
    p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => (log += d));
    for (let i = 0; i < 100 && p.exitCode === null; i++) {
      if (await up(run, host, port)) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    stop();
    throw new Error('The relay didn’t start: ' + log);
  };
  const kill = (then) => {
    if (p.exitCode !== null) return then();
    p.once('exit', then);
    p.kill('SIGKILL');
  };
  const stop = () => kill(() => rmSync(at, { recursive: true, force: true }));
  /** Stops it, and starts it with all it kept, as Cloudflare does for a new version. */
  const again = async () => {
    await new Promise(kill);
    await start();
  };
  await start();
  return { port, log: () => log, stop, again };
}
const up = (run, host, port) => (run.length ? new Promise((r) => setTimeout(() => r(true), 800)) : fetch(`http://${host}:${port}/numbers`).then(() => true, () => false));
