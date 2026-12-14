"""Measured bench-press torso/neck arcs with original chest/head WORLD orientations."""
import importlib.util
import json
import math
from pathlib import Path
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('bench_press_shared_reference',HERE/'shared_loads.py')
s=importlib.util.module_from_spec(spec);spec.loader.exec_module(s)
c,BODY,DERIVED=s.c,s.BODY,s.DERIVED
IDS=('barbell-bench-press',)
CANONICAL_FRAMES=c.frames


def plan():
    value=json.loads((HERE/'bench-press-plan.json').read_text())
    if value.get('schema')!='kimorel.bench-press-plan/v1' or value.get('selection')!=list(IDS) or [r['id'] for r in value.get('results',[])]!=list(IDS):
        raise ValueError('Exact bench-press inventory required')
    c.verify_hashes(c.ROOT,value['sources'])
    if value['bodySha256']!=DERIVED['character.glb']:raise ValueError('Wrong immutable body')
    return value


def correction(exercise):
    if exercise not in IDS:raise ValueError('Unsupported bench-press source')
    row=plan()['results'][0];a=row['construction'];angles=[a['spineX'],a['neckX']]
    if (not all(math.isfinite(x) and abs(x)<=.25 for x in angles) or a['rootY']!=0
            or a['reserveMeters']!=.00002 or a['neck']['penetrationReserveMeters']!=.00002
            or len(a['phases'])!=121 or len(a['neck']['phases'])!=121
            or a['spineX']!=min((x for r in a['intervals'] for x in r),key=abs)
            or a['neckX']!=min((x for r in a['neck']['intervals'] for x in r),key=abs)
            or row['physical']['failures'] or row['physical']['status']!='virtual-preflight-pass-not-exported'
            or row['morphReference']!='original-canonical-before-torso-placement'):
        raise ValueError('No verified bench-press construction')
    return {'spineX':a['spineX'],'neckX':a['neckX'],'morphReference':row['morphReference']}


def corrected(frame,angles):
    k=c.k;j=frame['joints'];q=k.axis_x(angles['spineX'])
    shift=k.sub(k.add(j['spine']['position'],k.rotate(k.sub(j['chest']['position'],j['spine']['position']),q)),j['chest']['position'])
    j['spine']['rotation']=k.multiply(q,j['spine']['rotation'])
    bones=k.enhanced_bones(c.legacy.BONES)
    for i,b in enumerate(bones):
        n=i
        while n is not None and n>=0 and bones[n][0]!='chest':n=bones[n][1]
        if n is not None and n>=0 and b[0] in j:j[b[0]]['position']=k.add(j[b[0]]['position'],shift)
    nq=k.axis_x(angles['neckX']);n,h=j['neck'],j['head']
    h['position']=k.add(n['position'],k.rotate(k.sub(h['position'],n['position']),nq))
    n['rotation']=k.multiply(nq,n['rotation'])
    return shift


def frames(exercise):
    angles=correction(exercise);result=CANONICAL_FRAMES(exercise)
    for frame in result:corrected(frame,angles)
    return result


def equipment_frames(exercise):
    angles=correction(exercise);result=[]
    for i,frame in enumerate(CANONICAL_FRAMES(exercise)):
        shift=corrected(frame,angles);value=c.k.equipment_pose(c.legacy.BONES,i/30,exercise,c.legacy.pose)['barbell']
        result.append({'translation':c.k.add(c.k.add(value['translation'],c.ROOT_OFFSET),shift),'rotation':value['rotation']})
    return result


def selection():
    rows=[r for r in c.inventory() if r['id'] in IDS and correction(r['id'])]
    if tuple(r['id'] for r in rows)!=IDS or any(r['clip']!='rep' or r['kind']!='repetition' for r in rows):raise ValueError('Bench-press repetition identity changed')
    return rows


def geometry(exercise):correction(exercise);return s.geometry(exercise)
def markers(exercise):correction(exercise);return s.markers(exercise)
def support_geometry(exercise):correction(exercise);return s.support_geometry(exercise)
def grip_basis():return s.grip_basis()
def active_positions():return s.active_positions()


def inputs():
    result=s.inputs()
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name!='catalog-v2-bench-press-1':
            result.update({file.relative_to(c.ROOT).as_posix():c.digest(file) for file in directory.rglob('*') if file.is_file()})
    return result
