# Dead volume behind the beams and the cake, from the ground up to the lowest ball path, within 4 ft of cover: 235 cu ft (slide 32).
import sys,numpy as np; sys.argv=['x','290']
import dz290 as Z
from scipy import ndimage
H=Z.heightmap(Z.L['items']); near=ndimage.distance_transform_edt(~(H>0.05))*Z.RES<=4.0
hs=[0.05,0.125,0.25,0.5,0.75,1.0,1.25,1.5,1.75,2.0,2.25,2.5,2.75,3.0,3.25,3.5,3.75]; a=Z.RES**2
A=[(Z.dead(H,h)&near).sum()*a for h in hs]; print([round(x) for x in A])
print('cu ft',round(np.trapezoid([A[0]]+A,[0]+hs)))
