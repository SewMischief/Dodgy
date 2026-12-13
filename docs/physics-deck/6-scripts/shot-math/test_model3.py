# Regression tests for model3 (run: python3 -m unittest test_model3 -v, from this folder).
import unittest, math
import model3 as m
class T(unittest.TestCase):
    def test_cd_fit_hits_chrono_exactly(self):
        # C37: Cd must reproduce the chrono test (290.52 -> 205.71 fps over exactly 50 ft, 3 g .683, 70F, 1,000 ft)
        k=m.kfrom(m.CD,3.0,0.683,m.rho(70,1000))
        self.assertAlmostEqual(m.fly(290.52,k,0.0,50.0,ground=False)['v'],205.71,places=4)
        self.assertAlmostEqual(m.CD,0.497503,places=5)
    def test_stall_guard(self):
        # C35: a near-vertical lob into a 10 mph headwind never reaches 150 ft; fly() must return, not loop
        r=m.fly(290,m.kball(3.0,0.685),89.0,150.0,wind=(-10*5280/3600,0.0),ground=False)
        self.assertLess(r['y'],-1e8)
    def test_standard_150(self):
        # matches the independent checker: 0.93415 s, 99.07159 fps
        k=m.kball(3.0,0.685); a=m.aim(290,k,150.0); f=m.fly(290,k,a,150.0,ground=False)
        self.assertAlmostEqual(f['t'],0.93415,places=4); self.assertAlmostEqual(f['v'],99.07159,delta=0.002)
if __name__=='__main__': unittest.main()
