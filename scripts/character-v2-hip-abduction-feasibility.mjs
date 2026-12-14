/** Necessary-condition rejection of one endpoint-preserving placement family. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { Matrix4, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  virtualRetarget,
  meshEdges,
} from './character-v2-virtual-retarget.mjs';
import { skinPositions } from './character-v2-shoulder-candidate-physical.mjs';
import {
  contractFor,
  anatomicalPatches,
} from './character-v2-floor-contracts.mjs';

export const id = 'side-lying-hip-abduction';
export const bodyFile =
  'pipeline/character-v2/shoulder-candidate-native-1/character.glb';
export const reportFile =
  'pipeline/character-v2/hip-abduction-source-diagnostics-1/report.json';
export const sourceFile = 'assets/exercises/side-lying-hip-abduction.glb';
export const expectedBodySha =
  '0655f662481ae36a4364ea4db43a3a6b66cf80dc0a3468dea32ffbefc4b46802';
export const expectedSourceSha =
  '908b1ae11f4b446558d604cfd77c43b481964155ceed900962a32b59c2d50b3a';
export const contactMaximum = 0.008;
// Outward allowance for floating-point evaluation, not a relaxed physical gate.
export const arithmeticAllowance = 1e-7;
const datum = -0.008360867388546467;
export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

function finite(values) {
  assert(values.every(Number.isFinite), 'Non-finite certificate input');
}
const angle = (value) => Math.acos(Math.max(-1, Math.min(1, value)));

/** Fixed ankle + exact segment lengths enclose EVERY possible knee bend plane. */
export function reachEnvelope({ hip, knee, foot }) {
  [hip, knee, foot].forEach(finite);
  const h = new Vector3(...hip),
    k = new Vector3(...knee),
    f = new Vector3(...foot),
    upper = h.distanceTo(k),
    lower = k.distanceTo(f),
    originalDistance = h.distanceTo(f),
    delta = f.clone().sub(h),
    minimumDistance = Math.hypot(delta.x, delta.z),
    radicand = (upper + lower) ** 2 - minimumDistance ** 2;
  assert(upper > 0 && lower > 0 && minimumDistance > Math.abs(upper - lower));
  assert(radicand >= 0, 'Original endpoint outside necessary reach sphere');
  const radius = Math.sqrt(radicand),
    rootInterval = [delta.y - radius, delta.y + radius],
    maximumRoot = Math.max(...rootInterval.map(Math.abs)),
    directionAngle = Math.asin(Math.min(1, maximumRoot / minimumDistance)),
    cone = (length, other, distance) =>
      angle(
        (length ** 2 + distance ** 2 - other ** 2) / (2 * length * distance),
      ),
    upperAngle =
      cone(upper, lower, originalDistance) +
      cone(upper, lower, minimumDistance) +
      directionAngle,
    lowerAngle =
      cone(lower, upper, originalDistance) +
      cone(lower, upper, minimumDistance) +
      directionAngle;
  // These cones decrease with distance throughout THIS declared reach interval.
  assert(minimumDistance ** 2 > Math.abs(upper ** 2 - lower ** 2));
  assert(
    maximumRoot < minimumDistance &&
      upperAngle < Math.PI &&
      lowerAngle < Math.PI,
  );
  return {
    upper,
    lower,
    originalDistance,
    minimumDistance,
    rootInterval,
    maximumRoot,
    upperAngle,
    lowerAngle,
  };
}

/** Triangle/chord inequalities for shortest-arc segment transport (no new twist). */
export function lowerContribution(part, reach, torso) {
  finite([
    part.weight,
    part.radius,
    part.originalY,
    torso.spineY,
    torso.length,
  ]);
  assert(part.weight > 0 && part.radius >= 0 && torso.length > 0);
  const upperChord = 2 * Math.sin(reach.upperAngle / 2),
    lowerChord = 2 * Math.sin(reach.lowerAngle / 2);
  switch (part.bone) {
    case 'pelvis':
      return part.originalY - reach.maximumRoot;
    case 'left_thigh':
      return part.originalY - reach.maximumRoot - upperChord * part.radius;
    case 'left_shin':
      return (
        part.originalY -
        reach.maximumRoot -
        reach.upper * upperChord -
        lowerChord * part.radius
      );
    case 'left_foot':
      return part.originalY;
    case 'spine':
      return torso.spineY - reach.maximumRoot - part.radius;
    case 'chest':
      // Permit arbitrary spine AND chest orientation: a conservative superset.
      return torso.spineY - reach.maximumRoot - torso.length - part.radius;
    default:
      throw Error('Unsupported patch influence ' + part.bone);
  }
}

export function certificate(inputs) {
  assert.equal(
    inputs.patch.length,
    172,
    'Complete fixed pelvisSide patch required',
  );
  assert.equal(new Set(inputs.patch.map((r) => r.vertex)).size, 172);
  const reach = reachEnvelope(inputs.chain),
    rows = inputs.patch.map((row) => {
      assert(
        Number.isInteger(row.vertex) && row.vertex >= 0 && row.vertex < 26939,
      );
      assert(row.parts.length > 0 && row.parts.length <= 4);
      assert(Math.abs(row.parts.reduce((n, p) => n + p.weight, 0) - 1) < 1e-6);
      const lower =
        row.parts.reduce(
          (n, p) => n + p.weight * lowerContribution(p, reach, inputs.torso),
          0,
        ) - arithmeticAllowance;
      return { vertex: row.vertex, lower };
    }),
    limiting = rows.reduce((a, b) => (a.lower < b.lower ? a : b));
  return {
    reach,
    rows,
    limiting,
    contactMaximum,
    arithmeticAllowance,
    rejected: limiting.lower > contactMaximum,
  };
}

export function verifyCertificate(value) {
  assert.equal(value.schema, 'kimorel.hip-abduction-family-rejection/v1');
  assert.equal(value.id, id);
  assert.equal(value.frame, 0);
  assert.deepEqual(value.proof, certificate(value.inputs));
  assert(value.proof.rejected, 'No necessary-condition rejection established');
}

function snapshot(mesh, patch) {
  const bones = new Map(mesh.skeleton.bones.map((b) => [b.name, b])),
    position = (name) => bones.get(name).getWorldPosition(new Vector3());
  assert(mesh.bindMatrix.equals(new Matrix4()));
  assert(mesh.bindMatrixInverse.equals(new Matrix4()));
  assert(mesh.matrixWorld.equals(new Matrix4()));
  return {
    chain: {
      hip: position('left_thigh').toArray(),
      knee: position('left_shin').toArray(),
      foot: position('left_foot').toArray(),
    },
    torso: {
      spineY: position('spine').y,
      length: position('spine').distanceTo(position('chest')),
    },
    patch: patch.map((vertex) => {
      const point = new Vector3().fromBufferAttribute(
        mesh.geometry.attributes.position,
        vertex,
      );
      for (const [index, morph] of (
        mesh.geometry.morphAttributes.position ?? []
      ).entries())
        point.addScaledVector(
          new Vector3().fromBufferAttribute(morph, vertex),
          mesh.morphTargetInfluences[index],
        );
      const parts = [];
      for (let slot = 0; slot < 4; slot++) {
        const weight = mesh.geometry.attributes.skinWeight.getComponent(
          vertex,
          slot,
        );
        if (!weight) continue;
        const index = mesh.geometry.attributes.skinIndex.getComponent(
            vertex,
            slot,
          ),
          bone = mesh.skeleton.bones[index],
          placed = point
            .clone()
            .applyMatrix4(mesh.skeleton.boneInverses[index])
            .applyMatrix4(bone.matrixWorld);
        parts.push({
          bone: bone.name,
          weight,
          radius: placed.distanceTo(position(bone.name)),
          originalY: placed.y,
        });
      }
      return { vertex, parts };
    }),
  };
}

export async function buildReport() {
  const catalog = JSON.parse(
      await readFile('packages/data/src/exercises.json'),
    ),
    row = catalog.find((r) => r.id === id);
  assert.equal('assets/' + row.animation.file, sourceFile);
  assert.equal(row.animation.clip, 'rep');
  assert.equal(row.animation.kind ?? 'repetition', 'repetition');
  assert.equal(sha(await readFile(sourceFile)), expectedSourceSha);
  assert.equal(sha(await readFile(bodyFile)), expectedBodySha);
  const bytes = await readFile(bodyFile),
    parsed = await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    ),
    reference = parsed.scene
      .getObjectsByProperty('isSkinnedMesh', true)
      .find((m) => m.skeleton.bones.length === 50),
    v = await virtualRetarget(id),
    profile = JSON.parse(
      await readFile('pipeline/character/motion-profiles.json'),
    )[id],
    contract = contractFor(id, profile),
    patches = anatomicalPatches(v.mesh, contract),
    edges = meshEdges(v.mesh),
    phases = [];
  assert.deepEqual(
    contract.rules.map((r) => r.patch),
    ['pelvisSide', 'shoulderSide'],
  );
  assert.equal(contract.paired.length, 0);
  // The diagnostic uses the same fixed selectors, but the CURRENT native weights.
  const currentPatch = anatomicalPatches(reference, contract);
  assert.deepEqual(currentPatch, patches);
  v.mesh.geometry.attributes.skinWeight.array.set(
    reference.geometry.attributes.skinWeight.array,
  );
  assert.equal(patches.pelvisSide.length, 172);
  assert.equal(patches.shoulderSide.length, 146);
  let inputs,
    maximumEdgeRatio = 0,
    maximumBulkReplayError = 0;
  try {
    for (let frame = 0; frame <= 120; frame++) {
      v.sample(frame / 30);
      const points = skinPositions(
        v.mesh,
        v.mesh.geometry.attributes.skinWeight.array,
      );
      if (frame === 0) inputs = snapshot(v.mesh, patches.pelvisSide);
      let minimum = { y: Infinity };
      for (let vertex = 0; vertex < 26939; vertex++) {
        assert(
          Number.isFinite(points[vertex * 3]) &&
            Number.isFinite(points[vertex * 3 + 1]) &&
            Number.isFinite(points[vertex * 3 + 2]),
        );
        if (points[vertex * 3 + 1] < minimum.y)
          minimum = { y: points[vertex * 3 + 1], vertex };
      }
      const supports = Object.entries(patches).map(([patch, indices]) => {
        const vertex = indices.reduce((a, b) =>
          points[a * 3 + 1] < points[b * 3 + 1] ? a : b,
        );
        return { patch, vertex, y: points[vertex * 3 + 1] };
      });
      for (const {
        pair: [a, b],
        rest,
      } of edges)
        maximumEdgeRatio = Math.max(
          maximumEdgeRatio,
          Math.hypot(
            points[a * 3] - points[b * 3],
            points[a * 3 + 1] - points[b * 3 + 1],
            points[a * 3 + 2] - points[b * 3 + 2],
          ) / rest,
        );
      for (const vertex of [minimum.vertex, ...supports.map((r) => r.vertex)])
        maximumBulkReplayError = Math.max(
          maximumBulkReplayError,
          new Vector3(...points.slice(vertex * 3, vertex * 3 + 3)).distanceTo(
            v.mesh
              .getVertexPosition(vertex, new Vector3())
              .applyMatrix4(v.mesh.matrixWorld),
          ),
        );
      phases.push({ frame, minimum, supports });
    }
  } finally {
    v.close();
  }
  const sources = {};
  for (const file of [
    'packages/data/src/exercises.json',
    bodyFile,
    sourceFile,
    'pipeline/character/motion-profiles.json',
    'pipeline/character/motion_legacy.py',
    'pipeline/character/motions.py',
    'pipeline/character-v2/catalog_motion.py',
    'scripts/character-v2-virtual-retarget.mjs',
    'scripts/character-v2-floor-contracts.mjs',
    'scripts/character-v2-shoulder-candidate-physical.mjs',
    'scripts/character-v2-hip-abduction-feasibility.mjs',
    'pipeline/character-v2/hip_abduction_reach.py',
  ])
    sources[file] = sha(await readFile(file));
  const result = {
    schema: 'kimorel.hip-abduction-family-rejection/v1',
    id,
    frame: 0,
    status: 'bounded-family-rejected-no-source-ready-or-native-export',
    family: {
      pelvis:
        'translation on WORLD Y only; original orientation and X/Z retained',
      leftLeg:
        'original fixed ankle position/orientation and exact segment lengths; shortest-arc transport without added axial twist; ANY knee bend plane',
      torso:
        'arbitrary spine and chest orientations with original spine origin and spine-to-chest segment length',
      arms: 'unrestricted endpoint-preserving IK; no arm influences in the fixed pelvis patch',
      morphs: 'original canonical BEFORE correction/IK',
    },
    datum,
    sources,
    inputs,
    proof: certificate(inputs),
    original: {
      samples: 121,
      eligibleEdges: edges.length,
      maximumEdgeRatio,
      maximumBulkReplayError,
      phases,
    },
    exportedIds: [],
    nativeExecuted: false,
    acceptedEngineeringCount: 84,
    humanApproval: false,
    anatomicalValidation: false,
    physicalDeviceApproval: false,
  };
  verifyCertificate(result);
  assert(maximumBulkReplayError < 1e-10);
  return result;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const args = process.argv.slice(2);
  assert(args.length === 1 && ['--write', '--check'].includes(args[0]));
  const report = await buildReport();
  if (args[0] === '--write')
    await writeFile(reportFile, JSON.stringify(report, null, 2) + '\n', {
      flag: 'wx',
    });
  else assert.deepEqual(JSON.parse(await readFile(reportFile)), report);
  console.log(
    'HIP_ABDUCTION_REJECTED',
    report.proof.limiting,
    report.proof.reach.rootInterval,
  );
}
