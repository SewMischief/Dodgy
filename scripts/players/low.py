"""Fewer triangles for the game, and the shade in the creases."""
import bpy,numpy as np;from gear import PARTS,WORK
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene
TRI=dict(jersey=2700,pants=2000,head=330,mask=1700,hat0=800,hat1=600,hat2=800,hat3=600,handR=850,handL=850,shoeR=380,shoeL=380,pack=1250,marker=2300)
DEN=dict(mask=1.7,hat0=1.15,hat1=1.15,hat2=1.15,hat3=1.15,marker=1.45,handR=1.35,handL=1.35,jersey=1.05,pants=.85,pack=.8,shoeR=.75,shoeL=.75,head=.6)
def act(o):
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
def arr(m):
    n=len(m.vertices);v=np.empty(n*3,np.float32);m.vertices.foreach_get('co',v);N=np.empty(n*3,np.float32);m.vertices.foreach_get('normal',N);return v.reshape(-1,3),N.reshape(-1,3)
hi={}
for k in TRI:
    if k in('jersey','pants'):
        with bpy.data.libraries.load(f'{WORK}{k}.blend') as(a,b):b.objects=['out']
        o=b.objects[0];o.name=k;sc.collection.objects.link(o);act(o);m=o.modifiers.new('t','TRIANGULATE');bpy.ops.object.modifier_apply(modifier='t')
    else:
        z=np.load(f'{WORK}p_{k}.npz');m=bpy.data.meshes.new(k);m.from_pydata(z['v'].tolist(),[],z['t'].tolist());o=bpy.data.objects.new(k,m);sc.collection.objects.link(o)
    if k=='marker':o.location=(50,0,0)
    if k in('handR','handL'):pass
    hi[k]=o
# shade in the creases: each corner of the detailed shapes asks how much sky it sees
sc.render.engine='CYCLES';sc.cycles.samples=24;w=bpy.data.worlds.new('w');sc.world=w;w.light_settings.distance=.7
bpy.ops.mesh.primitive_plane_add(size=1);
for k,o in hi.items():
    a=o.data.color_attributes.new('ao','FLOAT_COLOR','POINT');o.data.color_attributes.active_color=a
sc.render.bake.target='VERTEX_COLORS'
out={}
for k,o in hi.items():
    for q in hi:hi[q].hide_render=q.startswith('hat') and q!=(k if k.startswith('hat') else 'hat0')
    act(o);bpy.ops.object.bake(type='AO');c=np.empty(len(o.data.vertices)*4,np.float32);o.data.attributes['ao'].data.foreach_get('color',c);v,n=arr(o.data);out[k]=(v,n,c.reshape(-1,4)[:,0])
lo=[]
for i,(k,o) in enumerate(hi.items()):
    act(o);o.data.color_attributes.remove(o.data.color_attributes['ao']);m=o.modifiers.new('d','DECIMATE');m.ratio=TRI[k]/len(o.data.polygons);bpy.ops.object.modifier_apply(modifier='d')
    o.location=(0,0,0)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.25,island_margin=0,area_weight=.6);bpy.ops.object.mode_set(mode='OBJECT')
    # the same scale everywhere, then more for what's seen up close
    me=o.data;L=len(me.loops);uv=np.empty(L*2,np.float32);me.uv_layers[0].data.foreach_get('uv',uv);uv=uv.reshape(-1,3,2);vi=np.empty(L,np.int32);me.loops.foreach_get('vertex_index',vi);v,_=arr(me);T=v[vi.reshape(-1,3)]
    A3=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1).sum();d1=uv[:,1]-uv[:,0];d2=uv[:,2]-uv[:,0];A2=np.abs(d1[:,0]*d2[:,1]-d1[:,1]*d2[:,0]).sum()
    uv=uv*np.sqrt(A3/A2)*DEN[k]*.05;me.uv_layers[0].data.foreach_set('uv',uv.astype(np.float32).ravel())
    a=me.attributes.new('part','INT','FACE');a.data.foreach_set('value',np.full(len(me.polygons),i,np.int32));lo.append(o)
bpy.ops.object.select_all(action='DESELECT')
for o in lo:o.select_set(True)
bpy.context.view_layer.objects.active=lo[0];bpy.ops.object.join();o=lo[0]
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=.0022,shape_method='CONCAVE');bpy.ops.object.mode_set(mode='OBJECT')
me=o.data;L=len(me.loops);uv=np.empty(L*2,np.float32);me.uv_layers[0].data.foreach_get('uv',uv);vi=np.empty(L,np.int32);me.loops.foreach_get('vertex_index',vi);pt=np.empty(len(me.polygons),np.int32);me.attributes['part'].data.foreach_get('value',pt);v,n=arr(me)
np.savez(WORK+'low.npz',v=v,n=n,t=vi.reshape(-1,3),uv=uv.reshape(-1,3,2),part=pt,names=list(hi))
np.savez(WORK+'hi.npz',**{f'{k}_{j}':x for k,q in out.items() for j,x in zip('vna',q)})
d=uv.reshape(-1,3,2);a=d[:,1]-d[:,0];b=d[:,2]-d[:,0];print('tris',len(pt),'verts',len(v),'uv used',np.abs(a[:,0]*b[:,1]-a[:,1]*b[:,0]).sum()/2,uv.min(),uv.max())
