// Draws the last year of GitHub contributions as a small space shooter.
// Usage: node space-shooter.mjs <github username> <output.svg>
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const [, , user, out] = process.argv;
const res = await fetch(`https://github.com/users/${user}/contributions`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
const html = await res.text();

const counts = new Map();
for (const [, id, text] of html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>([^<]*)</g)) counts.set(id, parseInt(text.replace(/,/g, ''), 10) || 0);
const days = [...html.matchAll(/<td[^>]*data-date="[^"]*"[^>]*>/g)].map(([td]) => {
  const id = td.match(/\bid="([^"]+)"/)[1];
  const [, row, col] = id.match(/(\d+)-(\d+)$/).map(Number);
  return { row, col, level: Number(td.match(/data-level="(\d)"/)[1]), count: counts.get(id) ?? 0 };
});
if (days.length < 300) throw new Error('The contribution calendar could not be read');
const total = days.reduce((sum, d) => sum + d.count, 0);

const W = 1200, H = 440, X0 = 84, Y0 = 96, STEP = 20.6, CELL = 16.4, SHIP_Y = 306;
const COLOURS = ['#1c2247', '#34509f', '#4f86f7', '#93c5ff', '#ffd166'];
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'DejaVu Sans Mono',monospace";
const x = (col) => +(X0 + col * STEP).toFixed(1);
const y = (row) => +(Y0 + row * STEP).toFixed(1);
const middle = (col) => +(x(col) + CELL / 2).toFixed(1);

// Left to right, nearest target first. Each shot scores that day's contributions.
const targets = days.filter((d) => d.count > 0).sort((a, b) => a.col - b.col || b.row - a.row);
let clock = 0.8, at = 0, score = 0;
const path = [[0, middle(0)]];
for (const t of targets) {
  path.push([clock, middle(at)]);
  clock += Math.abs(t.col - at) * 0.1;
  at = t.col;
  path.push([clock, middle(at)]);
  t.fire = clock + 0.08;
  t.hit = t.fire + 0.22;
  clock = t.hit + 0.08;
  t.score = score += t.count;
}
const cleared = clock + 2.2, end = cleared + 1.4;
path.push([cleared, middle(at)], [end, middle(0)]);
const pc = (s) => `${((s / end) * 100).toFixed(2)}%`;
const E = 0.02;

let css = `.a{animation-duration:${end.toFixed(2)}s;animation-timing-function:linear;animation-iteration-count:infinite}.b,.x,.s{opacity:0}.s.l{opacity:1}.x{transform-box:fill-box;transform-origin:center}`;
css += `#ship{animation-name:ship}@keyframes ship{${path.map(([s, px]) => `${pc(s)}{transform:translateX(${px}px)}`).join('')}}`;
targets.forEach((t, i) => {
  css += `#c${i}{animation-name:c${i}}@keyframes c${i}{0%,${pc(t.hit)}{opacity:1}${pc(t.hit + E)},${pc(cleared)}{opacity:0}100%{opacity:1}}`;
  css += `#b${i}{animation-name:b${i}}@keyframes b${i}{0%,${pc(t.fire)}{opacity:0;transform:none}${pc(t.fire + E)}{opacity:1;transform:none}${pc(t.hit)}{opacity:1;transform:translateY(${(y(t.row) + CELL / 2 - SHIP_Y).toFixed(1)}px)}${pc(t.hit + E)},100%{opacity:0}}`;
  css += `#x${i}{animation-name:x${i}}@keyframes x${i}{0%,${pc(t.hit)}{opacity:0;transform:scale(.3)}${pc(t.hit + E)}{opacity:1;transform:scale(.4)}${pc(t.hit + 0.4)},100%{opacity:0;transform:scale(1.5)}}`;
  const next = targets[i + 1]?.hit ?? end - 0.1;
  css += `#s${i}{animation-name:s${i}}@keyframes s${i}{0%,${pc(t.hit)}{opacity:0}${pc(t.hit + E)},${pc(next)}{opacity:1}${pc(next + E)},100%{opacity:0}}`;
});
css += '@media(prefers-reduced-motion:reduce){.a{animation:none!important}}';

const cells = days.map((d) => {
  const base = `x="${x(d.col)}" y="${y(d.row)}" width="${CELL}" height="${CELL}" rx="3"`;
  const i = targets.indexOf(d);
  return `<rect ${base} fill="${COLOURS[0]}"/>` + (i < 0 ? '' : `<rect class="a" id="c${i}" ${base} fill="${COLOURS[d.level || 1]}"/>`);
}).join('');
const shots = targets.map((t, i) => {
  const cx = middle(t.col), cy = y(t.row) + CELL / 2;
  const burst = [[-14, -14], [0, -19], [14, -14], [19, 0], [14, 14], [0, 19], [-14, 14], [-19, 0]].map(([a, b]) => `M${(cx + a - 3).toFixed(1)} ${(cy + b - 3).toFixed(1)}h6v6h-6z`).join('');
  return `<rect class="a b" id="b${i}" x="${(cx - 2.5).toFixed(1)}" y="${SHIP_Y - 12}" width="5" height="16" rx="2" fill="#fff"/><path class="a x" id="x${i}" d="${burst}" fill="${COLOURS[t.level || 1]}"/>`;
}).join('');
const SHIP = ['....#....', '....#....', '...#o#...', '...#o#...', '.#.###.#.', '.#######.', '#########', '##.#.#.##'];
const PIXEL = 5;
const ship = SHIP.flatMap((line, r) => [...line].map((ch, c) => (ch === '.' ? '' : `<rect x="${(c - 4.5) * PIXEL}" y="${SHIP_Y + r * PIXEL}" width="${PIXEL + 0.3}" height="${PIXEL + 0.3}" fill="${ch === 'o' ? '#78d5ff' : '#c3a6ff'}"/>`))).join('');
const label = (px, py, text, size, fill, extra = '') => `<text x="${px}" y="${py}" font-size="${size}" fill="${fill}" ${extra}>${text}</text>`;
const scores = targets.map((t, i) => label(152, 410, t.score, 30, '#ffd166', `class="a s${i === targets.length - 1 ? ' l' : ''}" id="s${i}" font-weight="700"`)).join('');
const legend = COLOURS.map((c, i) => `<rect x="${960 + i * 27}" y="389" width="21" height="21" rx="4" fill="${c}"/>`).join('');
const words = `${total} contribution${total === 1 ? '' : 's'}`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img"><title>${words} in the last year, on ${targets.length} days, shown as a space shooter</title><style>${css}</style><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="#231a4f"/><stop offset=".45" stop-color="#11152d"/><stop offset="1" stop-color="#0f2b5c"/></linearGradient></defs><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20" fill="url(#bg)" stroke="#3b3f78" stroke-width="2"/><path d="M1 54H${W - 1}" stroke="#3b3f78" stroke-width="2"/><circle cx="32" cy="28" r="8" fill="#ff5f57"/><circle cx="58" cy="28" r="8" fill="#febc2e"/><circle cx="84" cy="28" r="8" fill="#28c840"/><g font-family="${MONO}">${label(116, 35, 'contributions --play', 21, '#c9cff0')}${label(W - 32, 35, `${words} in the last year`, 21, '#c9cff0', 'text-anchor="end"')}${['Mon', 'Wed', 'Fri'].map((d, i) => label(30, y(1 + i * 2) + 14, d, 18, '#8d97c4')).join('')}${cells}${shots}<g class="a" id="ship" transform="translate(${middle(26)} 0)">${ship}</g><path d="M${X0} 366H${x(52) + CELL}" stroke="#5d678f" stroke-width="2" stroke-dasharray="2 8"/>${label(32, 410, 'SCORE', 30, '#f4f6ff', 'font-weight="700"')}${scores || label(152, 410, 0, 30, '#ffd166')}${label(946, 408, 'Less', 22, '#8d97c4', 'text-anchor="end"')}${legend}${label(1106, 408, 'More', 22, '#8d97c4')}</g></svg>`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, svg);
console.log(`${words} on ${targets.length} days, ${end.toFixed(1)}s loop, ${Math.round(svg.length / 1024)} kB`);
