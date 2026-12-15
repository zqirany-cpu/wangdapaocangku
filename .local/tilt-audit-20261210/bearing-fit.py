import json,math,random
from pathlib import Path
p=json.load(open('.local/tilt-audit-20261210/head-positions.json'))
def circle(a,b,c):
 ax,ay=a;bx,by=b;cx,cy=c;d=2*(ax*(by-cy)+bx*(cy-ay)+cx*(ay-by))
 if abs(d)<1e-10:return
 ux=((ax*ax+ay*ay)*(by-cy)+(bx*bx+by*by)*(cy-ay)+(cx*cx+cy*cy)*(ay-by))/d
 uy=((ax*ax+ay*ay)*(cx-bx)+(bx*bx+by*by)*(ax-cx)+(cx*cx+cy*cy)*(bx-ax))/d
 return ux,uy,math.hypot(ax-ux,ay-uy)
def fit(name,y):
 pts=list(set((round(v[0],8),round(v[2],8)) for v in p[name] if abs(v[1]-y)<1e-6));best=[];result=None;random.seed(2)
 for _ in range(5000):
  c=circle(*random.sample(pts,3))
  if c is None or not .005<c[2]<.3:continue
  x,z,r=c;inside=[pt for pt in pts if abs(math.hypot(pt[0]-x,pt[1]-z)-r)<2e-5]
  if len(inside)>len(best):best=inside;result=c
 residual=[abs(math.hypot(pt[0]-result[0],pt[1]-result[1])-result[2]) for pt in best]
 return dict(mesh=name,planeY=y,pointCount=len(pts),inliers=len(best),centerXZ=result[:2],radius=result[2],maxResidual=max(residual),rmsResidual=math.sqrt(sum(x*x for x in residual)/len(residual)))
f=[fit('Object_11',1.131166),fit('Object_11',1.402882),fit('Object_8',1.135161),fit('Object_8',1.398576)]
axis=[sum(x['centerXZ'][0] for x in f[:2])/2,1.26702398647,sum(x['centerXZ'][1] for x in f[:2])/2]
old=[.07194287806949363,1.2624908233073537,-.12049661579246193]
measure=[]
for deg in [-30,-20,0,20,30]:
 a=math.radians(deg); cs,sn=math.cos(a),math.sin(a); moved=[]
 for sample in f[:2]:
  point=[sample['centerXZ'][0],sample['planeY'],sample['centerXZ'][1]]
  dy,dz=point[1]-old[1],point[2]-old[2]
  oldPoint=[point[0],old[1]+cs*dy-sn*dz,old[2]+sn*dy+cs*dz]
  dx,dz=point[0]-axis[0],point[2]-axis[2]
  newPoint=[axis[0]+cs*dx+sn*dz,point[1],axis[2]-sn*dx+cs*dz]
  moved.append(dict(oldAxisDisplacement=math.dist(oldPoint,point),newAxisDisplacement=math.dist(newPoint,point)))
 measure.append(dict(tilt=deg,lower=moved[0],upper=moved[1],upperAxialSeam=1.403150-f[1]['planeY'],lowerAxialSeam=f[0]['planeY']-1.130587))
report=dict(fits=f,rotorAxisWorld=axis,direction=[0,1,0],oldAxisWorld=old,measurements=measure)
Path('.local/tilt-audit-20261210/bearing-fit.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
