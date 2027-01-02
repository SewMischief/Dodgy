# A pretend phone network for online.cjs. Two phones and the relay each get a network space of their own, and this joins them: it delays and drops real packets on the way.
# pretend-net.py SLOT '{"relay": [ms, jitter, percent lost, how many in a row], "direct": the same, or null}'     Needs root.
# The spaces are a, b, and c with the slot after it, at 10.slot.0.1, .2, and .3. While it runs, a line on stdin changes things: {"cut": "a"}, {"cut": ""}, or a new "relay" or "direct".
import atexit, ctypes, fcntl, heapq, json, os, random, select, struct, subprocess, sys, time
S, WAYS = sys.argv[1], json.loads(sys.argv[2])
libc, cut = ctypes.CDLL(None, use_errno=True), ''
def sh(c): subprocess.run(c, shell=True, check=True)
def space(name, ip):
    subprocess.run(f'ip netns del {name} 2>/dev/null', shell=True); sh(f'ip netns add {name}')
    here, there = os.open('/proc/self/ns/net', os.O_RDONLY), os.open('/var/run/netns/' + name, os.O_RDONLY)
    if libc.setns(there, 0x40000000): raise OSError(ctypes.get_errno())
    f = os.open('/dev/net/tun', os.O_RDWR | os.O_NONBLOCK)
    fcntl.ioctl(f, 0x400454ca, struct.pack('16sH', b'net0', 0x0001 | 0x1000))
    sh(f'ip addr add {ip}/24 dev net0; ip link set net0 up mtu 1400; ip link set lo up; ip route add default dev net0')
    libc.setns(here, 0x40000000); os.close(here); os.close(there)
    return f
ends = [space(n + S, f'10.{S}.0.{i + 1}') for i, n in enumerate('abc')]
atexit.register(lambda: [subprocess.run(f'ip netns del {n}{S}', shell=True) for n in 'abc'])
print('up', flush=True)
q, n, last, losing, rnd = [], 0, {}, {}, random.Random(7)
po = select.poll()
for f in ends + [0]: po.register(f, select.POLLIN)
while True:
    now = time.monotonic(); wait = 1000 if not q else max(0, (q[0][0] - now) * 1000)
    for fd, ev in po.poll(wait):
        if fd == 0:
            line = sys.stdin.readline()
            if not line: sys.exit()
            m = json.loads(line); cut = m.pop('cut', cut); WAYS.update(m); continue
        i = ends.index(fd)
        try:
            while True:
                p = os.read(fd, 2048); j = p[19] - 1
                if p[0] >> 4 != 4 or not 0 <= j <= 2 or p[18] != 0: continue
                way = WAYS['relay' if 2 in (i, j) else 'direct']
                if not way or cut and 'abc'.index(cut) in (i, j): continue
                ms, jitter, lost, row = way; h = (p[0] & 15) * 4; k = (i, j, p[9], p[h:h + 4])
                # losses come in a row: once one is lost, the next is too with this chance, and the share lost overall stays the same
                stay = 1 - 1 / row if row > 1 else 0; lost /= 100
                losing[k] = rnd.random() < (stay if losing.get(k) else lost * (1 - stay) / (1 - lost))
                if losing[k]: continue
                # mostly a little late, now and then a lot, and never out of order, which is how a phone's radio behaves
                t = max(time.monotonic() + ms / 1e3 + (min(rnd.expovariate(1e3 / jitter), jitter * 8 / 1e3) if jitter else 0), last.get(k, 0)); last[k] = t
                n += 1; heapq.heappush(q, (t, n, ends[j], p))
        except BlockingIOError: pass
    now = time.monotonic()
    while q and q[0][0] <= now:
        _, _, out, p = heapq.heappop(q)
        try: os.write(out, p)
        except OSError: pass
