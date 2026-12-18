import subprocess, numpy as np, sys, os, wave
exec(open('/tmp/aud/audition.py').read().split("CLS={")[0])
E2='/tmp/dl/snd/ex2/'; EX='/tmp/dl/snd/ex/'; C3=E2+'c150/03_explosions_destruction/'
def one(p,dur=5):
    x=load(p)[:int(SR*dur)].copy(); x/=np.abs(x).max(); f=int(len(x)*0.3); x[-f:]*=np.linspace(1,0,f)**2; return x
def crack(p): return shots(load(L+p),0.5)[0]
def mix(layers,pitch=1):
    n=int(SR*6.5); o=np.zeros(n,dtype=np.float32)
    for x,g,dl,pt in layers:
        x=rs(x,pt*pitch); a=int(dl*SR); m=min(len(x),n-a); o[a:a+m]+=x[:m]*g
    o=np.tanh(o*1.1); return o/np.abs(o).max()*0.92
def lp(x,k=24):  # crude low-pass
    return np.convolve(x,np.ones(k)/k,'same').astype(np.float32)
B={
 'A':('Crack and thump', lambda: [(crack('Mosin Nagant/M_21P.wav'),0.8,0,0.9),(one(E2+'cannon_hit_0.ogg'),1,0.005,1),(one(C3+'low_frequency_explosion_000_48kHz_16bit_2s_84586419_s04.wav'),0.8,0.01,1)]),
 'B':('Dynamite', lambda: [(crack('Tikka/W_29P.wav'),0.6,0,0.8),(one(E2+'Dynamite%20with%20sensor.wav'),1.1,0.005,1),(one(C3+'explosion_crunch_004_48kHz_16bit_1.98s_b6838d5c_s04.wav'),0.6,0.02,1)]),
 'C':('Deep roller', lambda: [(one(E2+'cannon_fire_1.ogg'),0.8,0,0.85),(one(C3+'Retro Explosion Long 02_s05.wav'),1,0.01,1),(lp(one(EX+'chunky.mp3')),0.45,0.06,0.9)]),
}
def seq(x,gaps):
    T=[0,3.2]; t=6.4
    for g in gaps: T.append(t); t+=g
    o=np.zeros(int((t+5)*SR),dtype=np.float32)
    for i,tt in enumerate(T):
        s=rs(x,[1,0.96,1.04,0.98,1.02,1][i%6]); a=int(tt*SR); m=min(len(s),len(o)-a); o[a:a+m]+=s[:m]
    return np.tanh(o*0.9)*0.9
F='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
out=sys.argv[1]
for key,nm,pitch,extra in [('explosion2','Grenade and rocket blast, round 2',1,False),('bigblast2','Orbital shell and heavy bomb, round 2',0.72,True)]:
    parts=[]
    for i,(k,(lab,fn)) in enumerate(B.items()):
        layers=fn()
        if extra: layers.append((lp(one(EX+'muffled.wav'),12),0.7,0.12,1.2))
        x=seq(mix(layers,pitch),[0.7,0.7,0.7]); wv=f'/tmp/aud/{key}-{i}.wav'; save(wv,x); os.makedirs('/tmp/aud/blast',exist_ok=True); save(f'/tmp/aud/blast/{key}-{k}.wav',mix(layers,pitch))
        mp=f'/tmp/aud/{key}-{i}.mp4'; d=len(x)/SR
        subprocess.run(['ffmpeg','-y','-v','error','-f','lavfi','-i',f'color=c=0x12161c:s=960x540:r=30:d={d}','-i',wv,'-vf',
          f"drawtext=fontfile={F}:text='{nm}':x=(w-tw)/2:y=120:fontsize=40:fontcolor=0xd0d4d8,drawtext=fontfile={F}:text='{k}':x=(w-tw)/2:y=200:fontsize=170:fontcolor=0xffb020,drawtext=fontfile={F}:text='{lab}':x=(w-tw)/2:y=400:fontsize=40:fontcolor=white",
          '-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest',mp],check=True)
        parts.append(mp)
    open('/tmp/aud/l.txt','w').write(''.join(f"file '{p}'\n" for p in parts))
    subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i','/tmp/aud/l.txt','-c','copy','-movflags','+faststart',f'{out}/sound-{key}-A-B-C.mp4'],check=True)
    print(key,'ok')
