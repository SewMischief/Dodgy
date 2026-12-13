import sys,numpy as np; sys.argv=['x','290']
import dz290 as Z
from scipy import ndimage
beams=[it for it in Z.L['items'] if 'snake' in it['m']]; HB=Z.heightmap(beams)
hs=[0.05,0.125,0.25,0.5,0.75,1.0,1.25,1.5,1.75,2.0,2.25,2.5,2.75,3.0,3.25,3.5]; a=Z.RES**2
A=[Z.dead(HB,h).sum()*a for h in hs]; print([round(x) for x in A])
hh=[0]+hs; AA=[A[0]]+A; print('trapz cu ft',round(np.trapezoid(AA,hh)))
