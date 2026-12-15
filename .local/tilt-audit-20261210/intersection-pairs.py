import json,math
from pathlib import Path
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
fs=json.load(open('G:/112211/Gemini/网站/miyoshi-redesign/.local/tilt-audit-20261210/head-faces.json'))
fixed={'Object_8','Object_37','Object_39','Object_41','Object_35'}
rotor={'Object_11','Object_13','Object_15','Object_17','Object_19','Object_21','Object_23','Object_25','Object_27','Object_29','Object_31','Object_33'}
center=Vector((-.0028905394443248912,1.26702398647,-.1194524750306214))
def gather(names,mat=None):
 vs=[];polys=[]
 for f in fs:
  if f['name'] not in names:continue
  base=len(vs)
  for v in f['v']:
   p=Vector(v)
   if mat is not None:p=center+mat@(p-center)
   vs.append(p)
  polys.append((base,base+1,base+2))
 return vs,polys
def edges(vs,polys):
 result={}
 for poly in polys:
  for a,b in [(0,1),(1,2),(2,0)]:
   v,w=vs[poly[a]],vs[poly[b]]
   key=tuple(sorted((tuple(round(t,7) for t in v),tuple(round(t,7) for t in w))))
   result[key]=(v,w)
 return list(result.values())
def cross(es,bvh):
 count=0;points=[]
 for v,w in es:
  delta=w-v;length=delta.length
  if length<1e-7:continue
  hit,n,i,d=bvh.ray_cast(v,delta.normalized(),length)
  if hit is not None and d>1e-6 and d<length-1e-6:
   count+=1
   if len(points)<15:points.append(list(hit))
 return count,points

result=[]
for deg in [-30,-20,0,20,30]:
 rows=[]
 for rn in sorted(rotor):
  rv,rp=gather({rn},Matrix.Rotation(math.radians(deg),3,'Y'));re=edges(rv,rp)
  rb=BVHTree.FromPolygons(rv,rp,all_triangles=True,epsilon=0)
  for fn in sorted(fixed):
   fv,fp=gather({fn});fb=BVHTree.FromPolygons(fv,fp,all_triangles=True,epsilon=0)
   forward,pts=cross(re,fb);reverse,pts2=cross(edges(fv,fp),rb)
   if forward or reverse:rows.append(dict(rotor=rn,fixed=fn,forward=forward,reverse=reverse,examples=pts+pts2))
 result.append(dict(angle=deg,pairs=rows))
Path('G:/112211/Gemini/网站/miyoshi-redesign/.local/tilt-audit-20261210/intersection-pairs.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result))
