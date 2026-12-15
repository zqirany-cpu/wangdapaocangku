import json, math
from pathlib import Path
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

out = Path('G:/112211/Gemini/网站/miyoshi-redesign/.local/tilt-audit-20261210')
original = json.loads((out / 'head-faces.json').read_text())
center = Vector((-.0028905394443248912, 1.26702398647, -.1194524750306214))
rotor = {'Object_11','Object_13','Object_15','Object_17','Object_19','Object_21','Object_23','Object_25','Object_27','Object_29','Object_31','Object_33'}
fixed = {'Object_8','Object_37','Object_39','Object_41','Object_35'}
outer = {'Object_5','Object_43','Object_45'}

def candidate(radius):
    faces = []
    changed = {}
    for f in original:
        vs = []
        for raw in f['v']:
            v = raw.copy()
            if f['name'] == 'Object_37' and (v[1] < 1.14 or v[1] > 1.395):
                dx, dz = v[0] - center.x, v[2] - center.z
                r = math.hypot(dx, dz)
                if r < radius:
                    v[0], v[2] = center.x + dx * radius / r, center.z + dz * radius / r
                    changed[tuple(raw)] = v
            vs.append(v)
        faces.append({'name':f['name'], 'v':vs})
    return faces, changed

def geometry(faces, names, deg=0):
    vs, polys = [], []
    mat = Matrix.Rotation(math.radians(deg), 3, 'Y')
    for f in faces:
        if f['name'] not in names:
            continue
        i = len(vs)
        vs.extend(center + mat @ (Vector(v) - center) if deg else Vector(v) for v in f['v'])
        polys.append((i,i+1,i+2))
    bvh = BVHTree.FromPolygons(vs, polys, all_triangles=True, epsilon=0)
    edges = {}
    for p in polys:
        for a,b in ((0,1),(1,2),(2,0)):
            v,w = vs[p[a]],vs[p[b]]
            key = tuple(sorted((tuple(round(c,7) for c in v),tuple(round(c,7) for c in w))))
            edges[key] = (v,w)
    return bvh, list(edges.values())

def cross(edges, bvh):
    n = 0
    for a,b in edges:
        d = b-a
        length = d.length
        if length < 1e-7:
            continue
        hit,_,_,distance = bvh.ray_cast(a,d.normalized(),length)
        if hit is not None and distance > 1e-6 and distance < length - 1e-6:
            n += 1
    return n

def check(faces, degrees, with_outer=False):
    fb,fe = geometry(faces,fixed)
    ob,oe = geometry(faces,outer)
    rows=[]
    for deg in degrees:
        rb,re = geometry(faces,rotor,deg)
        row={'angle':deg,'rotorFixed':[cross(re,fb),cross(fe,rb)]}
        if with_outer:
            row['rotorOuter'] = [cross(re,ob),cross(oe,rb)]
        rows.append(row)
    return rows

faces = json.loads((out/'calibrated-head-faces.json').read_text())
rollCenter=Vector((.005090100688232071,1.266652577303368,.2177549774225904))

def posed(names,roll,tilt=0):
    rt=Matrix.Rotation(math.radians(tilt),3,'Y')
    rr=Matrix.Rotation(math.radians(roll),3,'Z')
    posedFaces=[]
    for f in faces:
        if f['name'] not in names:continue
        points=[]
        for raw in f['v']:
            p=Vector(raw)
            if f['name'] in rotor:p=center+rt@(p-center)
            p=rollCenter+rr@(p-rollCenter)
            points.append(list(p))
        posedFaces.append({'name':f['name'],'v':points})
    return geometry(posedFaces,names)



for limit in [.107,.105,.103]:
 originalFaces=faces
 faces=[{'name':f['name'],'v':[[p[0],p[1],min(p[2],limit)] if f['name']=='Object_8' else p for p in f['v']]} for f in originalFaces]
 failed=[]
 for deg in range(0,91,3):
  bb,be=posed(fixed|rotor,deg)
  for name in outer:
   ob,oe=geometry(faces,{name});pairs=bb.overlap(ob)
   if pairs:failed.append([deg,name,len(pairs)])
 print('limit',limit,'conflicts',failed,flush=True)
 faces=originalFaces
