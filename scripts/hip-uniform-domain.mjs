/** Necessary outer reach preimage, including rounding of start/delta/distance. */
import assert from 'node:assert/strict';
import * as I from './hip-runtime-intervals.mjs';
const square = (a) => I.mul(a, a);
function norm(a) {
  return I.sqrt(I.add(I.add(square(a[0]), square(a[1])), square(a[2])));
}
export function reachPreimage(source, names, fixedY) {
  const [h, k, f] = names.map((name) => I.V(source[name].position));
  const upper = norm(I.vsub(k, h)),
    lower = norm(I.vsub(f, k));
  const radius = I.add(upper, lower)[1];
  // For every rounding direction, fl(sqrt(S)) <= radius implies
  // S < nextUp(radius)^2. Inverting each rounded positive sum/product
  // widens by a neighbouring float BEFORE applying the real inverse.
  const sumMaximum = square(I.C(I.up(radius)))[1];
  const dy = I.sub(f[1], I.add(h[1], I.C(fixedY))),
    dz = I.sub(f[2], h[2]);
  const sy = I.sq(dy),
    sz = I.sq(dz);
  const beforeLastAdd = I.sub(I.C(I.up(sumMaximum)), I.C(sz[0]))[1];
  const sxMaximum = I.sub(I.C(I.up(beforeLastAdd)), I.C(sy[0]))[1];
  assert(sxMaximum >= 0, 'Empty outer reach disk');
  const deltaMaximum = I.sqrt(I.C(I.up(sxMaximum)))[1];
  // fl(Fx-startX) lies inside [-deltaMaximum,+deltaMaximum].
  // First undo subtraction, then fl(Hx+X), both with outward preimages.
  const start = I.sub(f[0], [I.down(-deltaMaximum), I.up(deltaMaximum)]);
  const domain = I.sub([I.down(start[0]), I.up(start[1])], h[0]);
  return {
    names,
    upper,
    lower,
    radius,
    dy,
    dz,
    sumMaximum,
    sxMaximum,
    deltaMaximum,
    domain,
  };
}
export function actualReachDomain(inputs) {
  const leftArm = reachPreimage(
    inputs.source0,
    ['left_upper_arm', 'left_forearm', 'left_hand'],
    inputs.fixedY,
  );
  const rightLeg = reachPreimage(
    inputs.source60,
    ['right_thigh', 'right_shin', 'right_foot'],
    inputs.fixedY,
  );
  const domain = [
    Math.max(leftArm.domain[0], rightLeg.domain[0]),
    Math.min(leftArm.domain[1], rightLeg.domain[1]),
  ];
  I.valid(domain);
  assert(domain[0] < domain[1]);
  return {
    domain,
    leftArm,
    rightLeg,
    scope:
      'Necessary outer reach only; all-four-chain constraints may shrink this superset.',
  };
}
