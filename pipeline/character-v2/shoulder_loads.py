"""Explicit two-ID shoulder-body export contract; immutable source motions."""
import importlib.util
import json
import re
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parent.parent

def load(name):
    spec=importlib.util.spec_from_file_location('shoulder_load_'+name,HERE/(name+'.py'))
    value=importlib.util.module_from_spec(spec);spec.loader.exec_module(value)
    return value

history=load('shoulder_load_source_history')
base=load('standing_loads')
c=base.c
IDS=('barbell-overhead-press','dumbbell-pullover')
BODY=HERE/'shoulder-candidate-native-1'
DERIVED={name:json.loads((BODY/'manifest.json').read_text())['files'][name]['sha256'] for name in ('source.blend','character.glb','native-weight-proof.json')}

def checked(relative):
    if not re.fullmatch(r'[A-Za-z0-9_@.-]+(?:/[A-Za-z0-9_@.-]+)*',relative) or any(p in ('.','..') for p in relative.split('/')):
        raise ValueError('Unsafe input path')
    target=ROOT
    for part in relative.split('/'):
        target=target/part
        if target.is_symlink():raise ValueError('Symlink source path')
    if not target.is_file():raise ValueError('Missing source-ready input')
    return target

def source_path(path,sha):
    return history.source_path(path,sha)

def verify_hashes(sources):
    history.verify_current()
    for path,sha in sources.items():
        source_path(path,sha)

def plan():
    value=json.loads((HERE/'shoulder-load-plan.json').read_text())
    if value['schema']!='kimorel.shoulder-load-plan/v1' or value['ids']!=list(IDS) or value['rootY']!=0:
        raise ValueError('Wrong bounded shoulder load plan')
    verify_hashes(value['sources'])
    if value['inputBody']!=DERIVED or len(value['results'])!=2 or {r['id'] for r in value['results']}!=set(IDS):
        raise ValueError('Wrong new body or exercise selection')
    if any(r['failures'] or r['candidate']['frames']!=121 for r in value['results']):
        raise ValueError('Incomplete virtual physical proof')
    return value

def selection():
    plan()
    rows=[r for r in c.inventory() if r['id'] in IDS]
    if sorted(r['id'] for r in rows)!=list(IDS) or any(r['kind']!='repetition' or r['clip']!='rep' for r in rows):
        raise ValueError('Canonical source/clip identity changed')
    return sorted(rows,key=lambda r:r['id'])

def inputs():
    value=dict(plan()['sources'])
    for directory in HERE.glob('catalog-v2-*'):
        if directory.is_dir() and directory.name!='catalog-v2-shoulder-loads-1':
            for f in directory.rglob('*'):
                if f.is_file():value[f.relative_to(ROOT).as_posix()]=c.digest(f)
    return value

def grip_basis():
    return base.grip_basis()

def frames(exercise):
    if exercise not in IDS:raise ValueError('Unapproved shoulder exercise')
    return c.frames(exercise)

def equipment_frames(exercise):
    if exercise!='barbell-overhead-press':raise ValueError('Unsupported independent shared load')
    rows=[]
    for frame in range(121):
        v=c.k.equipment_pose(c.legacy.BONES,frame/30,exercise,c.legacy.pose)['barbell']
        x,y,z=v['translation'];rows.append({'translation':(x,y+c.ROOT_OFFSET[1],z),'rotation':v['rotation']})
    return rows

def geometry(exercise):
    if exercise!='barbell-overhead-press':raise ValueError('Unsupported barbell geometry')
    return c.legacy.barbell.geometry()

def markers(exercise):
    if exercise!='barbell-overhead-press':raise ValueError('Unsupported shared grip')
    span=c.k.PROFILES[exercise].get('barGripSpan',c.legacy.barbell.GRIP_SPAN)
    return {side:{'hand':(sign*.02,-.055,.005),'load':(sign*span,0.,0.)} for side,sign in (('left',1),('right',-1))}

def support_geometry(exercise):
    if exercise not in IDS:raise ValueError('Unsupported support')
    return [{**instance,'positions':v,'normals':n,'indices':i} for instance in c.k.PROFILES[exercise].get('props',[]) for v,n,i in [c.legacy.props.geometry(instance['id'])]]

def records():
    return json.loads((BODY/'native-weight-proof.json').read_text())['records']

def verify_opened_records(actual):
    expected=records()
    if len(actual)!=26545 or len(expected)!=26545:raise ValueError('Native cache cardinality changed')
    for a,b in zip(actual,expected):
        if tuple(a['position'])!=tuple(b['position']) or a['weights']!=b['weights']:
            raise ValueError('Opened native cache weights/geometry changed')
    return expected
