import json,math
from pathlib import Path
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
root=Path('G:/112211/Gemini/网站/miyoshi-redesign/.local/tilt-audit-20261210');fs=json.loads((root/'calibrated-head-faces.json').read_text());rotor={'Object_11','Object_13','Object_15','Object_17','Object_19','Object_21','Object_23','Object_25','Object_27','Object_29','Object_31','Object_33'};fixed={'Object_8','Object_35','Object_37','Object_39','Object_41'};outer={'Object_5','Object_43','Object_45'};c=Vector((-.002890539444,1.26702398647,-.119452475031));rc=Vector((.005090100688,1.2666525773,.2177549774))
def tree(names,roll=0,tilt=0):
 vs=[];ps=[];rt=Matrix.Rotation(math.radians(tilt),3,'Y');rr=Matrix.Rotation(math.radians(roll),3,'Z')
 for f in fs:
  if f['name'] not in names:continue
  base=len(vs)
  for v in f['v']:
   p=Vector(v)
   if f['name'] in rotor:p=c+rt@(p-c)
   if f['name'] not in outer:p=rc+rr@(p-rc)
   vs.append(p)
  ps.append((base,base+1,base+2))
 return BVHTree.FromPolygons(vs,ps,all_triangles=True)

for tilt in [-66,-120,-168,-190]:
 for rn in rotor:
  r=tree({rn},90,tilt)
  for fn in fixed:
   count=len(r.overlap(tree({fn},90)))
   if count:print(tilt,rn,fn,count,flush=True)
