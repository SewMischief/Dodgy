/**
 * Home page icons, drawn as simple line pictures. Each theme colors them its own way
 * (soft paper, the theme's bunker colors). Dark themes get a colored border so the icon
 * stands out from the background.
 */
export type HomeIcon = 'build' | 'review' | 'play' | 'scout' | 'stats' | 'sandbox' | 'library' | 'archive';

type Pal = {
  line: string; frame?: string; paper: string; grid: string; tri: string; triLine?: string;
  can: string; canLine: string; cap: string; spot: string; arrow: string; ruler: string; rulerLine?: string;
  capF: string; third: string; thirdLine: string; maroon: string;
};
const P: Record<string, Pal> = {
 lodge:{line:'#3a3128',frame:'#b8925a',paper:'#efe7d6',grid:'#ddd2bc',tri:'#dfe4d8',triLine:'#3f5a49',can:'#e6cdbd',canLine:'#9a5b3e',cap:'#3f5a49',spot:'#9a5b3e',arrow:'#6b5640',ruler:'#e2cfa8',rulerLine:'#8a6c40',capF:'#dfe4d8',third:'#ece0c6',thirdLine:'#8a6c40',maroon:'#5e2a2a'},
 clear:{line:'#3b3630',frame:'#1d4ed8',paper:'#fcfaf6',grid:'#e6e0d6',tri:'#e8eefc',triLine:'#1d4ed8',can:'#f6d5d9',canLine:'#c8102e',cap:'#1f5fbf',spot:'#c8102e',arrow:'#615a52',ruler:'#f1e6cf',rulerLine:'#8a7a5a',capF:'#dbe4f6',third:'#e6f0e4',thirdLine:'#3f7a4a',maroon:'#7a1a2a'},
 lodgeday:{line:'#2e261d',frame:'#3f5a49',paper:'#fbf7ef',grid:'#e2d8c6',tri:'#e2e9dc',triLine:'#3f5a49',can:'#f6d5d9',canLine:'#c8102e',cap:'#1f5fbf',spot:'#c8102e',arrow:'#7a6c5a',ruler:'#efe2c8',rulerLine:'#8a6a3c',capF:'#e4ecf8',third:'#f1e4d2',thirdLine:'#8a5a3c',maroon:'#6a2a30'},
 sunmax:{line:'#111111',frame:'#111111',paper:'#ffffff',grid:'#e6e6e6',tri:'#fff4cc',triLine:'#111111',can:'#fff4cc',canLine:'#111111',cap:'#e8b30d',spot:'#111111',arrow:'#555555',ruler:'#fff4cc',rulerLine:'#111111',capF:'#fff4cc',third:'#f2f2f2',thirdLine:'#111111',maroon:'#111111'},
 dbs:{line:'#0f1012',frame:'#ff7a00',paper:'#dbe2c3',grid:'#c4ccab',tri:'#ffe0c2',triLine:'#ff7a00',can:'#ffd2a8',canLine:'#ff5a10',cap:'#0f1012',spot:'#ff7a00',arrow:'#3a3b3e',ruler:'#ffe0c2',rulerLine:'#ff7a00',capF:'#ffe0c2',third:'#e9ecdc',thirdLine:'#0f1012',maroon:'#ff2a13'},
 eink:{line:'#111111',frame:'#111111',paper:'#f4f2ea',grid:'#dcd8cc',tri:'#f4f2ea',triLine:'#111111',can:'#f4f2ea',canLine:'#111111',cap:'#111111',spot:'#111111',arrow:'#555555',ruler:'#ebe8de',rulerLine:'#111111',capF:'#ebe8de',third:'#ebe8de',thirdLine:'#111111',maroon:'#111111'},
 whiteblack:{line:'#111111',frame:'#ffffff',paper:'#ffffff',grid:'#e0e0e0',tri:'#f2f2f2',triLine:'#111111',can:'#f2f2f2',canLine:'#111111',cap:'#555555',spot:'#111111',arrow:'#777777',ruler:'#eeeeee',rulerLine:'#111111',capF:'#eeeeee',third:'#f2f2f2',thirdLine:'#111111',maroon:'#333333'},
};

const svg = (b: string) =>`<svg viewBox="0 0 100 100" style="overflow:visible" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const G = (k: Pal, x = 10, y = 10, w = 80, h = 80) =>`<rect x=${x} y=${y} width=${w} height=${h} rx=5 fill="${k.paper}" stroke="${k.frame||k.line}"/>`;
const grid = (k: Pal) =>`<path d="M10 26h80M10 42h80M10 58h80M10 74h80M26 10v80M42 10v80M58 10v80M74 10v80" stroke="${k.grid}" stroke-width=1.5 />`;
const ICONS: Record<HomeIcon, (k: Pal) => string> = {
 // Sandbox: a field with a sand dune, a can, a dorito, a ball, a dotted lane, and a little shovel.
 sandbox: (k) => svg(`<rect x=8 y=14 width=84 height=64 rx=7 fill="${k.paper}" stroke="${k.frame||k.line}"/>
 <path d="M8 62Q29 52 50 60T92 56V71Q92 78 85 78H15Q8 78 8 71Z" fill="${k.ruler}" stroke="${k.line}" stroke-width=3.5 />
 <rect x=20 y=28 width=11 height=18 rx=4 fill="${k.can}" stroke="${k.canLine}" stroke-width=3.5 /><path d="M48 46L57 28L66 46Z" fill="${k.can}" stroke="${k.canLine}" stroke-width=3.5 />
 <circle cx=76 cy=34 r=6 fill="${k.cap}" stroke="${k.cap}" stroke-width=2 /><path d="M34 37Q45 23 55 26" stroke="${k.cap}" stroke-width=3 stroke-dasharray="2 6"/>
 <path d="M76 52l15-30" stroke="${k.line}" stroke-width=3.5 /><path d="M71 50q-3 11 5 15q8 3 11-8z" fill="${k.rulerLine||k.arrow}" stroke="${k.line}" stroke-width=3 />`),
 // Library: three books on a shelf (a roster book, a rule book, a kit book), one leaning.
 library: (k) => svg(`<rect x=14 y=22 width=16 height=60 rx=3 fill="${k.can}" stroke="${k.canLine}" stroke-width=4 /><path d="M18 34h8M18 40h8" stroke="${k.canLine}" stroke-width=3 />
 <rect x=34 y=16 width=18 height=66 rx=3 fill="${k.capF}" stroke="${k.cap}" stroke-width=4 /><path d="M38 30h10M38 36h10" stroke="${k.cap}" stroke-width=3 />
 <rect x=56 y=28 width=14 height=54 rx=3 fill="${k.third}" stroke="${k.thirdLine}" stroke-width=4 />
 <g transform="rotate(18 78 82)"><rect x=72 y=30 width=13 height=52 rx=3 fill="${k.tri}" stroke="${k.triLine||k.line}" stroke-width=4 /></g>
 <path d="M6 84h88" stroke="${k.line}" stroke-width=6 />`),
 // Archive: a storage box with a lid and a label, a field sheet peeking out.
 archive: (k) => svg(`<rect x=22 y=14 width=48 height=30 rx=3 fill="${k.paper}" stroke="${k.frame||k.line}" stroke-width=4 transform="rotate(-8 46 29)"/><path d="M30 22h26M30 30h18" stroke="${k.grid}" stroke-width=3 transform="rotate(-8 46 29)"/>
 <rect x=10 y=36 width=80 height=14 rx=4 fill="${k.tri}" stroke="${k.triLine||k.line}" stroke-width=4 /><path d="M16 50v30q0 6 6 6h56q6 0 6-6V50" fill="${k.ruler}" stroke="${k.rulerLine||k.line}" stroke-width=4 />
 <rect x=38 y=60 width=24 height=12 rx=3 fill="#fff" stroke="${k.canLine}" stroke-width=3.5 />`),
 build: (k) => {const L=k.line,t=Array.from({length:10},(_,i)=>`M${-32+6*(i+1)} -5.5v${i%2?4:6}`).join('');return svg(`${G(k)}${grid(k)}
 <path d="M18 82V44l38 38z" fill="${k.tri}" stroke="${k.triLine||L}"/><path d="M26 74V62l12 12z" stroke="${k.triLine||L}"/>
 <rect x=22 y=16 width=14 height=22 rx=5 fill="${k.can}" stroke="${k.canLine}"/><path d="M23 22c3-4 9-4 12 0" stroke="${k.cap}" stroke-width=4 />
 <rect x=64 y=42 width=14 height=22 rx=5 stroke="${k.spot}" stroke-width=3 stroke-dasharray="3 3" stroke-linecap=butt />
 <path d="M40 28C52 26 58 30 62 38" stroke="${k.arrow}" stroke-width=3 /><path d="M56 37l6 3 1-7" stroke="${k.arrow}" stroke-width=3 />
 <g transform="translate(70 24) rotate(35)"><rect x=-32 y=-5.5 width=64 height=11 rx=2 fill="${k.ruler}" stroke="${k.rulerLine||L}" stroke-width=3.5 /><path d="${t}" stroke="${k.rulerLine||L}" stroke-width=2 /></g>`)},
 review: (k) => svg(`<rect x=6 y=14 width=70 height=56 rx=5 fill="${k.paper}" stroke="${k.frame||k.line}"/><path d="M41 14v56" stroke="${k.line}" stroke-width=3 stroke-dasharray="4 6"/>
 <path d="M16 30l6-8 6 8z" fill="${k.can}" stroke="${k.canLine}" stroke-width=4 /><rect x=52 y=24 width=8 height=13 rx=3 fill="${k.can}" stroke="${k.canLine}" stroke-width=4 /><circle cx=20 cy=56 r=3 fill="${k.cap}" stroke="${k.cap}"/>
 <circle cx=62 cy=58 r=18 fill="#fff" stroke="${k.triLine||k.line}"/><path d="M55 64l6-12 6 12z" fill="${k.can}" stroke="${k.canLine}" stroke-width=4 /><path d="M75 71l17 17" stroke="${k.arrow}" stroke-width=9 />`),
 play: (k) => svg(`<rect x=8 y=18 width=84 height=64 rx=6 fill="${k.paper}" stroke="${k.frame||k.line}"/><path d="M50 18v64" stroke="${k.line}" stroke-width=3 stroke-dasharray="4 6"/>
 <rect x=8 y=42 width=6 height=16 fill="${k.line}" stroke="${k.line}" stroke-width=3 /><path d="M14 48C24 36 30 32 36 32M14 52c8 10 12 14 16 15" stroke="${k.arrow}" stroke-width=3 stroke-dasharray="3 5"/>
 <circle cx=40 cy=32 r=6 fill="${k.cap}" stroke="#fff" stroke-width=2.5 /><circle cx=34 cy=68 r=6 fill="${k.cap}" stroke="#fff" stroke-width=2.5 /><circle cx=66 cy=40 r=5 fill="${k.can}" stroke="${k.canLine}" stroke-width=3 />`),
 scout: (k) => svg(`<rect x=18 y=14 width=64 height=78 rx=8 fill="${k.paper}" stroke="${k.frame||k.line}"/><rect x=36 y=8 width=28 height=12 rx=4 fill="${k.ruler}" stroke="${k.rulerLine||k.line}"/>
 <circle cx=36 cy=40 r=5 stroke="${k.cap}"/><circle cx=62 cy=66 r=5 stroke="${k.cap}"/><path d="M40 44l18 18" stroke="${k.arrow}" stroke-dasharray="4 6"/><path d="M56 36l10 10M66 36L56 46" stroke="${k.canLine}"/>`),
 stats: (k) => {
  // Three-slice pie (blue slice pulled out), four bars and a big maroon trend arrow running past the paper.
  const cx = 32, cy = 34, r = 19;
  const sl = (p0: number, p1: number, f: string, c: string, dx = 0, dy = 0) => {
    const a0 = 2 * Math.PI * p0, a1 = 2 * Math.PI * p1;
    return `<path transform="translate(${dx} ${dy})" d="M${cx} ${cy}L${cx + r * Math.sin(a0)} ${cy - r * Math.cos(a0)}A${r} ${r} 0 ${p1 - p0 > 0.5 ? 1 : 0} 1 ${cx + r * Math.sin(a1)} ${cy - r * Math.cos(a1)}z" fill="${f}" stroke="${c}" stroke-width=3 />`;
  };
  const pie = sl(0, 0.5, k.can, k.canLine) + sl(0.5, 0.75, k.third, k.thirdLine) + sl(0.75, 1, k.capF, k.cap, -5, -4);
  const H = [30, 46, 38, 56], fills = ['#dcd4f7', k.capF, k.third, '#d1efe7'], strokes = ['#6f5ad0', k.cap, k.thirdLine, '#1f9d84'];
  const bars = H.map((h, i) => `<rect x=${40 + i * 13} y=${82 - h} width=9 height=${h} rx=3 fill="${fills[i]}" stroke="${strokes[i]}" stroke-width=4 />`).join('') + `<path d="M34 82h58" stroke="${k.line}" stroke-width=4 />`;
  const pts = [[4, 90], [30, 80], [50, 86], [96, 46]], c = k.maroon;
  const [a, b] = pts.slice(-2), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hd = 14;
  const p1 = [b[0] - hd * Math.cos(ang - 0.5), b[1] - hd * Math.sin(ang - 0.5)], p2 = [b[0] - hd * Math.cos(ang + 0.5), b[1] - hd * Math.sin(ang + 0.5)];
  const line = `<path d="M${pts.map((p) => p.join(' ')).join('L')}" stroke="${c}" stroke-width=7.5 />` + pts.slice(0, -1).map((p) => `<circle cx=${p[0]} cy=${p[1]} r=5.2 fill="#fff" stroke="${c}" stroke-width=4 />`).join('') + `<path d="M${p1.join(' ')}L${b.join(' ')}L${p2.join(' ')}" stroke="${c}" stroke-width=7.5 />`;
  return svg(`${G(k)}${grid(k)}${pie}${bars}${line}`);
 },
};

/** The SVG markup for one home icon in the given theme. */
export function homeIconSvg(icon: HomeIcon, theme: string | undefined): string {
  return ICONS[icon](P[theme ?? 'lodgeday'] ?? P.lodgeday);
}
