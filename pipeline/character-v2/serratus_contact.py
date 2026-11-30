"""One declared contact-only correction; reuse the immutable shoulder body."""
import importlib.util
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('serratus_contact_reference', HERE / 'basic_repairs.py')
r = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(r)
c = r.c
ID = 'supine-serratus-punch'
# One linear two-constraint solve from the retained actual fixed upper-back gap
# (14.0003mm) and head penetration (-2.6140mm). A -0.001rad read-only differential
# gives back0.1593/head0.5668 m/rad. Target back6mm/head-1mm; rounded declarations.
# This is not a contact-patch change, weight solve or iterative threshold search.
# Whole-skin lower root interval1.222817mm, fixed-back upper1.963673mm
# relative to rootY-3.32mm. Select their midpoint; observed exact pose must
# still pass independent export QA. Preserve the rejected -3.32mm proposal.
CONTACT = {'rootY': -.001727, 'spineX': -.0764}
INPUT_BODY = {
    'source.blend': '23e8c14e891416336e53cddea62fc43ffb9cfdaec7deafd0f9ce25497df5f8cc',
    'character.glb': '07a91b6b90cd9ae756ac6056e536a67a326690562bc4b5fa3751ac3b89b57b86',
    'native-weight-proof.json': '7bbed0f3683ad0aa4f9809b66e27150a4f428821dbc7959876293145f888f5b0',
}


def corrected(time):
    k = c.k
    bones = k.enhanced_bones(c.legacy.BONES)
    pose = k.motion_pose(bones, time, ID, c.legacy.pose)
    source, rotations = k.forward(bones, pose)
    position, quaternion = pose[1]
    pose[1] = (k.add(position, (0, CONTACT['rootY'], 0)), quaternion)
    position, quaternion = pose.get(2, (None, k.IDENTITY))
    pose[2] = (position, k.multiply(quaternion, k.axis_x(CONTACT['spineX'])))
    for leg in (6, 9):
        k.limb(bones, pose, leg, source[leg+2], (0, 1, 0), rotations[leg+2])
    points, rotations = k.forward(bones, pose)
    return {bone[0]: {'position': points[i], 'rotation': rotations[i]} for i, bone in enumerate(bones)}


def frames():
    values = []
    for i in range(c.FPS*c.DURATION+1):
        joints = corrected(i/c.FPS)
        values.append({'time': i/c.FPS, 'joints': joints, 'markers': {},
                       'morphWeights': c.pilot.corrective_weights(joints)})
    return values
