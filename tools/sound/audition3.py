import subprocess, numpy as np, sys, os, glob
exec(open('/tmp/aud/audition.py').read().split("CLS={")[0])
S='/tmp/dl/snd/s3/'; C1=S+'x-80-CC0-creature-SFX_0/'; C2=S+'x-80-CC0-creature-sfx-2/'; K='/tmp/dl/snd/ex2/c150/01_combat_melee/'
def g(pat): return sorted(glob.glob(pat))
GR={
 'reload':('Rifle reload',[('Assault rifle reload',[S+'assaultriflereload1_0.wav']*2),('Gun reload',[S+'gunreload1.wav']*2),('Handgun reload',[S+'reload.wav']*2)]),
 'bugs':('Small bug voices',[('Bug chirps and clicks',(g(C1+'bug_*')+g(C2+'bug_*'))[:9]),('Insect buzzes',g(S+'x-insect/*.ogg')+[S+'insectoralien.flac']),('Alien creature calls',(g(C1+'alien_*')+g(C2+'alien_*'))[:9])]),
 'roar':('Brute and charger roars',[('Roars set 1',g(C1+'roar_*')),('Roars set 2',g(C2+'roar_*')),('Monster growls',g(C1+'monster_*')[:4])]),
 'bughit':('Bullet hitting a bug',[('Wet squelch',g(C2+'slime_*')[:6]),('Dull thud',g(K+'impact_punch_medium*')),('Sharp smack',g(K+'SmallImpact*')+g(K+'Impact_0*'))]),
}
F='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
out=sys.argv[1]; os.makedirs(out,exist_ok=True)
for k,(nm,opts) in GR.items():
    parts=[]
    for i,(lab,fs) in enumerate(opts):
        segs=[np.zeros(int(SR*0.5),np.float32)]
        for f in fs:
            x=load(f)[:SR*4]; pk=np.abs(x).max() or 1; segs+= [x/pk*0.8, np.zeros(int(SR*0.35),np.float32)]
        x=np.concatenate(segs); print(k,lab,len(fs),'files',round(len(x)/SR,1),'s')
        wv=f'/tmp/aud/{k}-{i}.wav'; save(wv,x); mp=f'/tmp/aud/{k}-{i}.mp4'; d=len(x)/SR
        subprocess.run(['ffmpeg','-y','-v','error','-f','lavfi','-i',f'color=c=0x12161c:s=960x540:r=30:d={d}','-i',wv,'-vf',
          f"drawtext=fontfile={F}:text='{nm}':x=(w-tw)/2:y=120:fontsize=44:fontcolor=0xd0d4d8,drawtext=fontfile={F}:text='{'ABC'[i]}':x=(w-tw)/2:y=200:fontsize=170:fontcolor=0xffb020,drawtext=fontfile={F}:text='{lab}':x=(w-tw)/2:y=400:fontsize=40:fontcolor=white",
          '-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest',mp],check=True)
        parts.append(mp)
    open('/tmp/aud/l.txt','w').write(''.join(f"file '{p}'\n" for p in parts))
    subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i','/tmp/aud/l.txt','-c','copy','-movflags','+faststart',f'{out}/sound-{k}-A-B-C.mp4'],check=True)
