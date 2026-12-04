/** Frozen neutral reference ownership; no pose inputs, normalization or slot pruning. */
import assert from 'node:assert/strict';
export const maxStrength = 1 - Number.EPSILON / 2;
export const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function ownership(w, side) {
  assert(['left', 'right'].includes(side));
  const c = w.chest ?? 0,
    a = w[side + '_upper_arm'] ?? 0;
  assert([c, a].every((x) => Number.isFinite(x) && x >= 0));
  const t = smooth(0, 1, c + a ? c / (c + a) : 1);
  return [t, 1 - t];
}
export function coefficients(p, w) {
  assert(p.length === 3 && p.every(Number.isFinite));
  const [x, y, z] = p,
    side = x >= 0 ? 'left' : 'right';
  let a =
    smooth(0.14, 0.18, Math.abs(x)) *
    (1 - smooth(0.21, 0.26, Math.abs(x))) *
    smooth(1.18, 1.25, y) *
    (1 - smooth(1.29, 1.37, y)) *
    smooth(-0.19, -0.13, z) *
    smooth(0, 0.15, w.chest ?? 0);
  const old = a * (1 - smooth(-0.065, 0.015, z)),
    g = a * (1 - smooth(0.01979544386267662, 0.11695960909128189, z)) - old,
    [t, u] = ownership(w, side);
  return { baseline: 0.3 * old, torso: g * t, arm: g * u, side };
}
export function derive(p, w, torso, arm) {
  assert(
    [torso, arm].every((x) => Number.isFinite(x) && x >= 0 && x <= maxStrength),
  );
  const values = Object.values(w),
    S = values.reduce((a, b) => a + b, 0);
  assert(
    values.length > 0 &&
      values.length <= 4 &&
      values.every((x) => Number.isFinite(x) && x > 0) &&
      Math.abs(S - 1) < 1e-6,
  );
  const c = coefficients(p, w),
    t = torso * c.torso,
    a = arm * c.arm,
    amount = c.baseline + t + a;
  if (amount === 0) return { ...w };
  assert('chest' in w && (!a || c.side + '_upper_arm' in w));
  const r = Object.fromEntries(
    Object.entries(w).map(([n, x]) => [n, x * (1 - amount)]),
  );
  r.chest += (c.baseline + t) * S;
  if (a) r[c.side + '_upper_arm'] += a * S;
  assert(Object.values(r).every((x) => Number.isFinite(x) && x > 0));
  return r;
}
/** Closed convex polygon intersection with a NECESSARY half-plane, no grid fit. */
export function clipPlane(poly, a, b, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      P = a * p[0] + b * p[1] - c,
      Q = a * q[0] + b * q[1] - c;
    if (P <= 0) out.push(p);
    if ((P < 0 && Q > 0) || (P > 0 && Q < 0)) {
      const t = P / (P - Q);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}
export function socNorm(q, p) {
  return Math.hypot(...q.A.map((a, i) => a + p[0] * q.T[i] + p[1] * q.U[i]));
}
export function tangent(q, p) {
  assert(q.R >= 0 && Number.isFinite(q.R));
  assert(
    [q.A, q.T, q.U].every(
      (v) => v.length === q.A.length && v.every(Number.isFinite),
    ),
  );
  const v = q.A.map((a, i) => a + p[0] * q.T[i] + p[1] * q.U[i]),
    n = Math.hypot(...v);
  assert(n > 0);
  const dot = (a) => v.reduce((s, x, i) => s + (x * a[i]) / n, 0),
    a = dot(q.T),
    b = dot(q.U),
    original = q.R - dot(q.A),
    padding =
      128 *
      Number.EPSILON *
      (Math.abs(original) + Math.abs(a) + Math.abs(b) + q.R + 1);
  return {
    a,
    b,
    c: original + padding,
    padding,
    at: [...p],
    constraint: q,
    witness: q.witness,
  };
}
export function constrainPolygon(poly, q) {
  if (poly.every((p) => socNorm(q, p) <= q.R))
    return { poly, stored: false, cuts: [] };
  let next = poly;
  const cuts = [];
  for (const p of poly) {
    if (socNorm(q, p) <= q.R) continue;
    const c = tangent(q, p);
    cuts.push(c);
    next = clipPlane(next, c.a, c.b, c.c);
    if (!next.length) break;
  }
  return { poly: next, stored: true, cuts };
}
export function polygonCenter(poly) {
  assert(poly.length);
  return poly.reduce(
    (a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length],
    [0, 0],
  );
}
export function solveStored(poly, qs, iterations = 256) {
  const cuts = [];
  for (let i = 0; i < iterations; i++) {
    if (!poly.length) return { status: 'empty', poly, cuts };
    const p = polygonCenter(poly);
    let worst = null,
      error = 0;
    for (const q of qs) {
      const e = socNorm(q, p) - q.R;
      if (e > error) {
        error = e;
        worst = q;
      }
    }
    if (!worst)
      return {
        status: 'feasible-mathematical-witness',
        point: p,
        poly,
        cuts,
        iterations: i,
      };
    const c = tangent(worst, p);
    cuts.push(c);
    const next = clipPlane(poly, c.a, c.b, c.c);
    if (
      next.length === poly.length &&
      next.every((v, j) => v[0] === poly[j][0] && v[1] === poly[j][1])
    )
      return { status: 'numerical-limit', poly, cuts };
    poly = next;
  }
  return { status: 'bounded-solver-limit', poly, cuts };
}
