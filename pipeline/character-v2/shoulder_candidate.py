"""Independent Float32 stages for one authorized reference-owned candidate; no writes."""
import math
import struct


def f32(x):
    return struct.unpack('<f', struct.pack('<f', x))[0]


def quantize_native(ideal):
    if not ideal or len(ideal)>4 or any(not math.isfinite(w) or w<=0 for w in ideal.values()):
        raise ValueError('Expected positive finite existing native slots')
    names=sorted(ideal)
    native={n:f32(ideal[n]) for n in names}
    if any(w<=0 for w in native.values()):
        raise ValueError('Float32 native stage erased influence')
    total=sum(native.values())
    if abs(total-1)>1e-6:
        raise ValueError('Native sum changed')
    restored={n:f32(native[n]/total) for n in names}
    total=sum(restored.values())
    loaded={n:f32(restored[n]*(1/total)) for n in names}
    return {'native':native,'restored':restored,'loaded':loaded}
