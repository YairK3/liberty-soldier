# Cuts the chosen recordings into single-shot Ogg files for sounds/ (mono, 44.1 kHz).
# python3 -I tools/sound/export.py <Prepared SFX Library dir> <explosion wav dir> sounds/
# Sources: The Free Firearm Sound Library (CC0) and the layered blasts built by blast.py (CC0 parts). See assets/credits/sounds.md.
import subprocess, numpy as np, sys, os, wave
SR=48000
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(raw,dtype=np.float32).copy()
def shots(x,tail):
    env=np.abs(x); k=int(SR*0.002); env=np.convolve(env,np.ones(k)/k,'same'); th=env.max()*0.3
    on=[]; i=0; gap=int(SR*0.25)
    while i<len(env):
        if env[i]>th: on.append(i); i+=gap
        else: i+=1
    out=[]
    for j,o in enumerate(on):
        a=max(0,o-int(SR*0.004)); b=min(len(x),a+int(SR*tail))
        if j+1<len(on): b=min(b,on[j+1]-int(SR*0.01))
        s=x[a:b].copy()
        if len(s)<SR*0.3: continue
        f=int(min(len(s)*0.4,SR*0.25)); s[-f:]*=np.linspace(1,0,f)**2; s[:48]*=np.linspace(0,1,48)
        out.append(s/np.abs(s).max()*0.92)
    out.sort(key=lambda s:-len(s)); return out
def ogg(p,x):
    w=p+'.wav'; f=wave.open(w,'wb'); f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(x,-1,1)*32767).astype(np.int16).tobytes()); f.close()
    subprocess.run(['ffmpeg','-y','-v','error','-i',w,'-ar','44100','-ac','1','-c:a','libvorbis','-q:a','5',p+'.ogg'],check=True); os.remove(w)
L,X,out=sys.argv[1],sys.argv[2],sys.argv[3]
GUNS={'gunRifle':('AK-47/C_28P.wav',0.9),'gunSmg':('Carl Gustav M45/G_31P.wav',0.7),'gunShotgun':('Nova/O_21P.wav',1.3),'gunDmr':('Savage 10 .300 Blackout/T_27P.wav',1.3),
      'gunPistol':('Bersa/F_47P.wav',0.8),'gunRevolver':('1911/A_42P.wav',1.1),'gunMpistol':('Ruger Mark III/R_35P.wav',0.6)}
for k,(f,tail) in GUNS.items():
    sh=shots(load(os.path.join(L,f)),tail)[:4]
    for i,s in enumerate(sh): ogg(os.path.join(out,f'{k}_{i}'),s)
    print(k,len(sh),'shots')
for k,f in (('blastA','explosion2-A.wav'),('blastHeavy','bigblast2-C.wav')):
    p=os.path.join(X,f)
    if os.path.exists(p): x=load(p); x=x/np.abs(x).max()*0.95; e=np.where(np.abs(x)>0.012)[0][-1]; x=x[:e].copy(); x[-9600:]*=np.linspace(1,0,9600); ogg(os.path.join(out,f'{k}_0'),x); print(k,round(len(x)/SR,2),'s')
# reloads (OpenGameArt, CC0): python3 -I tools/sound/export.py <ffsl> <blasts> sounds/ <dir with the reload downloads>
if len(sys.argv)>4:
    R=sys.argv[4]
    def trim(x,th=0.02):
        x=x/np.abs(x).max()*0.9; i=np.where(np.abs(x)>th)[0]; x=x[max(0,i[0]-200):min(len(x),i[-1]+2400)].copy(); x[-2000:]*=np.linspace(1,0,2000); return x
    import glob
    def sg(n): return glob.glob(os.path.join(R,'x-shotgunsounds','**',n+'*'),recursive=True)[0]
    for k,f in (('reloadRifle_0',os.path.join(R,'assaultriflereload1_0.wav')),('reloadPistol_0',os.path.join(R,'reload.wav')),('shell_0',sg('First Shell')),('shell_1',sg('Subsequent Shells')),('rack_0',sg('Rack'))):
        x=trim(load(f)); ogg(os.path.join(out,k),x); print(k,round(len(x)/SR,2),'s')
# creature and hit sounds (OpenGameArt, CC0): add <80-CC0-creature-sfx-2 dir> <150-combat-sound-effects/01_combat_melee dir>
if len(sys.argv)>6:
    C2,KM=sys.argv[5],sys.argv[6]
    sets=(('roar',sorted(glob.glob(os.path.join(C2,'roar_*')))),('squelch',sorted(glob.glob(os.path.join(C2,'slime_*')))[:6]),('smack',sorted(glob.glob(os.path.join(KM,'SmallImpact*'))+glob.glob(os.path.join(KM,'Impact_0*')))))
    for k,fs in sets:
        for i,f in enumerate(fs): x=trim(load(f)); ogg(os.path.join(out,f'{k}_{i}'),x); print(f'{k}_{i}',round(len(x)/SR,2),'s',os.path.basename(f))
# small bug voices: add <Alien animals dir> (https://opengameart.org/content/alien-animal-sounds, CC0)
if len(sys.argv)>7:
    fs=[f for f in sorted(glob.glob(os.path.join(sys.argv[7],'**','*'),recursive=True)) if f.lower().endswith(('.ogg','.wav','.mp3')) and '/._' not in f][:8]
    for i,f in enumerate(fs):
        x=trim(load(f))[:int(SR*1.8)].copy(); x[-4800:]*=np.linspace(1,0,4800); ogg(os.path.join(out,f'bugvoice_{i}'),x); print(f'bugvoice_{i}',round(len(x)/SR,2),'s',os.path.basename(f))
