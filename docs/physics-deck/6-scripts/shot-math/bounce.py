# Arrival speed of an aimed shot at 50-250 ft (low arc aimed at a 3.5 ft target at that distance).
# Prints csv: target_ft,ball_g,muzzle_fps,aim_deg,arrives_fps,energy_ftlb
import sys
from precise import solve,k,S,en
print('target_ft,ball_g,muzzle_fps,aim_up_deg,arrives_fps,energy_ftlb')
for d in range(50,251,25):
    for m in (2.5,3.0,3.5):
        for v in (280,290,300):
            a,t,vi=solve(v,k(m)*S,3.5,float(d)); print(f'{d},{m},{v},{a:.3f},{vi:.2f},{en(m,vi)[0]:.4f}',flush=True)
