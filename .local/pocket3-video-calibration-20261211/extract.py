import cv2, json, math
from pathlib import Path
src = r'E:\xwechat_files\wxid_2rj39zuma76j21_fdae\msg\video\2026-12\de3508ee8aa62c637d48ad53ca6f9ef1.mp4'
out = Path('.local/pocket3-video-calibration-20261211')
cap=cv2.VideoCapture(src)
if not cap.isOpened(): raise RuntimeError('Cannot read provided MP4')
fps=cap.get(cv2.CAP_PROP_FPS); n=int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
meta={'fps':fps,'count':n,'width':int(cap.get(3)),'height':int(cap.get(4)),'duration':n/fps,'frames':[]}
frames=[]
for idx in range(n):
    ok,img=cap.read()
    if not ok: break
    t=idx/fps
    if 1.35<=t<=2.10 or idx in [round(s*fps) for s in [0,.3,.5,1,1.2,2.3,2.6,3,3.5,4]]:
        name=f'frame-{idx:04d}-{t:0.3f}s.jpg'
        cv2.imwrite(str(out/name),img,[cv2.IMWRITE_JPEG_QUALITY,97])
        meta['frames'].append({'index':idx,'time':t,'name':name})
        frames.append((t,img))
cap.release()
(out/'frames.json').write_text(json.dumps(meta,indent=2))
# Readable full frames and close crops at the source's native aspect ratio.
for batch in range(math.ceil(len(frames)/12)):
    subset=frames[batch*12:(batch+1)*12]; tiles=[]
    for t,img in subset:
        w=300; h=round(img.shape[0]*w/img.shape[1]); tile=cv2.resize(img,(w,h))
        cv2.rectangle(tile,(0,0),(w,29),(20,20,20),-1)
        cv2.putText(tile,f'{t:.3f} s',(12,22),cv2.FONT_HERSHEY_SIMPLEX,.65,(255,255,255),1,cv2.LINE_AA)
        tiles.append(tile)
    blank=tiles[0]*0
    while len(tiles)%4: tiles.append(blank)
    sheet=cv2.vconcat([cv2.hconcat(tiles[i:i+4]) for i in range(0,len(tiles),4)])
    cv2.imwrite(str(out/f'contact-{batch+1}.jpg'),sheet,[cv2.IMWRITE_JPEG_QUALITY,95])
print(json.dumps({k:v for k,v in meta.items() if k!='frames'}));print(f'extracted {len(frames)} frames')
