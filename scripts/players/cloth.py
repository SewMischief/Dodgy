"""Drapes the jersey or the pants over the body in Blender, so the folds are real."""
import sys,bpy,numpy as np;from body import *
which=sys.argv[-1];VS=.03
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.gravity=(0,-9.8,0)
def obj(n,v,t):
    m=bpy.data.meshes.new(n);m.from_pydata(v.tolist(),[],t.tolist());m.update();o=bpy.data.objects.new(n,m);sc.collection.objects.link(o);return o
def act(o):
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
def ends(P):
    """how far past the hem, cuffs, and collar (positive is cut off)"""
    if which=='jersey':
        d=np.maximum(3.17-P[:,1],np.where(np.hypot(P[:,0],P[:,2])<.36,P[:,1]-(5.09-.22*P[:,0]),-9))
        for s in(1,-1):
            j=JJ[s];u=un(j['W']-j['E']);t=(P-j['W'])@u;n=(P[:,2]*s>.2)&(ln(P-j['W'])<.5);d=np.where(n,np.maximum(d,t+.02),d)
        return d
    d=P[:,1]-3.21
    for s in(1,-1):
        j=JJ[s];d=np.maximum(d,np.where(P[:,2]*s>0,.27-P[:,1],-9))
    return d
if which=='jersey':
    def g(P):
        d=su(torso(P)-.055,cap(P,(-.03,4.75,0),(.05,5.3,0),.32,.225),.12) if which=='jersey' else 0
        for s in(1,-1):
            j=JJ[s];d=su(d,su(capn(P,j['S'],j['E'],[.25,.3,.31,.3,.28]),capn(P,j['E'],j['W'],[.27,.27,.24,.2,.15]),.1),.2)
        return d
else:
    def g(P):
        d=np.maximum(torso(P)-.05,P[:,1]-3.7)
        for s in(1,-1):
            j=JJ[s];d=su(d,su(capn(P,j['T'],j['K'],[.36,.36,.345,.325,.3]),capn(P,j['K'],j['F'],[.3,.3,.285,.25,.205,.165]),.1),.1)
        return d
v,t=mesh(lambda P:np.maximum(g(P),ends(P)-.06),(-1.3,-.1,-1.6),(1.6,5.3,1.6),.04)
o=obj('c',v,t);act(o);m=o.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=VS;m.use_smooth_shade=True;bpy.ops.object.modifier_apply(modifier='r')
n=len(o.data.vertices);P=np.empty(n*3,np.float32);o.data.vertices.foreach_get('co',P);P=P.reshape(-1,3).astype(float);e=ends(P)
import bmesh
bm=bmesh.new();bm.from_mesh(o.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i] for i in np.where(e>0)[0]],context='VERTS')
bmesh.ops.smooth_vert(bm,verts=bm.verts,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
for _ in range(4):
    bv=[x for x in bm.verts if x.is_boundary]
    Q=np.array([x.co for x in bv]);e0=ends(Q);h=1e-3;G=np.stack([(ends(Q+h*np.eye(3)[i])-ends(Q-h*np.eye(3)[i]))/(2*h) for i in range(3)],-1);G=np.where(np.abs(G)>3,0,G);st=np.clip(-e0/np.maximum((G*G).sum(-1),.3),-.03,.03)
    Q=Q+G*st[:,None]
    for x,q in zip(bv,Q):x.co=q
    A2=[sum((e.other_vert(x).co for e in x.link_edges if e.is_boundary),x.co*0)/max(1,sum(e.is_boundary for e in x.link_edges)) for x in bv]
    for x,q in zip(bv,A2):x.co=x.co*.5+q*.5
bm.to_mesh(o.data);bm.free()
n=len(o.data.vertices);P=np.empty(n*3,np.float32);o.data.vertices.foreach_get('co',P);P=P.reshape(-1,3).astype(float);e=-ends(P)
w=np.clip(1-e/.09,0,1)
if which=='jersey':
    w=np.maximum(w,.9*np.clip(1-np.abs(P[:,1]-3.27)/.1,0,1)*(np.abs(P[:,2])<.72)) # the pack's belt holds it in
    # belt pulls it tight
    k=np.clip(1-np.abs(P[:,1]-3.27)/.2,0,1)*(np.abs(P[:,2])<.75);f=1-.07*k;P[:,0]*=f;P[:,2]*=f;o.data.vertices.foreach_set('co',P.astype(np.float32).ravel())
vg=o.vertex_groups.new(name='pin')
for i in np.where(w>.01)[0]:vg.add([int(i)],float(w[i]),'REPLACE')
bv,bt=mesh(man,(-1.3,-.1,-1.6),(1.6,5.5,1.6),.045);b=obj('b',bv,bt);act(b);b.modifiers.new('k','COLLISION');b.collision.thickness_outer=.015;b.collision.cloth_friction=8
act(o);c=o.modifiers.new('cl','CLOTH');s=c.settings;s.quality=5;s.mass=.25;s.vertex_group_mass='pin';s.pin_stiffness=1
s.tension_stiffness=s.compression_stiffness=18;s.shear_stiffness=8;s.bending_stiffness=.08 if which=='jersey' else .2;s.tension_damping=s.compression_damping=5;s.shear_damping=5;s.air_damping=1.5
s.shrink_min=-.17 if which=='jersey' else -.17
cs=c.collision_settings;cs.collision_quality=2;cs.distance_min=.015;cs.use_self_collision=False;cs.self_distance_min=.012
F=40;c.point_cache.frame_end=F;sc.frame_end=F
import time;T=time.time()
for f in range(1,F+1):sc.frame_set(f)
print('sim',n,time.time()-T)
dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));q=bpy.data.objects.new('out',me);sc.collection.objects.link(q)
for x in(o,b):bpy.data.objects.remove(x)
act(q);m=q.modifiers.new('s','SMOOTH');m.factor=.4;m.iterations=1;bpy.ops.object.modifier_apply(modifier='s');m=q.modifiers.new('u','SUBSURF');m.levels=1;bpy.ops.object.modifier_apply(modifier='u')
bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}{which}.blend')
