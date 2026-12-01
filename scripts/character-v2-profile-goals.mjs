/** Canonical goals measured independently of rig-local rest-axis conventions. */
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
export function profileGoals(scene, profile) {
  const goals = [
    ...(profile.articulations ?? []).map((g) => ({ ...g, mode: 'angle' })),
    ...(profile.translations ?? []).map((g) => ({ ...g, mode: 'translation' })),
    ...(profile.jointTravel ?? []).map((g) => ({ ...g, mode: 'travel' })),
  ].map((g) => ({ ...g, maximum: 0 }));
  const first = new Map();
  return {
    sample(frame) {
      for (const g of goals) {
        const bone = scene.getObjectByName(g.bone);
        assert(bone?.isBone);
        const value =
          g.mode === 'angle'
            ? bone.getWorldQuaternion(new Quaternion())
            : bone.getWorldPosition(new Vector3());
        if (g.mode === 'translation')
          value.sub(bone.parent.getWorldPosition(new Vector3()));
        if (frame === 0) first.set(g, value.clone());
        g.maximum = Math.max(
          g.maximum,
          g.mode === 'angle'
            ? value.angleTo(first.get(g))
            : Math.abs(
                value.getComponent(g.axis) - first.get(g).getComponent(g.axis),
              ),
        );
      }
    },
    finish() {
      const failures = goals
        .filter(
          (g) =>
            g.maximum < (g.minRadians ?? g.minMeters) ||
            g.maximum > (g.maxRadians ?? g.maxMeters ?? Infinity),
        )
        .map((g) => 'Authored ' + g.mode + ' ' + g.bone);
      return { goals, failures };
    },
  };
}
