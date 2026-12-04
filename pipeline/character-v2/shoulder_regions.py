"""Reference-owned chest/upper-arm shoulder field; no pose inputs or body writes."""
import math

DOMAIN = {'x': (.14,.18,.21,.26), 'y': (1.18,1.25,1.29,1.37),
          'posterior': (-.19,-.13), 'oldAnterior': (-.065,.015),
          'anterior': (.01979544386267662,.11695960909128189)}
MAX_STRENGTH = math.nextafter(1.,0.)


def smooth(a,b,x):
    t=max(0.,min(1.,(x-a)/(b-a)))
    return t*t*(3-2*t)


def ownership(reference,side):
    if side not in ('left','right'):
        raise ValueError('Unknown semantic side')
    chest,arm=reference.get('chest',0.),reference.get(side+'_upper_arm',0.)
    if not all(math.isfinite(x) and x>=0 for x in (chest,arm)):
        raise ValueError('Invalid native ownership')
    total=chest+arm
    q=chest/total if total else 1.
    torso=smooth(0.,1.,q)
    return torso,1-torso


def coefficients(point,reference):
    if len(point)!=3 or not all(math.isfinite(x) for x in point):
        raise ValueError('Expected finite neutral reference point')
    side='left' if point[0]>=0 else 'right'
    x,y,z=point
    a=smooth(.14,.18,abs(x))*(1-smooth(.21,.26,abs(x)))
    a*=smooth(1.18,1.25,y)*(1-smooth(1.29,1.37,y))
    a*=smooth(-.19,-.13,z)*smooth(0.,.15,reference.get('chest',0.))
    old=a*(1-smooth(-.065,.015,z))
    new=a*(1-smooth(*DOMAIN['anterior'],z))
    extension=new-old
    torso,arm=ownership(reference,side)
    return {'baseline':.3*old,'torso':extension*torso,'arm':extension*arm,'side':side}


def derive(point,reference,torso,arm):
    if not all(math.isfinite(x) and 0<=x<=MAX_STRENGTH for x in (torso,arm)):
        raise ValueError('Invalid independent shoulder strengths')
    if not reference or len(reference)>4 or any(not math.isfinite(x) or x<=0 for x in reference.values()):
        raise ValueError('Expected positive native slots, at most four')
    total=sum(reference.values())
    if abs(total-1)>1e-6:
        raise ValueError('Invalid immutable native weight sum')
    c=coefficients(point,reference)
    t,a=torso*c['torso'],arm*c['arm']
    amount=c['baseline']+t+a
    if amount==0:
        return dict(reference)
    if 'chest' not in reference or a>0 and c['side']+'_upper_arm' not in reference:
        raise ValueError('Correction would introduce a native semantic slot')
    result={name:w*(1-amount) for name,w in reference.items()}
    result['chest']+=(c['baseline']+t)*total
    if a>0:
        result[c['side']+'_upper_arm']+=a*total
    if any(w<=0 or not math.isfinite(w) for w in result.values()):
        raise ValueError('Correction erased a positive native influence')
    return result
