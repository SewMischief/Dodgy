// Runs the relay on this computer, in Cloudflare's own runtime. For the checks only.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rolldown } from 'rolldown';

/** The Worker as one file. */
export async function bundle() {
  const b = await rolldown({ input: new URL('./worker.ts', import.meta.url).pathname, external: ['cloudflare:workers'], logLevel: 'warn' }), { output } = await b.generate({ format: 'esm', minify: true });
  await b.close();
  return output[0].code;
}

/** env is what the Worker is set up with. host is where it listens, and run is what to start it with (another network space, say). */
export async function serve(env, { host = '127.0.0.1', port = 8000 + Math.floor(Math.random() * 1900), run = [] } = {}) {
  const at = mkdtempSync(join(tmpdir(), 'relay-')), bin = process.env.WORKERD;
  if (!bin) throw new Error('Set WORKERD to the workerd program');
  mkdirSync(join(at, 'kept'));
  writeFileSync(join(at, 'worker.js'), await bundle());
  writeFileSync(join(at, 'all.capnp'), `using Workerd = import "/workerd/workerd.capnp";
const all :Workerd.Config = (services = [(name = "main", worker = .w), (name = "internet", network = (allow = ["public", "private"])), (name = "kept", disk = (path = "${join(at, 'kept')}", writable = true))], sockets = [(name = "http", address = "${host}:${port}", http = (), service = "main")]);
const w :Workerd.Worker = (modules = [(name = "worker.js", esModule = embed "worker.js")], compatibilityDate = "2026-12-01",
  durableObjectNamespaces = [(className = "Room", uniqueKey = "room", enableSql = true), (className = "Files", uniqueKey = "files", enableSql = true)], durableObjectStorage = (localDisk = "kept"),
  bindings = [(name = "ROOM", durableObjectNamespace = "Room"), (name = "FILES", durableObjectNamespace = "Files")${Object.entries(env).map(([k, v]) => `, (name = "${k}", text = ${JSON.stringify(v)})`).join('')}]);
`);
  const [cmd, ...args] = [...run, bin, 'serve', join(at, 'all.capnp')], p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => (log += d));
  const stop = () => {
    const clean = () => rmSync(at, { recursive: true, force: true });
    if (p.exitCode !== null) return clean();
    p.once('exit', clean);
    p.kill('SIGKILL'); // it keeps nothing worth saving
  };
  for (let i = 0; i < 100; i++) {
    if (p.exitCode !== null) break;
    if (await up(run, host, port)) return { port, pid: p.pid, log: () => log, stop };
    await new Promise((r) => setTimeout(r, 50));
  }
  stop();
  throw new Error('The relay didn’t start: ' + log);
}
const up = (run, host, port) => (run.length ? new Promise((r) => setTimeout(() => r(true), 800)) : fetch(`http://${host}:${port}/nothing-here`).then(() => true, () => false));
