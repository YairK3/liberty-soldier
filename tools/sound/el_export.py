# Cuts the ElevenLabs mp3s from elevenlabs.mjs into sounds/el_<name>.ogg (mono, 44.1 kHz).
# python3 -I tools/sound/el_export.py <raw-dir> sounds/
# One-shots: leading silence trimmed, trailing silence cut with a short fade. Levels matched by loudness (peak at most -1 dB). Loops (loop_*): kept whole so they stay seamless.
import subprocess, numpy as np, sys, os, glob, wave
SR = 44100
def load(p):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()
def ogg(p, x):
    w = p + '.wav'; f = wave.open(w, 'wb'); f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR)
    f.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes()); f.close()
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', w, '-c:a', 'libvorbis', '-q:a', '5', p + '.ogg'], check=True); os.remove(w)
src, out = sys.argv[1], sys.argv[2]
for p in sorted(glob.glob(os.path.join(src, '*.mp3'))):
    k = os.path.basename(p)[:-4]; x = load(p)
    if not len(x): print('empty', k); continue
    x = x - x.mean(); pk = np.abs(x).max() or 1; w = np.convolve(x * x, np.ones(2205) / 2205, 'same'); rms = np.sqrt(np.percentile(w, 95)) or 1
    x = x * min(0.89 / pk, 0.2 / rms) # loudest part at about -14 dB RMS, peak at most -1 dB, so the game's volumes compare like for like
    if not k.startswith('loop_'):
        env = np.abs(x); on = np.where(env > 0.01)[0]
        a = max(0, on[0] - int(SR * 0.003)) if len(on) else 0
        b = min(len(x), on[-1] + int(SR * 0.05)) if len(on) else len(x)
        x = x[a:b].copy(); f = min(len(x) // 4, int(SR * 0.08)); x[-f:] *= np.linspace(1, 0, f); x[:32] *= np.linspace(0, 1, 32)
    ogg(os.path.join(out, 'el_' + k), x); print(k, round(len(x) / SR, 2))
