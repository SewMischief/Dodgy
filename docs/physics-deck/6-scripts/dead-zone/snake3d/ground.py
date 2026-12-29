# deadF6 mask -> hole.png (where the hidden player can't be hit) and edge.png (the exact white line). x4, edge smoothed about 2 in.
import numpy as np; from PIL import Image; from scipy import ndimage
d=np.load('/tmp/dz/snk/deadF6_290.npy'); hm=np.load('/tmp/dz/snk/hm.npy')>.05
near=ndimage.binary_dilation(d,iterations=8)&hm  # run the hole a little under the bunkers, so no fog sliver shows at their feet
z=ndimage.gaussian_filter(ndimage.zoom((d|near).astype(float),4,order=1),7)
m=np.clip((z-.5)*12+.5,0,1); print('sq ft',round((z>.5).sum()/1600-near.sum()/100,1),'was',round(d.sum()/100,1))
g=np.hypot(ndimage.sobel(z,0),ndimage.sobel(z,1)); sd=ndimage.distance_transform_edt(z>.5)+ndimage.distance_transform_edt(z<=.5)
e=np.clip(2.6-sd/1.0+1,0,1)
def out(a,rgb,f): o=np.zeros(a.shape+(4,),np.uint8); o[...,:3]=rgb; o[...,3]=(a*255).astype(np.uint8); Image.fromarray(o).save('/tmp/oldw/public/'+f)
out(m,(255,255,255),'hole.png'); out(e,(255,255,255),'edge.png')
