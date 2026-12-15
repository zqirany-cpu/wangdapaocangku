import bpy,json,math
from pathlib import Path
from mathutils import Matrix,Vector
root=Path('G:/112211/Gemini/网站/miyoshi-redesign');d=json.loads((root/'.local/tilt-audit-20261210/render-poses.json').read_text());out=root/'docs/pocket3-poses'
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
s=bpy.context.scene;s.render.engine='BLENDER_WORKBENCH';s.display.shading.light='STUDIO';s.display.shading.color_type='MATERIAL';s.display.shading.show_shadows=True;s.display.shading.show_cavity=True;s.display.shading.background_type='WORLD';s.render.resolution_percentage=100;s.world.color=(.22,.22,.22);s.render.image_settings.file_format='PNG';s.render.film_transparent=False
objects=[]
for g in d['geometry']:
 me=bpy.data.meshes.new(g['name']);v=g['vertices'];ix=g['indices'];me.from_pydata([v[i:i+3] for i in range(0,len(v),3)],[],[ix[i:i+3] for i in range(0,len(ix),3)]);me.update();ob=bpy.data.objects.new(g['name'],me);s.collection.objects.link(ob);objects.append(ob)
 mat=bpy.data.materials.new(g['name']);mat.diffuse_color=(.06,.065,.075,1);mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.055,.06,.07,1);bs.inputs['Metallic'].default_value=.3;bs.inputs['Roughness'].default_value=.4
 if g['name'] in ['Object_17','Object_33']:bs.inputs['Base Color'].default_value=(.015,.12,.16,1);bs.inputs['Metallic'].default_value=.7
 ob.data.materials.append(mat)
 for p in me.polygons:p.use_smooth=True
camdata=bpy.data.cameras.new('AcceptanceCamera');cam=bpy.data.objects.new('AcceptanceCamera',camdata);s.collection.objects.link(cam);s.camera=cam
cam.location=(.85,.95,3.2);target=Vector((0,.74,0));f=(target-cam.location).normalized();r=f.cross(Vector((0,1,0))).normalized();u=r.cross(f).normalized();m=Matrix((r,u,-f)).transposed().to_4x4();m.translation=cam.location;cam.matrix_world=m;camdata.type='ORTHO';camdata.ortho_scale=1.75
for pos,power,size in [((-2,3,4),200,3),((2,2,-2),150,2),((0,4,1),100,2)]:
 ld=bpy.data.lights.new('Softbox','AREA');ld.energy=power;ld.shape='DISK';ld.size=size;lo=bpy.data.objects.new('Softbox',ld);s.collection.objects.link(lo);lo.location=pos;lo.rotation_euler=(Vector((0,.8,0))-lo.location).to_track_quat('-Z','Y').to_euler()
def apply(frame):
 for ob,values in zip(objects,frame['matrices']):ob.matrix_world=Matrix([values[i:i+4] for i in range(0,16,4)]).transposed()
 display=next(o for o in objects if o.name=='Object_225').data.materials[0].node_tree.nodes.get('Principled BSDF');display.inputs['Emission Color'].default_value=(.08,.15,.2,1);display.inputs['Emission Strength'].default_value=.65 if frame['light'] else 0
 next(o for o in objects if o.name=='Object_225').data.materials[0].diffuse_color=(.18,.35,.45,1) if frame['light'] else (.005,.005,.005,1)
for name,frame in []:
 apply(frame);s.render.resolution_x=1000;s.render.resolution_y=1000;s.render.filepath=str(out/(name+'.png'));bpy.ops.render.render(write_still=True)
for name,frames in d['sequences'].items():
 folder=out/(name+'-frames');folder.mkdir(exist_ok=True);s.render.resolution_x=720;s.render.resolution_y=720
 for i,frame in enumerate(frames):
  apply(frame);s.render.filepath=str(folder/f'{i:04}.png');bpy.ops.render.render(write_still=True)
