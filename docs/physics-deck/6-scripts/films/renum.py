# Rewrite the slide numbers on "Things that surprised us" from the current deck order.
import json,re
D='/home/user/deck/project'
o=json.load(open(D+'/deck.json'))['order']; n=lambda i:o.index(i)+1
REF=[['stream-run','stream-run-150','stream-lane-live'],['flight-time','flight-time-2'],['air-twist'],['atmo-humid'],['paint-size'],['arcs','arcs-live'],['stream-gap'],['fun-self'],['wind','wind-live']]
def lab(ids):
    ns=sorted(n(i) for i in ids if i in o)
    if len(ns)==1: return f'Slide {ns[0]}'
    if len(ns)==2: return f'Slides {ns[0]} and {ns[1]}'
    return f'Slides {ns[0]} to {ns[-1]}'
s=open(D+'/slides/discoveries.html').read()
refs=re.findall(r'Slides? \d+(?: (?:and|to) \d+)?(?=<)',s); assert len(refs)==len(REF),refs
it=iter(REF); s=re.sub(r'Slides? \d+(?: (?:and|to) \d+)?(?=<)',lambda m:lab(next(it)),s)
open(D+'/slides/discoveries.html','w').write(s); print(re.findall(r'Slides? \d+(?: (?:and|to) \d+)?(?=<)',s))
