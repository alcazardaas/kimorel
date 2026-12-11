"""One derived cuff-center placement; original marker, tube and source bones unchanged."""
import importlib.util
import json
import math
from pathlib import Path
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('hamstring_attachment_reference',HERE/'band_attachments_v2.py')
s=importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c,BODY,DERIVED=s.c,s.BODY,s.DERIVED
IDS=('seated-band-hamstring-curl',)
CANONICAL_FRAMES=c.frames


def plan():
    value=json.loads((HERE/'hamstring-cuff-plan.json').read_text())
    if value.get('schema')!='kimorel.hamstring-cuff-plan/v1' or value.get('selection')!=list(IDS):
        raise ValueError('Exact hamstring cuff inventory required')
    c.verify_hashes(c.ROOT,value['sources'])
    if value['bodySha256']!=DERIVED['character.glb']:
        raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:
        raise ValueError('Unsupported hamstring cuff source')
    row=plan()['result'];construction=row['construction'];root=construction['rootY'];dy,dz=construction['cuffDelta'];rect=construction['chosenRectangle']['rectangle']
    if (row['physical']['failures'] or not construction['feasible'] or not all(math.isfinite(x) for x in [root,dy,dz])
            or root!=(construction['rootDerivation']['lower']+construction['rootDerivation']['upper'])/2
            or dy!=(rect[0]+rect[1])/2 or dz!=(rect[2]+rect[3])/2
            or not -.0225<dy<.0225 or not -.115<dz<.115
            or rect not in construction['regions']):
        raise ValueError('No verified hamstring cuff center')
    old=c.k.PROFILES[exercise]['elasticBand']['attachments'][0]['strap']['center']
    return {'rootY':root,'cuffCenter':[old[0],old[1]+dy,old[2]+dz],'cuffDelta':[dy,dz],
            'markerReference':'original-canonical-marker-and-tube-endpoint','morphReference':'original-canonical-before-root-placement'}


def inventory():
    return [r for r in c.inventory() if r['id'] in IDS]


def selection():
    rows=inventory()
    if tuple(r['id']for r in rows)!=IDS or any(r['clip']!='rep' or r['kind']!='repetition'for r in rows):
        raise ValueError('Hamstring cuff repetition identity changed')
    for r in rows:correction(r['id'])
    return rows


def root_for(exercise):return correction(exercise)['rootY']


def frames(exercise):
    root=root_for(exercise);result=CANONICAL_FRAMES(exercise)
    for frame in result:
        for name,joint in frame['joints'].items():
            if name!='root':joint['position']=c.k.add(joint['position'],(0.,root,0.))
    return result


def equipment_frames(exercise):
    if exercise not in IDS:raise ValueError('Unsupported hamstring band')
    return s.equipment_frames(exercise)


def hands(exercise):return s.hands(exercise)
def active_positions():return s.active_positions()
def grip_basis():return s.grip_basis()
def support_geometry(exercise):return s.support_geometry(exercise)


def inputs():
    result=s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name!='catalog-v2-hamstring-cuff-1':
            result.update({file.relative_to(c.ROOT).as_posix():c.digest(file)for file in directory.rglob('*')if file.is_file()})
    return result
