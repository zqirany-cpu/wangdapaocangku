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

originalFs=fs
results=[]
for radius in [.101,.103,.105,.107,.109,.112]:
 fs=[];changed={};maxMove=0
 for f in originalFs:
  vs=[]
  for raw in f['v']:
   v=Vector(raw)
   if f['name']=='Object_37' and (v.y<1.14 or v.y>1.395):
    dx,dz=v.x-center.x,v.z-center.z;r=math.hypot(dx,dz)
    if r<.110 and r<radius:
     before=v.copy();v.x=center.x+dx*radius/r;v.z=center.z+dz*radius/r
     delta=(v-before).length;maxMove=max(maxMove,delta);changed[tuple(raw)]=list(v)
   vs.append(list(v))
  fs.append({'name':f['name'],'v':vs})
 fv,fp=gather(fixed);fb=BVHTree.FromPolygons(fv,fp,all_triangles=True,epsilon=0);fe=edges(fv,fp)
 row={'radius':radius,'changedWeldedVertices':len(changed),'maxWorldDisplacement':maxMove,'angles':[]}
 for deg in [-30,-20,0,20,30]:
  mv,mp=gather(rotor,Matrix.Rotation(math.radians(deg),3,'Y'));mb=BVHTree.FromPolygons(mv,mp,all_triangles=True,epsilon=0)
  a,_=cross(edges(mv,mp),fb);b,_=cross(fe,mb);row['angles'].append({'tilt':deg,'cross':[a,b]})
 results.append(row)
 if all(a['cross']==[0,0] for a in row['angles']):
  Path('G:/112211/Gemini/网站/miyoshi-redesign/.local/tilt-audit-20261210/clearance-candidate-faces.json').write_text(json.dumps(fs))
  Path('G:/112211/Gemini/网站/miyoshi-redesign/.local/tilt-audit-20261210/clearance-candidate-vertices.json').write_text(json.dumps([{'original':list(k),'revised':v} for k,v in changed.items()],indent=2))
  break
Path('G:/112211/Gemini/网站/miyoshi-redesign/.local/tilt-audit-20261210/clearance-trials.json').write_text(json.dumps(results,indent=2))
print(json.dumps(results))
