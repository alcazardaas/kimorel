/**
 * Interval translation of pinned Three algorithms; no production methods are patched.
 * Algorithm portions: Copyright © 2010-2026 three.js authors, MIT.
 * License retained at pipeline/character-v2/hip-abduction-uniform-runtime-1/THREE-LICENSE.txt.
 */
import assert from 'node:assert/strict';
import { Matrix4 } from 'three';
import * as B from './hip-runtime-intervals.mjs';
import * as A from './hip-uniform-affine.mjs';

export const C = A.C;
export const V = A.V;
const zero = (a) => a[0] === 0 && a[1] === 0;
const one = (a) => a[0] === 1 && a[1] === 1;
export const neg = A.neg;
// Exact numeric identities remove spurious affine bottom-row uncertainty.
// Signed zero is equivalent only where no reciprocal/sign-bit branch observes it.
export const add = (a, b) => (zero(a) ? b : zero(b) ? a : A.add(a, b));
export const sub = (a, b) => (zero(b) ? a : zero(a) ? neg(b) : A.sub(a, b));
export const mul = (a, b) =>
  zero(a) || zero(b) ? C(0) : one(a) ? b : one(b) ? a : A.mul(a, b);
export const div = (a, b) => {
  assert(!(b[0] <= 0 && b[1] >= 0), 'zero denominator');
  return zero(a) ? C(0) : one(b) ? a : A.div(a, b);
};
const sum = (aa) => aa.slice(1).reduce(add, aa[0]);
const dot = (a, b) => sum(a.map((x, i) => mul(x, b[i])));
const vadd = (a, b) => a.map((x, i) => add(x, b[i]));
const vsub = (a, b) => a.map((x, i) => sub(x, b[i]));
const scale = (a, b) => a.map((x) => mul(x, b));
export const identity = () =>
  [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1].map(C);

export function sqrtNormal(a, context, site) {
  B.valid(a);
  assert(
    a[0] >= 2 ** -1022 && a[1] <= Number.MAX_VALUE,
    'sqrt input is not proven positive normal: ' + site,
  );
  const value = A.sqrt(a);
  assert(
    value[0] >= 2 ** -1022 && Number.isFinite(value[1]),
    'sqrt output not normal',
  );
  context.sqrtMinimum = Math.min(context.sqrtMinimum, a[0]);
  context.sqrtMaximum = Math.max(context.sqrtMaximum, a[1]);
  context.sqrtSites[site] = (context.sqrtSites[site] ?? 0) + 1;
  return value;
}
const length = (v, ctx, site) => sqrtNormal(dot(v, v), ctx, site);
const unit = (v, ctx, site) => scale(v, div(C(1), length(v, ctx, site)));
function qmul(a, b) {
  const [x, y, z, w] = a,
    [X, Y, Z, W] = b;
  // Exact installed multiplyQuaternions operation order, including left-associated W subtraction.
  return [
    sub(add(add(mul(x, W), mul(w, X)), mul(y, Z)), mul(z, Y)),
    sub(add(add(mul(y, W), mul(w, Y)), mul(z, X)), mul(x, Z)),
    sub(add(add(mul(z, W), mul(w, Z)), mul(x, Y)), mul(y, X)),
    sub(sub(sub(mul(w, W), mul(x, X)), mul(y, Y)), mul(z, Z)),
  ];
}
function align(a, b, ctx) {
  a = unit(a, ctx, 'Vector3.normalize.from');
  b = unit(b, ctx, 'Vector3.normalize.to');
  const r = add(dot(a, b), C(1));
  assert(r[0] >= 1e-8, 'opposite-direction branch unresolved');
  const q = [
    sub(mul(a[1], b[2]), mul(a[2], b[1])),
    sub(mul(a[2], b[0]), mul(a[0], b[2])),
    sub(mul(a[0], b[1]), mul(a[1], b[0])),
    r,
  ];
  return unit(q, ctx, 'Quaternion.normalize');
}

const expressionCache = new Map();
/** Small arithmetic-only parser; no eval, property access, calls or assignments. */
export function expression(source, environment) {
  if (expressionCache.has(source)) return run(expressionCache.get(source));
  const tokens =
    source.match(/(?:\d+(?:\.\d*)?(?:e[+-]?\d+)?|[A-Za-z]\w*|[()+*/-])/gi) ??
    [];
  assert.equal(
    tokens.join(''),
    source.replace(/\s/g, ''),
    'unsupported expression syntax',
  );
  let at = 0;
  function atom() {
    const token = tokens[at++];
    if (token === '-') return ['neg', atom()];
    if (token === '+') return atom();
    if (token === '(') {
      const result = parse(0);
      assert.equal(tokens[at++], ')');
      return result;
    }
    if (/^\d/.test(token ?? '')) return ['constant', Number(token)];
    return ['variable', token];
  }
  function parse(minimum) {
    let value = atom();
    while (at < tokens.length) {
      const op = tokens[at],
        precedence =
          op === '+' || op === '-' ? 1 : op === '*' || op === '/' ? 2 : 0;
      if (precedence <= minimum) break;
      at++;
      const right = parse(precedence);
      value = [op, value, right];
    }
    return value;
  }
  const tree = parse(0);
  assert.equal(at, tokens.length, 'unfinished expression');
  expressionCache.set(source, tree);
  return run(tree);
  function run(node) {
    const [op, a, b] = node;
    if (op === 'constant') return C(a);
    if (op === 'variable') {
      assert(environment[a], 'unknown arithmetic variable: ' + a);
      return environment[a];
    }
    if (op === 'neg') return neg(run(a));
    const left = run(a),
      right = run(b);
    return op === '+'
      ? add(left, right)
      : op === '-'
        ? sub(left, right)
        : op === '*'
          ? mul(left, right)
          : div(left, right);
  }
}
export function inverse(m) {
  const source = Matrix4.prototype.invert.toString(),
    env = {};
  const names = [...source.matchAll(/\b(n\d\d)\s*=\s*te\[\s*(\d+)\s*\]/g)];
  assert.equal(names.length, 16, 'inverse input parser mismatch');
  for (const [, name, index] of names) env[name] = m[Number(index)];
  const temporary = [...source.matchAll(/\b(t\d+)\s*=\s*([^,;]+)[,;]/g)];
  assert.equal(temporary.length, 12, 'inverse temporary parser mismatch');
  for (const [, name, text] of temporary) env[name] = expression(text, env);
  const match = /const det = ([^;]+);/.exec(source);
  assert(match);
  env.det = expression(match[1], env);
  assert(
    !(env.det[0] <= 0 && env.det[1] >= 0),
    'inverse determinant includes zero',
  );
  env.detInv = div(C(1), env.det);
  const output = [...source.matchAll(/te\[\s*(\d+)\s*\]\s*=\s*([^;]+);/g)];
  assert.equal(output.length, 16, 'inverse output parser mismatch');
  const result = [];
  for (const [, index, text] of output)
    result[Number(index)] = expression(text, env);
  return result;
}
export function determinant(m) {
  const source = Matrix4.prototype.determinantAffine.toString(),
    env = {};
  for (const [, name, index] of source.matchAll(
    /\b(n\d\d)\s*=\s*te\[\s*(\d+)\s*\]/g,
  ))
    env[name] = m[Number(index)];
  const text = /return\s+([^;]+);/.exec(source);
  assert(text);
  return expression(text[1], env);
}
export function multiply(a, b) {
  return Array.from({ length: 16 }, (_, index) => {
    const row = index % 4,
      col = Math.floor(index / 4);
    return sum([0, 1, 2, 3].map((k) => mul(a[k * 4 + row], b[col * 4 + k])));
  });
}
export function compose(position, q, scaleValue = V([1, 1, 1])) {
  const [x, y, z, w] = q,
    x2 = add(x, x),
    y2 = add(y, y),
    z2 = add(z, z),
    xx = mul(x, x2),
    xy = mul(x, y2),
    xz = mul(x, z2),
    yy = mul(y, y2),
    yz = mul(y, z2),
    zz = mul(z, z2),
    wx = mul(w, x2),
    wy = mul(w, y2),
    wz = mul(w, z2),
    [sx, sy, sz] = scaleValue;
  return [
    mul(sub(C(1), add(yy, zz)), sx),
    mul(add(xy, wz), sx),
    mul(sub(xz, wy), sx),
    C(0),
    mul(sub(xy, wz), sy),
    mul(sub(C(1), add(xx, zz)), sy),
    mul(add(yz, wx), sy),
    C(0),
    mul(add(xz, wy), sz),
    mul(sub(yz, wx), sz),
    mul(sub(C(1), add(xx, yy)), sz),
    C(0),
    ...position,
    C(1),
  ];
}
export function rotation(m, ctx, label) {
  const [a, b, c, d, e, f, g, h, i] = [
      m[0],
      m[4],
      m[8],
      m[1],
      m[5],
      m[9],
      m[2],
      m[6],
      m[10],
    ],
    trace = add(add(a, e), i);
  let q, branch;
  if (trace[0] > 0) {
    branch = 'trace-positive';
    const s = div(C(0.5), sqrtNormal(add(trace, C(1)), ctx, 'rotation.trace'));
    q = [
      mul(sub(h, f), s),
      mul(sub(c, g), s),
      mul(sub(d, b), s),
      div(C(0.25), s),
    ];
  } else {
    assert(trace[1] <= 0, 'rotation trace branch unresolved: ' + label);
    if (a[0] > e[1] && a[0] > i[1]) {
      branch = 'diagonal-X';
      const s = mul(
        C(2),
        sqrtNormal(sub(sub(add(C(1), a), e), i), ctx, 'rotation.X'),
      );
      q = [
        mul(C(0.25), s),
        div(add(b, d), s),
        div(add(c, g), s),
        div(sub(h, f), s),
      ];
    } else if (e[0] > i[1] && (a[1] <= e[0] || a[1] <= i[0])) {
      branch = 'diagonal-Y';
      const s = mul(
        C(2),
        sqrtNormal(sub(sub(add(C(1), e), a), i), ctx, 'rotation.Y'),
      );
      q = [
        div(add(b, d), s),
        mul(C(0.25), s),
        div(add(f, h), s),
        div(sub(c, g), s),
      ];
    } else if (e[1] <= i[0] && (a[1] <= e[0] || a[1] <= i[0])) {
      branch = 'diagonal-Z';
      const s = mul(
        C(2),
        sqrtNormal(sub(sub(add(C(1), i), a), e), ctx, 'rotation.Z'),
      );
      q = [
        div(add(c, g), s),
        div(add(f, h), s),
        mul(C(0.25), s),
        div(sub(d, b), s),
      ];
    } else throw Error('rotation diagonal branch unresolved: ' + label);
  }
  ctx.branches.push({ label, branch });
  return q;
}
export function decomposeRecompose(m, ctx, label) {
  const det = determinant(m);
  assert(det[0] > 0 || det[1] < 0, 'affine determinant zero/sign unresolved');
  let sx = length([m[0], m[1], m[2]], ctx, 'decompose.scaleX');
  const sy = length([m[4], m[5], m[6]], ctx, 'decompose.scaleY'),
    sz = length([m[8], m[9], m[10]], ctx, 'decompose.scaleZ');
  if (det[1] < 0) sx = neg(sx);
  const normalized = m.map((v) => v);
  [sx, sy, sz].forEach((s, col) => {
    const reciprocal = div(C(1), s);
    for (let row = 0; row < 3; row++)
      normalized[col * 4 + row] = mul(normalized[col * 4 + row], reciprocal);
  });
  return compose([m[12], m[13], m[14]], rotation(normalized, ctx, label), [
    sx,
    sy,
    sz,
  ]);
}
function apply4(m, p) {
  return [0, 1, 2, 3].map((r) =>
    sum([0, 1, 2, 3].map((k) => mul(m[k * 4 + r], p[k]))),
  );
}

export function evaluateActualAlgorithm(inputs, x) {
  B.valid(x);
  x = A.variable(x);
  const ctx = {
      sqrtMinimum: Infinity,
      sqrtMaximum: 0,
      sqrtSites: {},
      branches: [],
    },
    source = inputs.source0,
    H = V(source.left_thigh.position),
    K = V(source.left_shin.position),
    F = V(source.left_foot.position),
    upper = length(vsub(K, H), ctx, 'IK.upper'),
    lower = length(vsub(F, K), ctx, 'IK.lower'),
    offset = [x, C(inputs.fixedY), C(0)],
    start = vadd(H, offset),
    D = vsub(F, start),
    distance = length(D, ctx, 'IK.distance'),
    axis = scale(D, div(C(1), distance)),
    along = div(
      add(sub(mul(upper, upper), mul(lower, lower)), mul(distance, distance)),
      mul(C(2), distance),
    ),
    height = sqrtNormal(
      sub(mul(upper, upper), mul(along, along)),
      ctx,
      'IK.height',
    ),
    pole0 = vsub(K, H),
    pole = unit(vsub(pole0, scale(axis, dot(pole0, axis))), ctx, 'IK.pole'),
    knee = vadd(vadd(start, scale(axis, along)), scale(pole, height)),
    upperQ = qmul(
      align(vsub(K, H), vsub(knee, start), ctx),
      V(source.left_thigh.quaternion),
    ),
    lowerQ = qmul(
      align(vsub(F, K), vsub(F, knee), ctx),
      V(source.left_shin.quaternion),
    ),
    needed = ['root', 'pelvis', 'left_thigh', 'left_shin', 'left_foot'],
    hierarchy = new Map(inputs.hierarchy.map((r) => [r.name, r])),
    desired = new Map(),
    actual = new Map();
  for (const name of needed) {
    const b = hierarchy.get(name);
    assert(b);
    assert(
      b.parent === null || needed.includes(b.parent),
      'uncovered hierarchy ancestor',
    );
    let position = vadd(
        V(source[name].position),
        name === 'root' ? V([0, 0, 0]) : offset,
      ),
      q = V(source[name].quaternion);
    if (name === 'left_thigh') {
      position = start;
      q = upperQ;
    }
    if (name === 'left_shin') {
      position = knee;
      q = lowerQ;
    }
    if (name === 'left_foot') position = F;
    const neutral = rotation(V(b.restWorld), ctx, name + '.neutral-prefix'),
      world = compose(vadd(position, V(inputs.datum)), qmul(q, neutral));
    desired.set(name, world);
    const parentDesired =
        b.parent === null ? identity() : desired.get(b.parent),
      local = multiply(inverse(parentDesired), world),
      recomposed = decomposeRecompose(local, ctx, name + '.local');
    actual.set(
      name,
      b.parent === null
        ? recomposed
        : multiply(actual.get(b.parent), recomposed),
    );
  }
  let point = V(inputs.geometry.position);
  inputs.geometry.morphs.forEach((m, n) => {
    point = vadd(point, scale(V(m), C(inputs.geometry.amounts[n])));
  });
  const base = [...point, C(1)];
  let target = V([0, 0, 0]);
  for (const part of inputs.parts) {
    const worldBind = multiply(actual.get(part.bone), V(part.inverseBind)),
      transformed = apply4(worldBind, base);
    target = target.map((value, index) =>
      add(value, mul(transformed[index], C(part.weight))),
    );
  }
  return {
    runtimeY: target[1],
    kneeY: knee[1],
    sqrtMinimum: ctx.sqrtMinimum,
    sqrtMaximum: ctx.sqrtMaximum,
    branches: ctx.branches,
    sqrtSites: ctx.sqrtSites,
  };
}
