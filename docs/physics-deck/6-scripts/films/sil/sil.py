# Side-view shooter silhouette (5'10", marker held at a 5 ft shooting height), in feet relative to the body centre, y up.
# Drawn at the chart's HEIGHT scale in both directions (a person can't be squeezed like the distance axis).
SHAPES=[
 ('circle',(0.18,5.47,0.37)),                                   # head + mask
 ('poly',[(-0.36,5.0),(0.36,5.0),(0.32,3.0),(-0.32,3.0)]),      # torso
 ('poly',[(0.02,3.1),(0.34,3.0),(0.78,0.12),(0.48,0.08)]),      # front leg
 ('poly',[(-0.32,3.0),(0.0,3.05),(-0.52,0.12),(-0.84,0.12)]),   # back leg
 ('poly',[(0.42,0.0),(1.05,0.0),(1.0,0.16),(0.46,0.18)]),        # front foot
 ('poly',[(-0.9,0.0),(-0.3,0.0),(-0.34,0.17),(-0.86,0.18)]),    # back foot
 ('poly',[(0.1,4.85),(0.3,4.95),(1.45,5.1),(1.4,4.9)]),          # front arm to foregrip
 ('poly',[(-0.1,4.75),(0.1,4.9),(0.78,4.98),(0.74,4.78)]),       # back arm to trigger
 ('poly',[(0.35,4.9),(1.55,4.9),(1.55,5.12),(0.35,5.12)]),       # marker body
 ('poly',[(1.55,4.96),(2.72,4.96),(2.72,5.04),(1.55,5.04)]),     # 14 in barrel (tip at +2.72 ft)
 ('ellipse',(0.85,5.42,0.4,0.27)),                               # loader
 ('poly',[(0.5,4.72),(0.7,4.72),(0.62,4.9),(0.45,4.9)]),         # grip
]
TIP=2.72
def svg(tipx,Y,s,fill='#14231B',op=0.85):
    xc=tipx-TIP*s; X=lambda x:xc+x*s; o=[]
    for k,a in SHAPES:
        if k=='circle': o.append(f'<circle cx="{X(a[0]):.1f}" cy="{Y(a[1]):.1f}" r="{a[2]*s:.1f}"/>')
        elif k=='ellipse': o.append(f'<ellipse cx="{X(a[0]):.1f}" cy="{Y(a[1]):.1f}" rx="{a[2]*s:.1f}" ry="{a[3]*s:.1f}"/>')
        else: o.append('<polygon points="'+' '.join(f'{X(x):.1f},{Y(y):.1f}' for x,y in a)+'"/>')
    return f'<g fill="{fill}" fill-opacity="{op}">'+''.join(o)+'</g>'
if __name__=='__main__':
    import json; print(json.dumps(dict(TIP=TIP,SHAPES=SHAPES)))

SHAPES=[x for x in SHAPES if x[0]!='ellipse']  # no loader: it read as a second head
