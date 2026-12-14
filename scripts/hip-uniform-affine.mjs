/** One shared placement variable; explicit nonlinear and floating-rounding remainders. */
import assert from 'node:assert/strict';
import * as I from './hip-runtime-intervals.mjs';

const records = new WeakMap();
const magnitude = (a) => Math.max(Math.abs(a[0]), Math.abs(a[1]));
const positive = (...values) =>
  values.reduce((n, v) => I.add(I.C(n), I.C(v))[1], 0);
const productUpper = (a, b) => I.mul(I.C(a), I.C(b))[1];
function make(c, s, r) {
  assert(
    [c, s, r].every(Number.isFinite) && r >= 0,
    'Non-finite affine coefficient',
  );
  const radius = r === 0 && s === 0 ? 0 : positive(Math.abs(s), r),
    value =
      radius === 0
        ? [c, c]
        : [I.sub(I.C(c), I.C(radius))[0], I.add(I.C(c), I.C(radius))[1]];
  records.set(value, { c, s, r });
  return value;
}
function record(a) {
  I.valid(a);
  if (records.has(a)) return records.get(a);
  if (a[0] === a[1]) return { c: a[0], s: 0, r: 0 };
  const center = a[0] + (a[1] - a[0]) / 2;
  return {
    c: center,
    s: 0,
    r: positive(Math.max(Math.abs(a[0] - center), Math.abs(a[1] - center))),
  };
}
const error = (value, range) =>
  Math.max(
    magnitude(I.sub(I.C(value), I.C(range[0]))),
    magnitude(I.sub(I.C(value), I.C(range[1]))),
  );
function rounding(range) {
  const m = magnitude(range);
  assert(Number.isFinite(m) && m < Number.MAX_VALUE, 'Rounding range overflow');
  return I.sub(I.C(I.up(m)), I.C(m))[1];
}
export const C = (x) => {
  I.C(x);
  return make(x, 0, 0);
};
export const V = (xs) => xs.map(C);
export function variable(domain) {
  I.valid(domain);
  const c = domain[0] + (domain[1] - domain[0]) / 2,
    s = I.up(Math.max(Math.abs(c - domain[0]), Math.abs(domain[1] - c)));
  return make(c, s, 0);
}
export function neg(a) {
  const v = record(a);
  return make(-v.c, -v.s, v.r);
}
export function add(a, b) {
  const x = record(a),
    y = record(b),
    c = x.c + y.c,
    s = x.s + y.s;
  return make(
    c,
    s,
    positive(
      x.r,
      y.r,
      error(c, I.add(I.C(x.c), I.C(y.c))),
      error(s, I.add(I.C(x.s), I.C(y.s))),
      rounding(I.add(a, b)),
    ),
  );
}
export const sub = (a, b) => add(a, neg(b));
export function mul(a, b) {
  const x = record(a),
    y = record(b),
    cross = I.mul(I.C(x.s), I.C(y.s)),
    centerRange = I.add(I.mul(I.C(x.c), I.C(y.c)), I.mul(I.C(0.5), cross)),
    slopeRange = I.add(I.mul(I.C(x.c), I.C(y.s)), I.mul(I.C(y.c), I.C(x.s))),
    c = x.c * y.c + 0.5 * (x.s * y.s),
    s = x.c * y.s + y.c * x.s,
    remainder = positive(
      productUpper(Math.abs(x.c), y.r),
      productUpper(Math.abs(y.c), x.r),
      productUpper(Math.abs(x.s), y.r),
      productUpper(Math.abs(y.s), x.r),
      productUpper(x.r, y.r),
      I.mul(I.C(0.5), I.C(magnitude(cross)))[1],
      error(c, centerRange),
      error(s, slopeRange),
      rounding(I.mul(a, b)),
    );
  return make(c, s, remainder);
}
function reciprocal(a) {
  const x = record(a);
  assert(
    !(a[0] <= 0 && a[1] >= 0) && x.c !== 0,
    'Affine reciprocal crosses zero',
  );
  const c2 = I.mul(I.C(x.c), I.C(x.c)),
    centerRange = I.div(I.C(1), I.C(x.c)),
    slopeRange = I.div(I.C(-x.s), c2),
    c = 1 / x.c,
    s = -x.s / (x.c * x.c),
    total = positive(Math.abs(x.s), x.r),
    minimum = Math.min(Math.abs(a[0]), Math.abs(a[1])),
    nonlinear = I.div(
      I.mul(I.C(total), I.C(total)),
      I.mul(c2, I.C(minimum)),
    )[1],
    residual = I.div(I.C(x.r), c2)[1];
  return make(
    c,
    s,
    positive(
      nonlinear,
      residual,
      error(c, centerRange),
      error(s, slopeRange),
      rounding(I.div(I.C(1), a)),
    ),
  );
}
export function div(a, b) {
  const value = mul(a, reciprocal(b)),
    v = record(value);
  // The actual source operation is a/b, not a*fl(1/b). This additional direct
  // division rounding enclosure covers it without claiming operation identity.
  return make(v.c, v.s, positive(v.r, rounding(I.div(a, b))));
}
export function sqrt(a) {
  const x = record(a);
  assert(a[0] > 0 && x.c > 0, 'Affine sqrt enters non-positive range');
  const centerRoot = I.sqrtBracket(x.c),
    rootInterval = I.sqrt(a),
    denominator = I.mul(I.C(2), centerRoot),
    center = centerRoot[0],
    slopeRange = I.div(I.C(x.s), denominator),
    slope = x.s / (2 * center),
    total = positive(Math.abs(x.s), x.r),
    minimumRoot = I.sqrtBracket(a[0]),
    secondDenominator = I.mul(I.mul(I.C(8), I.C(a[0])), minimumRoot),
    nonlinear = I.div(I.mul(I.C(total), I.C(total)), secondDenominator)[1],
    residual = I.div(I.C(x.r), denominator)[1];
  return make(
    center,
    slope,
    positive(
      nonlinear,
      residual,
      error(center, centerRoot),
      error(slope, slopeRange),
      rounding(rootInterval),
    ),
  );
}
export function inspect(value) {
  return { ...record(value), enclosure: [...value] };
}
