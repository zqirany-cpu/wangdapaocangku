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

direction=Vector((.849,.371,.457)).normalized()
def soup(faces,name,angle=0):
    matrix=Matrix.Rotation(math.radians(angle),3,'Y')
    vs=[];ps=[]
    for f in faces:
        if f['name'] != name:continue
        i=len(vs);vs.extend(center+matrix@(Vector(v)-center) for v in f['v']);ps.append((i,i+1,i+2))
    return vs,ps
def inside(point,bvh):
    position=point.copy();count=0
    for _ in range(64):
        hit,_,_,distance=bvh.ray_cast(position,direction,2)
        if hit is None:return count%2==1
        if distance>1e-7:count+=1
        position=hit+direction*1e-6
    raise RuntimeError('Unexpected >64 ray intersections')
rows=[]
for use_candidate in [False,True]:
    faces,_=candidate(.1004) if use_candidate else (original,None)
    for angle in [-30,-20,0,20,30]:
        vs,ps=soup(faces,'Object_37')
        moving,polys=soup(faces,'Object_11',angle)
        fixedb=BVHTree.FromPolygons(vs,ps,all_triangles=True)
        movingb=BVHTree.FromPolygons(moving,polys,all_triangles=True)
        pairs=[]
        for name,points,other in [('11-inside-37',moving,fixedb),('37-inside-11',vs,movingb)]:
            tested={tuple(round(v,7) for v in p):p for p in points}
            depths=[]
            for p in tested.values():
                closest,_,_,distance=other.find_nearest(p)
                if distance is not None and distance < .005 and distance>1e-6 and inside(p,other):depths.append({'point':list(p),'nearestDistance':distance})
            pairs.append({'pair':name,'count':len(depths),'maxDepth':max((d['nearestDistance'] for d in depths),default=0),'deepest':sorted(depths,key=lambda d:-d['nearestDistance'])[:3]})
        rows.append({'candidate':use_candidate,'angle':angle,'pairs':pairs})
(out/'clearance-depth.json').write_text(json.dumps(rows,indent=2))
print(json.dumps(rows),flush=True)


