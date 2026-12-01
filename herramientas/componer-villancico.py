"""Arreglo instrumental ORIGINAL de «Noche de paz» (Gruber, 1818 – dominio público) para videos navideños.
Uso: python3 herramientas/componer-villancico.py <duracion_segundos> <salida.wav>
Capas: caja musical / celesta (melodía), colchón de cuerdas, bajo suave, campanitas de trineo y reverberación.
El tempo se ajusta para que la melodía completa quepa en la duración pedida. Semilla fija = reproducible."""
import sys, numpy as np
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile

DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 42.0
OUT = sys.argv[2] if len(sys.argv) > 2 else "villancico.wav"
SR = 44100
rng = np.random.default_rng(1818)
N = int(DUR * SR)
L = np.zeros(N); R = np.zeros(N)
def hz(m): return 440.0 * 2 ** ((m - 69) / 12)

# Melodía en Do mayor, 3/4: (nota MIDI, pulsos)
G4, A4, B4, C5, D5, E5, F5, E4, F4, D4, C4 = 67, 69, 71, 72, 74, 76, 77, 64, 65, 62, 60
MEL = [(G4,1.5),(A4,.5),(G4,1),(E4,3),(G4,1.5),(A4,.5),(G4,1),(E4,3),
       (D5,2),(D5,1),(B4,3),(C5,2),(C5,1),(G4,3),
       (A4,2),(A4,1),(C5,1.5),(B4,.5),(A4,1),(G4,1.5),(A4,.5),(G4,1),(E4,3),
       (A4,2),(A4,1),(C5,1.5),(B4,.5),(A4,1),(G4,1.5),(A4,.5),(G4,1),(E4,3),
       (D5,2),(D5,1),(F5,1.5),(D5,.5),(B4,1),(C5,3),(E5,3),
       (C5,1),(G4,1),(E4,1),(G4,1.5),(F4,.5),(D4,1),(C4,6)]
C, G7, F = [48, 60, 64, 67], [43, 59, 62, 65], [41, 57, 60, 65]
CH = [C,C,C,C,G7,G7,C,C,F,F,C,C,F,F,C,C,G7,G7,C,C,C,G7,C,C,C]   # un acorde por compás

INTRO, COLA = 2.2, 3.0
beats = sum(d for _, d in MEL)
BEAT = (DUR - INTRO - COLA) / beats
BAR = 3 * BEAT

def add(buf, start, sig):
    i = int(start * SR)
    if i >= N or i < 0: return
    j = min(N, i + len(sig)); buf[i:j] += sig[: j - i]

def celesta(f, vel, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    s = (np.sin(2*np.pi*f*t) * np.exp(-t*1.6) + .35*np.sin(2*np.pi*2*f*t) * np.exp(-t*3.5)
         + .18*np.sin(2*np.pi*4.02*f*t) * np.exp(-t*7) + .08*np.sin(2*np.pi*5.4*f*t) * np.exp(-t*12))
    return vel * np.minimum(1, t / .004) * s

def pad(notes, dur):
    n = int(dur * SR); t = np.arange(n) / SR
    e = np.minimum(1, t / 1.0) ** 2 * np.minimum(1, (dur - t) / 1.2)
    l = np.zeros(n); r = np.zeros(n)
    for m in notes[1:]:
        f = hz(m)
        l += np.sin(2*np.pi*f*.998*t) + .3*np.sin(2*np.pi*2*f*t) + .12*np.sin(2*np.pi*3*f*t)
        r += np.sin(2*np.pi*f*1.002*t) + .3*np.sin(2*np.pi*2*f*t+.5) + .12*np.sin(2*np.pi*3*f*t)
    fb = hz(notes[0]); b = (np.sin(2*np.pi*fb*t) + .2*np.sin(2*np.pi*2*fb*t)) * 1.6
    return .028 * e * (l + b), .028 * e * (r + b)

def cascabel(vel):
    n = int(.22 * SR); t = np.arange(n) / SR
    ruido = rng.standard_normal(n)
    sos = butter(4, [6000, 12000], btype="band", fs=SR, output="sos")
    s = sosfilt(sos, ruido) * np.exp(-t * 26)
    s += .25 * sum(np.sin(2*np.pi*f*t) for f in (5200, 6900, 8300)) * np.exp(-t * 30)
    return vel * s

# Introducción: arpegio de celesta sobre Do mayor
for k, m in enumerate([60, 64, 67, 72, 76, 79]):
    add(L, .2 + k * .3, celesta(hz(m + 12), .10, 3)); add(R, .2 + k * .3 + .01, celesta(hz(m + 12), .10, 3))
pl, pr = pad(C, INTRO + .8); add(L, 0, pl * .8); add(R, 0, pr * .8)

# Melodía (celesta + octava suave) y armonía por compás
t0 = INTRO
for m, d in MEL:
    v = .26 if d >= 1 else .2
    s = celesta(hz(m + 12), v, max(2.5, d * BEAT + 1.5))
    add(L, t0, s * .95); add(R, t0 + .006, s)
    t0 += d * BEAT
for b, ch in enumerate(CH):
    st = INTRO + b * BAR
    pl, pr = pad(ch, (BAR * (2 if b == len(CH) - 1 else 1)) + 1.0)
    add(L, st - .15, pl); add(R, st - .15, pr)

# Campanitas de trineo: pulso 1 suave, 2 y 3 más tenues (no en el último compás)
for b in range(len(CH) - 1):
    for k, v in enumerate((.05, .025, .03)):
        st = INTRO + b * BAR + k * BEAT + rng.normal(0, .006)
        c = cascabel(v); add(L, st, c * (1.1 if k == 1 else .8)); add(R, st, c * (.8 if k == 1 else 1.1))

# Reverberación y mezcla
nir = int(2.6 * SR); tir = np.arange(nir) / SR
irL = rng.standard_normal(nir) * np.exp(-tir / .8); irR = rng.standard_normal(nir) * np.exp(-tir / .8)
sos = butter(2, 5000, fs=SR, output="sos"); irL = sosfilt(sos, irL); irR = sosfilt(sos, irR)
irL /= np.abs(irL).sum() ** .5 * 30; irR /= np.abs(irR).sum() ** .5 * 30
wl = fftconvolve(L, irL)[:N]; wr = fftconvolve(R, irR)[:N]
Lm = L * .8 + wl * .55; Rm = R * .8 + wr * .55
fade = np.ones(N); nf = int(COLA * SR); fade[-nf:] = np.linspace(1, 0, nf) ** 1.5
st = np.stack([Lm * fade, Rm * fade], axis=1)
st /= np.max(np.abs(st)) / .89
wavfile.write(OUT, SR, (st * 32767).astype(np.int16))
print(f"Villancico creado: {OUT} ({DUR:.1f} s, pulso {BEAT:.3f} s)")
