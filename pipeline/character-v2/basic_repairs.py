"""One compact shoulder derivation and explicit two-exercise contact corrections."""
import importlib.util
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('basic_repair_catalog', HERE / 'catalog_motion.py')
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)

IDS = ('forearm-plank', 'supine-serratus-punch')
# Measured common edge: absX .184-.187, Y1.268-1.270, Z-.096..-.093.
# Three C1 collars join exactly to the unchanged native reference outside.
DOMAIN = {'x': (.14, .18, .21, .26), 'y': (1.18, 1.25, 1.29, 1.37),
          'z': (-.19, -.13, -.065, .015), 'chestBlend': .30}
# Independent fixed-patch diagnostics measured ~11.3mm forearm gaps, an8.44mm
# sacral penetration and19.43mm upper-back gap; no tolerance was changed.
CONTACT = {'forearm-plank': {'rootY': -.0113, 'spineX': 0.},
           'supine-serratus-punch': {'rootY': .00844, 'spineX': -.10}}


def smooth(a, b, value):
    t = max(0., min(1., (value-a)/(b-a)))
    return t*t*(3-2*t)


def support(point):
    if len(point) != 3 or not all(math.isfinite(value) for value in point):
        raise ValueError('Expected finite native reference point')
    amount = DOMAIN['chestBlend']
    for axis, value in zip(('x', 'y', 'z'), (abs(point[0]), point[1], point[2])):
        a, b, d, e = DOMAIN[axis]
        amount *= smooth(a, b, value)*(1-smooth(d, e, value))
    return amount


def derive(point, reference, current=None):
    amount = support(point)*smooth(0., .15, reference.get('chest', 0.))
    if amount == 0:
        result = dict(reference)
    else:
        if 'chest' not in reference or len(reference) > 4:
            raise ValueError('Compact shoulder support must retain existing chest semantic slot')
        result = {name: weight*(1-amount) for name, weight in reference.items()}
        result['chest'] += amount*sum(reference.values())
    if current is not None and current != reference and current != result:
        raise ValueError('Current field is not the immutable reference or this exact derivation')
    return result


def corrected(exercise, time):
    if exercise not in IDS:
        raise ValueError('No declared contact correction for this exercise')
    k = c.k
    bones = k.enhanced_bones(c.legacy.BONES) if k.PROFILES[exercise].get('rig') == 'upper-quarter-v2' else c.legacy.BONES
    pose = k.motion_pose(bones, time, exercise, c.legacy.pose)
    source, source_q = k.forward(bones, pose)
    declaration = CONTACT[exercise]
    position, quaternion = pose[1]
    pose[1] = (k.add(position, (0, declaration['rootY'], 0)), quaternion)
    if declaration['spineX']:
        position, quaternion = pose.get(2, (None, k.IDENTITY))
        pose[2] = (position, k.multiply(quaternion, k.axis_x(declaration['spineX'])))
    for leg in (6, 9):
        # Keep original physical foot transforms, not an animated proxy marker.
        k.limb(bones, pose, leg, source[leg+2], (0, 1, 0), source_q[leg+2])
    points, rotations = k.forward(bones, pose)
    joints = {bone[0]: {'position': points[i], 'rotation': rotations[i]} for i, bone in enumerate(bones)}
    return joints


def frames(exercise):
    return [{'time': i/c.FPS, 'joints': corrected(exercise, i/c.FPS), 'markers': {},
             'morphWeights': c.pilot.corrective_weights(corrected(exercise, i/c.FPS))}
            for i in range(c.FPS*c.DURATION+1)]


def field(points, edges, reference):
    if len(points) != len(reference):
        raise ValueError('Mismatched native reference domain')
    values = [derive(point, old) for point, old in zip(points, reference)]
    active = {i for i, (old, new) in enumerate(zip(reference, values)) if old != new}
    boundary = [(a, b) for a, b in edges if (a in active) != (b in active)]
    def gradient(pair, weights):
        a, b = pair
        distance = math.dist(points[a], points[b])
        return (sum(abs(weights[a].get(n, 0)-weights[b].get(n, 0))
                    for n in set(weights[a]) | set(weights[b]))/distance if distance >= .001 else None)
    report = {'domain': DOMAIN, 'changedVertices': len(active),
              'boundaryEdges': [{'vertices': [a, b], 'positions': [points[a], points[b]],
                                 'lengthMeters': math.dist(points[a], points[b]),
                                 'gradientBefore': gradient((a, b), reference),
                                 'gradientAfter': gradient((a, b), values)} for a, b in boundary]}
    assert all(values[i] == reference[i] for i in range(len(points)) if i not in active)
    return values, report
