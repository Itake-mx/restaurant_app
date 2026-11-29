import { readFileSync } from 'node:fs';

// The supplied SVG contains pixel-traced M/L polygons, including stair steps.
// Refine those contours without rasterizing or substituting the wordmark font.
// Emit an apply_patch patch so the original supplied assets stay unchanged.
const source = readFileSync('public/branding/itake-logo.svg', 'utf8');
const paths = [...source.matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)];
if (paths.length !== 4) throw new Error('Unexpected official logo structure.');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const length = (a) => Math.hypot(...a);
const unit = (a) => { const n = length(a); return n ? a.map(v => v / n) : [0, 0]; };
const number = (n) => Number(n.toFixed(2));
const point = (p) => p.map(number).join(' ');

function distanceToSegment(p, a, b) {
  const ab = sub(b, a);
  const denominator = ab[0] ** 2 + ab[1] ** 2;
  const t = denominator ? Math.max(0, Math.min(1, (sub(p, a)[0] * ab[0] + sub(p, a)[1] * ab[1]) / denominator)) : 0;
  return length(sub(p, [a[0] + t * ab[0], a[1] + t * ab[1]]));
}

function simplify(points, tolerance) {
  if (points.length < 3) return points;
  let farthest = 0;
  let distance = tolerance;
  for (let i = 1; i < points.length - 1; i++) {
    const candidate = distanceToSegment(points[i], points[0], points.at(-1));
    if (candidate > distance) { distance = candidate; farthest = i; }
  }
  return farthest
    ? [...simplify(points.slice(0, farthest + 1), tolerance).slice(0, -1), ...simplify(points.slice(farthest), tolerance)]
    : [points[0], points.at(-1)];
}

function refineContour(points) {
  // Split a closed ring at its opposite point before simplifying, preserving holes.
  let opposite = 1;
  for (let i = 2; i < points.length; i++) {
    if (length(sub(points[i], points[0])) > length(sub(points[opposite], points[0]))) opposite = i;
  }
  const ring = [
    ...simplify(points.slice(0, opposite + 1), 3.6).slice(0, -1),
    ...simplify([...points.slice(opposite), points[0]], 3.6).slice(0, -1),
  ];
  const at = (i) => ring[(i + ring.length) % ring.length];
  const tangent = (i, outgoing) => {
    const incoming = unit(sub(at(i), at(i - 1)));
    const next = unit(sub(at(i + 1), at(i)));
    // Preserve temple, letter and ribbon corners; smooth only curve-like turns.
    const smooth = incoming[0] * next[0] + incoming[1] * next[1] > 0.8;
    return smooth ? unit(sub(at(i + 1), at(i - 1))) : outgoing ? next : incoming;
  };
  let path = `M ${point(ring[0])}`;
  for (let i = 0; i < ring.length; i++) {
    const a = at(i), b = at(i + 1), segmentLength = length(sub(b, a));
    const first = tangent(i, true), last = tangent(i + 1, false);
    const firstHandle = Math.min(segmentLength, length(sub(a, at(i - 1)))) / 3;
    const lastHandle = Math.min(segmentLength, length(sub(at(i + 2), b))) / 3;
    const c1 = a.map((value, axis) => value + first[axis] * firstHandle);
    const c2 = b.map((value, axis) => value - last[axis] * lastHandle);
    path += ` C ${point(c1)} ${point(c2)} ${point(b)}`;
  }
  return `${path} Z`;
}

function refinePath(d) {
  if (/[^MLZ\d\s.,-]/i.test(d)) throw new Error('Expected only traced polygon commands.');
  return d.split(/Z/i).filter(part => part.trim()).map(part => {
    const values = part.match(/-?\d+(?:\.\d+)?/g).map(Number);
    const points = [];
    for (let i = 0; i < values.length; i += 2) points.push([values[i], values[i + 1]]);
    return refineContour(points);
  }).join(' ');
}

const ribbon = refinePath(paths[1][1]);
const temple = refinePath(paths[2][1]);
const wordmark = refinePath(paths[3][1]);
function svg(dark, compact = false) {
  const foreground = dark ? '#FFFFFF' : '#0F3D2E';
  const body = `<g transform="translate(65 102)">\n    <rect x="78" y="18" width="1163" height="1163" rx="215" fill="${foreground}"/>\n    <path d="${ribbon}" fill="#7CB342" fill-rule="evenodd"/>\n    <path d="${temple}" fill="${dark ? '#0F3D2E' : '#FFFFFF'}" fill-rule="evenodd"/>\n  </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${compact ? '65 42 1319 1319' : '0 0 2900 1420'}" role="img">\n  <title>Itake — ${compact ? 'Isotipo' : 'Logotipo'} vectorial depurado</title>\n  ${body}\n${compact ? '' : `  <g transform="translate(1470 479)"><path d="${wordmark}" fill="${foreground}" fill-rule="evenodd"/></g>\n`}</svg>\n`;
}

const outputs = {
  'public/branding/itake-logo-vector.svg': svg(false),
  'public/branding/itake-logo-dark-vector.svg': svg(true),
  'public/branding/itake-icon-vector.svg': svg(false, true),
};
let patch = '*** Begin Patch\n';
for (const [file, contents] of Object.entries(outputs)) {
  patch += `*** Add File: ${process.cwd()}/${file}\n${contents.trimEnd().split('\n').map(line => '+' + line).join('\n')}\n`;
}
process.stdout.write(patch + '*** End Patch');
