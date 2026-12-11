/**
 * Home page icons, drawn as simple line pictures. Each theme colors them its own way
 * (soft paper, the theme's bunker colors). Dark themes get a colored border so the icon
 * stands out from the background.
 */
export type HomeIcon = 'build' | 'study' | 'play' | 'scout' | 'stats';

type Pal = {
  line: string; frame?: string; paper: string; grid: string; tri: string; triLine?: string;
  can: string; canLine: string; cap: string; spot: string; arrow: string; ruler: string; rulerLine?: string;
  capF: string; third: string; thirdLine: string; maroon: string;
};
const P: Record<string, Pal> = {
 standard:{line:'#2b3a55',frame:'#5aa2ff',paper:'#eef3fa',grid:'#d3deec',tri:'#dbe8ff',triLine:'#1f6fd1',can:'#f7c6c8',canLine:'#d71f26',cap:'#1f6fd1',spot:'#d71f26',arrow:'#7a5a3a',ruler:'#fbf3e4',rulerLine:'#7a5a3a',capF:'#cfe0f7',third:'#fbf3e4',thirdLine:'#b9862f',maroon:'#7d2233'},
 cozy:{line:'#8a5a44',paper:'#fbf1e2',grid:'#ecd9bf',tri:'#e3f0f8',triLine:'#5b97c0',can:'#fbd3c8',canLine:'#ec7b62',cap:'#78b4dc',spot:'#ec7b62',arrow:'#8a5a44',ruler:'#ffe3a3',rulerLine:'#b07a3a',capF:'#e3f0f8',third:'#fff3cf',thirdLine:'#c99a3e',maroon:'#7d2233'},
 woodsy:{line:'#2f6b4f',frame:'#e8a25a',paper:'#f6efdc',grid:'#e2d8bd',tri:'#dcebdf',triLine:'#2f6b4f',can:'#f3cdb8',canLine:'#c8643a',cap:'#2f6b4f',spot:'#c8643a',arrow:'#7a5a3a',ruler:'#e7c48d',rulerLine:'#b9772f',capF:'#dcebdf',third:'#f3e3c0',thirdLine:'#b9772f',maroon:'#6d1f2c'},
 chill:{line:'#2b8f88',paper:'#eaf7f5',grid:'#bfe3df',tri:'#e6ecf5',triLine:'#2b3a55',can:'#cdeeea',canLine:'#3aa8a1',cap:'#2b3a55',spot:'#3aa8a1',arrow:'#7a5a3a',ruler:'#fbf3e4',rulerLine:'#7a5a3a',capF:'#e6ecf5',third:'#fbf3e4',thirdLine:'#b9862f',maroon:'#7d2233'},
 beach:{line:'#2f6f9a',paper:'#fdf3df',grid:'#efdcb8',tri:'#dcefff',triLine:'#2f6f9a',can:'#ffd6c9',canLine:'#ff7a59',cap:'#ffc94a',spot:'#ff7a59',arrow:'#8a5a44',ruler:'#ffe3a3',rulerLine:'#b07a3a',capF:'#dcefff',third:'#fff0c2',thirdLine:'#e0a800',maroon:'#7d2233'},
 blaze:{line:'#2a2a2a',frame:'#c8672f',paper:'#f2eee9',grid:'#ddd6cd',tri:'#ffffff',triLine:'#2a2a2a',can:'#f1cdb6',canLine:'#c8672f',cap:'#2a2a2a',spot:'#c8672f',arrow:'#c8672f',ruler:'#e9d6c6',rulerLine:'#c8672f',capF:'#e4e0db',third:'#e9d6c6',thirdLine:'#8a6a4a',maroon:'#6d1a2a'},
 'woodsy-lodge':{line:'#3a3128',frame:'#b8925a',paper:'#efe7d6',grid:'#ddd2bc',tri:'#dfe4d8',triLine:'#3f5a49',can:'#e6cdbd',canLine:'#9a5b3e',cap:'#3f5a49',spot:'#9a5b3e',arrow:'#6b5640',ruler:'#e2cfa8',rulerLine:'#8a6c40',capF:'#dfe4d8',third:'#ece0c6',thirdLine:'#8a6c40',maroon:'#5e2a2a'},
 'woodsy-evergreen':{line:'#24392f',frame:'#c9a24a',paper:'#f1ecdd',grid:'#dcd6c2',tri:'#dbe5dc',triLine:'#2c4a3c',can:'#ead0c0',canLine:'#a8603f',cap:'#2c4a3c',spot:'#a8603f',arrow:'#6b5640',ruler:'#e6d3a2',rulerLine:'#9a7a32',capF:'#dbe5dc',third:'#efe3c4',thirdLine:'#9a7a32',maroon:'#5e2a2a'},
 'woodsy-stone':{line:'#3c433c',frame:'#8a9a5b',paper:'#eceee7',grid:'#d6d9cf',tri:'#e0e5dc',triLine:'#55634c',can:'#e2d6cc',canLine:'#80695a',cap:'#55634c',spot:'#80695a',arrow:'#6a6459',ruler:'#dcd6c6',rulerLine:'#7a7262',capF:'#e0e5dc',third:'#e8e6da',thirdLine:'#7a7262',maroon:'#5a2e2e'},
 'cozy-linen':{line:'#6b5446',paper:'#faf6ef',grid:'#e8dfd0',tri:'#e4e9ee',triLine:'#5d7489',can:'#efd6cb',canLine:'#b5654a',cap:'#5d7489',spot:'#b5654a',arrow:'#6b5446',ruler:'#eedcb8',rulerLine:'#9a7a4a',capF:'#e4e9ee',third:'#f3ead6',thirdLine:'#9a7a4a',maroon:'#6a2a30'},
 'cozy-hearth':{line:'#5a4436',frame:'#d49a5a',paper:'#f5ece0',grid:'#e3d5c2',tri:'#e3e7ea',triLine:'#7d8f9c',can:'#f0d2c4',canLine:'#c47e62',cap:'#7d8f9c',spot:'#c47e62',arrow:'#5a4436',ruler:'#f0d9ac',rulerLine:'#a87a42',capF:'#e3e7ea',third:'#f4e6c8',thirdLine:'#a87a42',maroon:'#6a2a30'},
 'cozy-oat':{line:'#6a5c55',paper:'#f8f4ee',grid:'#e6ddd0',tri:'#e3e8ee',triLine:'#6f8296',can:'#f0dbd6',canLine:'#b07a72',cap:'#6f8296',spot:'#b07a72',arrow:'#6a5c55',ruler:'#ecdcc0',rulerLine:'#9a8262',capF:'#e3e8ee',third:'#f1e8d8',thirdLine:'#9a8262',maroon:'#6a2a3a'},
};

const svg = (b: string) =>`<svg viewBox="0 0 100 100" style="overflow:visible" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
const G = (k: Pal, x = 10, y = 10, w = 80, h = 80) =>`<rect x=${x} y=${y} width=${w} height=${h} rx=5 fill="${k.paper}" stroke="${k.frame||k.line}"/>`;
const grid = (k: Pal) =>`<path d="M10 26h80M10 42h80M10 58h80M10 74h80M26 10v80M42 10v80M58 10v80M74 10v80" stroke="${k.grid}" stroke-width=1.5 />`;
const ICONS: Record<HomeIcon, (k: Pal) => string> = {
 build: (k) => {const L=k.line,t=Array.from({length:10},(_,i)=>`M${-32+6*(i+1)} -5.5v${i%2?4:6}`).join('');return svg(`${G(k)}${grid(k)}
 <path d="M18 82V44l38 38z" fill="${k.tri}" stroke="${k.triLine||L}"/><path d="M26 74V62l12 12z" stroke="${k.triLine||L}"/>
 <rect x=22 y=16 width=14 height=22 rx=5 fill="${k.can}" stroke="${k.canLine}"/><path d="M23 22c3-4 9-4 12 0" stroke="${k.cap}" stroke-width=4 />
 <rect x=64 y=42 width=14 height=22 rx=5 stroke="${k.spot}" stroke-width=3 stroke-dasharray="3 3" stroke-linecap=butt />
 <path d="M40 28C52 26 58 30 62 38" stroke="${k.arrow}" stroke-width=3 /><path d="M56 37l6 3 1-7" stroke="${k.arrow}" stroke-width=3 />
 <g transform="translate(70 24) rotate(35)"><rect x=-32 y=-5.5 width=64 height=11 rx=2 fill="${k.ruler}" stroke="${k.rulerLine||L}" stroke-width=3.5 /><path d="${t}" stroke="${k.rulerLine||L}" stroke-width=2 /></g>`)},
 study: (k) => svg(`<rect x=6 y=14 width=70 height=56 rx=5 fill="${k.paper}" stroke="${k.frame||k.line}"/><path d="M41 14v56" stroke="${k.line}" stroke-width=3 stroke-dasharray="4 6"/>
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
  return ICONS[icon](P[theme ?? 'standard'] ?? P[(theme ?? '').split('-')[0]] ?? P.standard);
}
