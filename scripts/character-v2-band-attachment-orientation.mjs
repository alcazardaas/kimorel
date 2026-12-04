/** Dot-angle requires unit quaternion operands; scale is checked independently. */
import assert from 'node:assert/strict';
export function orientationDeficit(actual, expected) {
  for (const q of [actual, expected])
    assert(
      q.toArray().every(Number.isFinite) &&
        Number.isFinite(q.lengthSq()) &&
        q.lengthSq() > 0,
      'Non-finite or zero attachment quaternion',
    );
  return (
    1 - Math.abs(actual.clone().normalize().dot(expected.clone().normalize()))
  );
}
