# dead.npy -> dead.png texture for entry.ts (x4, soft edge, dark gray fill, dark outline)
import sys,numpy as np
from PIL import Image
from scipy import ndimage
d=np.load(sys.argv[1]).astype(float); z=ndimage.zoom(d,4,order=1); z=ndimage.gaussian_filter(z,3)
m=z>0.5; edge=m&~ndimage.binary_erosion(m,iterations=5)
a=np.zeros(z.shape+(4,),np.uint8); a[m]=(64,70,74,int(0.62*255)); a[edge]=(20,24,26,230)
Image.fromarray(a,'RGBA').save(sys.argv[2] if len(sys.argv)>2 else 'dead.png')
