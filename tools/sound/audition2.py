import subprocess, numpy as np, sys, os, random, wave
SR=48000; L='/tmp/dl/snd/ffsl/Prepared SFX Library/'
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(raw,dtype=np.float32).copy()
def shots(x,tail=1.1):
    env=np.abs(x); k=int(SR*0.002); env=np.convolve(env,np.ones(k)/k,'same'); th=env.max()*0.3
    on=[]; i=0; gap=int(SR*0.25)
    while i<len(env):
        if env[i]>th:
            on.append(i); i+=gap
        else: i+=1
    out=[]
    for j,o in enumerate(on):
        a=max(0,o-int(SR*0.004)); b=min(len(x),a+int(SR*tail))
        if j+1<len(on): b=min(b,on[j+1]-int(SR*0.01))
        s=x[a:b].copy()
        if len(s)<SR*0.2: continue
        f=int(min(len(s)*0.4,SR*0.25)); s[-f:]*=np.linspace(1,0,f)**2; s[:48]*=np.linspace(0,1,48)
        out.append(s/np.abs(s).max())
    return out
def whole(x):
    x=x[:int(SR*4.5)].copy(); f=int(len(x)*0.3); x[-f:]*=np.linspace(1,0,f)**2; return [x/np.abs(x).max()]
def rs(s,r):
    n=int(len(s)/r); return np.interp(np.linspace(0,len(s)-1,n),np.arange(len(s)),s).astype(np.float32)
def pattern(sh,rate,pitch=1,burst=8):
    random.seed(7); T=[0,0.75,1.5]; t=2.4
    for i in range(burst): T.append(t); t+=rate
    if rate<0.2:
        t+=0.5
        for i in range(burst*2): T.append(t); t+=rate
    out=np.zeros(int((t+1.3)*SR),dtype=np.float32)
    for i,tt in enumerate(T):
        s=rs(sh[i%len(sh)] if i<3 else random.choice(sh),pitch*random.uniform(0.97,1.03))*random.uniform(0.85,1)
        a=int(tt*SR); out[a:a+len(s)]+=s[:len(out)-a]
    out=np.tanh(out*0.9)*0.9
    return out
def save(p,x):
    w=wave.open(p,'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x,-1,1)*32767).astype(np.int16).tobytes()); w.close()
X='/tmp/dl/snd/ex/'
CLS={
 'pistol':('PS-4 Steward pistol',0.16,[('1911 .45','1911/A_42P.wav',1),('Walther 9mm','Walther PPQ/X_39P.wav',1),('Bersa .380','Bersa/F_47P.wav',1)]),
 'revolver':('HR-6 Magistrate revolver',0.42,[('S&W .38 Special','Smith & Wesson 642/V_27P.wav',1),('1911 .45, pitched down','1911/A_42P.wav',0.85),('Marlin .30-30 carbine','Marlin 336/I_22P.wav',1.05)]),
 'mpistol':('MP-3 Hornet machine pistol',0.045,[('Walther 9mm','Walther PPQ/X_39P.wav',1.08),('Bersa .380','Bersa/F_47P.wav',1.05),('Ruger .22','Ruger Mark III/R_35P.wav',1)]),
 'explosion':('Grenade and rocket blast',0.9,[('Chunky explosion',X+'chunky.mp3',1),('Cannon shot',X+'bangs/cannon_02.ogg',0.8),('Big bang',X+'bangs/bang_10.ogg',0.7)]),
 'bigblast':('Orbital shell and heavy bomb',1.4,[('Chunky explosion, lowered',X+'chunky.mp3',0.7),('Cannon shot, lowered',X+'bangs/cannon_02.ogg',0.55),('Muffled distant blast',X+'muffled.wav',0.9)]),
}
F='/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
for k,(nm,rate,opts) in CLS.items():
    if k not in ('explosion','bigblast'): continue
    parts=[]
    for i,(lab,f,p) in enumerate(opts):
        sh=whole(load(f)) if f.startswith('/') else shots(load(L+f)); print(k,lab,len(sh),'shots')
        x=pattern(sh,rate,p,8 if rate<0.2 else 4); wv=f'/tmp/aud/{k}-{i}.wav'; save(wv,x)
        mp=f'/tmp/aud/{k}-{i}.mp4'; d=len(x)/SR
        txt=f"{nm}".replace(':','')
        subprocess.run(['ffmpeg','-y','-v','error','-f','lavfi','-i',f'color=c=0x12161c:s=960x540:r=30:d={d}','-i',wv,'-vf',
          f"drawtext=fontfile={F}:text='{txt}':x=(w-tw)/2:y=120:fontsize=44:fontcolor=0xd0d4d8,drawtext=fontfile={F}:text='{'ABC'[i]}':x=(w-tw)/2:y=200:fontsize=170:fontcolor=0xffb020,drawtext=fontfile={F}:text='{lab}':x=(w-tw)/2:y=400:fontsize=40:fontcolor=white",
          '-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest',mp],check=True)
        parts.append(mp)
    open('/tmp/aud/l.txt','w').write(''.join(f"file '{p}'\n" for p in parts))
    subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i','/tmp/aud/l.txt','-c','copy','-movflags','+faststart',f'{out}/sound-{k}-A-B-C.mp4'],check=True)
