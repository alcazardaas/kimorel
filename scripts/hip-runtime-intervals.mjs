/** Outward binary64 enclosures. Sqrt brackets are verified with exact dyadics. */
import assert from 'node:assert/strict';

const buffer = new ArrayBuffer(8);
const floats = new Float64Array(buffer);
const bits = new BigUint64Array(buffer);
const maximumBits = 0x7fefffffffffffffn;

function finite(x) {
  assert(Number.isFinite(x), 'Non-finite interval value');
  return x;
}
export function next(x, direction) {
  finite(x);
  assert(direction === 1 || direction === -1);
  if (x === 0) return direction * Number.MIN_VALUE;
  floats[0] = x;
  bits[0] += x > 0 === direction > 0 ? 1n : -1n;
  return finite(floats[0]);
}
export const down = (x) => next(x, -1);
export const up = (x) => next(x, 1);
export function C(x) {
  finite(x);
  return [x, x];
}
export function valid(a) {
  assert(Array.isArray(a) && a.length === 2);
  finite(a[0]);
  finite(a[1]);
  assert(a[0] <= a[1], 'Reversed interval');
  return a;
}
export const add = (a, b) => [down(a[0] + b[0]), up(a[1] + b[1])];
export const sub = (a, b) => [down(a[0] - b[1]), up(a[1] - b[0])];
export function mul(a, b) {
  const p = [a[0] * b[0], a[0] * b[1], a[1] * b[0], a[1] * b[1]];
  return [down(Math.min(...p)), up(Math.max(...p))];
}
export function sq(a) {
  return [
    a[0] <= 0 && a[1] >= 0 ? 0 : down(Math.min(a[0] ** 2, a[1] ** 2)),
    up(Math.max(a[0] ** 2, a[1] ** 2)),
  ];
}
export function div(a, b) {
  assert(!(b[0] <= 0 && b[1] >= 0), 'Interval denominator includes zero');
  return mul(a, [down(1 / b[1]), up(1 / b[0])]);
}

function dyadic(x) {
  assert(x >= 0 && Number.isFinite(x));
  floats[0] = x;
  const n = bits[0],
    exponent = Number((n >> 52n) & 0x7ffn),
    fraction = n & 0xfffffffffffffn;
  return exponent === 0
    ? { m: fraction, e: -1074 }
    : { m: fraction | 0x10000000000000n, e: exponent - 1075 };
}
function compareSquare(root, value) {
  const r = dyadic(root),
    v = dyadic(value),
    exponent = Math.min(2 * r.e, v.e),
    left = (r.m * r.m) << BigInt(2 * r.e - exponent),
    right = v.m << BigInt(v.e - exponent);
  return left < right ? -1 : left > right ? 1 : 0;
}
function fromBits(n) {
  bits[0] = n;
  return floats[0];
}

/** No accuracy assumption about Math.sqrt: its guess is checked exactly. */
export function sqrtBracket(x, guess = Math.sqrt) {
  finite(x);
  assert(x >= 0, 'Negative square-root input');
  if (x === 0) return [0, 0];
  let low = guess(x);
  if (!Number.isFinite(low) || low <= 0) low = 0;
  let steps = 0;
  while (low > 0 && compareSquare(low, x) > 0 && steps++ < 4) low = down(low);
  let high = low === 0 ? Number.MIN_VALUE : up(low);
  while (compareSquare(high, x) < 0 && steps++ < 8) {
    low = high;
    high = up(high);
  }
  if (compareSquare(low, x) > 0 || compareSquare(high, x) < 0) {
    // Bounded exact fallback, including a deliberately broken Math.sqrt guess.
    let a = 0n,
      b = maximumBits;
    while (b - a > 1n) {
      const m = (a + b) / 2n;
      if (compareSquare(fromBits(m), x) <= 0) a = m;
      else b = m;
    }
    low = fromBits(a);
    high = fromBits(b);
  }
  assert(compareSquare(low, x) <= 0 && compareSquare(high, x) >= 0);
  if (compareSquare(low, x) === 0) return [low, low];
  assert(up(low) === high, 'Square-root bracket is not adjacent');
  return [low, high];
}
export function sqrt(a) {
  valid(a);
  assert(a[0] >= 0, 'Square-root interval enters negative domain');
  return [sqrtBracket(a[0])[0], sqrtBracket(a[1])[1]];
}
export const sum = (aa) => aa.reduce(add, C(0));
export const norm = (a) =>
  sqrt(sum(a.map(sq)).map((x, i) => (i === 0 ? Math.max(0, x) : x)));
export const V = (a) => a.map(C);
export const vadd = (a, b) => a.map((x, i) => add(x, b[i]));
export const vsub = (a, b) => a.map((x, i) => sub(x, b[i]));
export const scale = (v, s) => v.map((x) => mul(x, s));
export const dot = (a, b) => sum(a.map((x, i) => mul(x, b[i])));
export const unit = (a) => scale(a, div(C(1), norm(a)));
export const cross = (a, b) => [
  sub(mul(a[1], b[2]), mul(a[2], b[1])),
  sub(mul(a[2], b[0]), mul(a[0], b[2])),
  sub(mul(a[0], b[1]), mul(a[1], b[0])),
];
export function qmul(a, b) {
  const [x, y, z, w] = a,
    [X, Y, Z, W] = b;
  return [
    sub(sum([mul(w, X), mul(x, W), mul(y, Z)]), mul(z, Y)),
    sub(sum([mul(w, Y), mul(y, W), mul(z, X)]), mul(x, Z)),
    sub(sum([mul(w, Z), mul(z, W), mul(x, Y)]), mul(y, X)),
    sub(mul(w, W), sum([mul(x, X), mul(y, Y), mul(z, Z)])),
  ];
}
export function align(a, b) {
  const from = unit(a),
    to = unit(b),
    r = add(C(1), dot(from, to));
  assert(r[0] >= 1e-8, 'Near-opposite quaternion branch is not enclosed');
  return unit([...cross(from, to), r]);
}
export function rotateY(q, p) {
  const [x, y, z, w] = q;
  return sum([
    mul(mul(C(2), add(mul(x, y), mul(z, w))), p[0]),
    mul(sub(C(1), mul(C(2), add(sq(x), sq(z)))), p[1]),
    mul(mul(C(2), sub(mul(y, z), mul(x, w))), p[2]),
  ]);
}

export function checkCoverage(domain, rows) {
  valid(domain);
  assert(rows.length > 0, 'Missing coverage');
  let end = domain[0];
  for (const row of rows) {
    valid(row.x);
    assert(
      row.x[0] === end && row.x[1] > row.x[0],
      'Coverage gap, overlap or order',
    );
    assert(
      row.x[0] >= domain[0] && row.x[1] <= domain[1],
      'Coverage outside domain',
    );
    end = row.x[1];
  }
  assert(end === domain[1], 'Incomplete domain coverage');
}
