# Original upbeat loop for the Horsewide Wrapped ("Victory Lap").
# Everything is synthesized here, so the track is ours to use freely.
import numpy as np
import wave
from functools import lru_cache

SR = 44100
BPM = 124
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 32
LEN = int(BARS * BAR * SR) + SR  # one second of tail
mix_l = np.zeros(LEN)
mix_r = np.zeros(LEN)
rng = np.random.default_rng(7)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def env(n, a=0.005, d=0.1, s=0.6, r=0.1, dur=None):
    t = np.arange(n) / SR
    dur = dur if dur is not None else n / SR
    e = np.ones(n) * s
    e[t < a] = t[t < a] / a
    m = (t >= a) & (t < a + d)
    e[m] = 1 - (1 - s) * (t[m] - a) / d
    rel = t > dur
    e[rel] = s * np.maximum(0, 1 - (t[rel] - dur) / r)
    return e


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    j = min(LEN, i + len(sig))
    sig = sig[: j - i] * gain
    mix_l[i:j] += sig * (1 - pan) / 2 * 2 ** 0.5 / 1.0
    mix_r[i:j] += sig * (1 + pan) / 2 * 2 ** 0.5 / 1.0


def saw(f, t):
    return 2 * ((f * t) % 1) - 1


def square(f, t, duty=0.5):
    return np.where((f * t) % 1 < duty, 1.0, -1.0)


def lowpass(x, cutoff):
    # simple one-pole
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


@lru_cache(maxsize=None)
def pluck(note, dur, bright=1.0):
    n = int((dur + 0.25) * SR)
    t = np.arange(n) / SR
    f = midi(note)
    s = 0.55 * square(f, t, 0.25) + 0.45 * saw(f * 1.003, t)
    s = lowpass(s, 2600 * bright)
    return s * env(n, 0.004, 0.18, 0.35, 0.2, dur) * np.exp(-t * 1.5)


@lru_cache(maxsize=None)
def _pad(notes, dur):
    n = int((dur + 0.4) * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for k, note in enumerate(notes):
        for det in (-0.004, 0.004):
            s += saw(midi(note) * (1 + det), t + k * 0.01)
    s = lowpass(s / (len(notes) * 2), 1400)
    return s * env(n, 0.12, 0.3, 0.8, 0.4, dur)


@lru_cache(maxsize=None)
def bass(note, dur):
    n = int((dur + 0.05) * SR)
    t = np.arange(n) / SR
    f = midi(note)
    s = np.sin(2 * np.pi * f * t) + 0.35 * square(f, t)
    s = lowpass(s, 700)
    return s * env(n, 0.003, 0.08, 0.7, 0.05, dur)


def kick():
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    f = 50 + 110 * np.exp(-t * 30)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 9)


def snare():
    n = int(0.25 * SR)
    t = np.arange(n) / SR
    noise = rng.uniform(-1, 1, n)
    noise = noise - lowpass(noise, 1500)
    tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 25)
    return (0.8 * noise * np.exp(-t * 16) + 0.5 * tone)


def hat(open_=False):
    n = int((0.18 if open_ else 0.05) * SR)
    t = np.arange(n) / SR
    noise = rng.uniform(-1, 1, n)
    noise = noise - lowpass(noise, 7000)
    return noise * np.exp(-t * (14 if open_ else 70))


def clap():
    n = int(0.2 * SR)
    t = np.arange(n) / SR
    noise = rng.uniform(-1, 1, n)
    noise = noise - lowpass(noise, 1100)
    e = np.exp(-t * 22) + 0.6 * np.exp(-np.maximum(t - 0.012, 0) * 30) * (t > 0.012)
    return noise * e


def pad(notes, dur):
    return _pad(tuple(notes), dur)


# Key of D major. Progression: D - A - Bm - G (I V vi IV), then a lift
# section G - A - F#m - Bm, G - A - D - D.
CH = {
    "D": [62, 66, 69], "A": [61, 64, 69], "Bm": [62, 66, 71], "G": [62, 67, 71],
    "F#m": [61, 66, 69], "Em": [64, 67, 71],
}
ROOT = {"D": 38, "A": 33, "Bm": 35, "G": 31, "F#m": 30, "Em": 28}
verse = ["D", "A", "Bm", "G"]
lift = ["G", "A", "F#m", "Bm", "G", "A", "D", "D"]
song = verse * 2 + verse * 2 + lift + verse * 2 + lift[:4] + ["G", "A", "D", "D"]
song = song[:BARS]

# Melody hooks (in 8th notes, None = rest), two bars each.
hook_a = [74, None, 74, 76, 78, None, 76, 74, 73, None, 73, 74, 76, None, None, None]
hook_b = [71, None, 71, 73, 74, None, 76, 78, 79, None, 78, 76, 74, None, None, None]
hook_c = [79, 78, 76, 78, None, 76, 74, 76, None, 74, 73, 74, 76, None, 69, None]
hook_d = [74, None, 76, None, 78, None, 81, None, 79, 78, 76, 74, 74, None, None, None]

for bar, ch in enumerate(song):
    t0 = bar * BAR
    section = "intro" if bar < 4 else ("lift" if 16 <= bar < 24 or bar >= 28 else "main")

    # Pad: whole bar
    add(pad([n - 12 for n in CH[ch]], BAR * 0.98), t0, 0.0, 0.18 if section != "intro" else 0.24)

    # Bass: driving 8ths with octave pops on the offbeat
    if bar >= 2:
        for e in range(8):
            note = ROOT[ch] + (12 if e % 2 else 0)
            add(bass(note, BEAT / 2 * 0.85), t0 + e * BEAT / 2, 0.0, 0.33)

    # Drums
    if bar >= 2:
        for b in range(4):
            add(kick(), t0 + b * BEAT, 0.0, 0.9)
            if b in (1, 3):
                add(snare(), t0 + b * BEAT, 0.05, 0.3)
                if section == "lift":
                    add(clap(), t0 + b * BEAT + 0.005, -0.1, 0.3)
            for h in range(2):
                add(hat(open_=(h == 1 and section == "lift")), t0 + b * BEAT + h * BEAT / 2, 0.3, 0.1)
        if bar % 4 == 3:  # little fill
            for k in range(4):
                add(snare(), t0 + 3 * BEAT + k * BEAT / 4, -0.05, 0.18 + 0.05 * k)

    # Arpeggio plucks (16ths) from bar 4
    if bar >= 4:
        arp = CH[ch] + [CH[ch][0] + 12]
        for s16 in range(16):
            note = arp[[0, 1, 2, 3, 2, 1, 2, 3][s16 % 8]] + 12
            add(pluck(note, BEAT / 4 * 0.6, 0.7), t0 + s16 * BEAT / 4, -0.35, 0.07)

    # Lead melody
    if bar >= 4 and bar % 2 == 0:
        phrase_idx = (bar // 2) % 4
        hook = [hook_a, hook_b, hook_a, hook_c][phrase_idx]
        if section == "lift":
            hook = [hook_c, hook_d][phrase_idx % 2]
        for k, note in enumerate(hook):
            if note is None:
                continue
            length = 1
            while k + length < len(hook) and hook[k + length] is None and length < 3:
                length += 1
            add(pluck(note, BEAT / 2 * length * 0.9, 1.0), t0 + k * BEAT / 2, 0.15, 0.2)
            add(pluck(note - 12, BEAT / 2 * length * 0.9, 0.6), t0 + k * BEAT / 2, 0.15, 0.07)

# Simple stereo delay for space
d = int(BEAT * 0.75 * SR)
mix_l[d:] += 0.18 * mix_r[:-d]
mix_r[d:] += 0.18 * mix_l[:-d]

# Fade in / out the very ends so it loops cleanly
stereo = np.stack([mix_l, mix_r], axis=1)
stereo = stereo[: int(BARS * BAR * SR)]
fade = int(0.02 * SR)
stereo[:fade] *= np.linspace(0, 1, fade)[:, None]
stereo[-fade:] *= np.linspace(1, 0, fade)[:, None]
peak = np.max(np.abs(stereo))
stereo = np.tanh(stereo / peak * 1.3) / np.tanh(1.3) * 0.89

with wave.open("/tmp/music/victory-lap.wav", "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((stereo * 32767).astype("<i2").tobytes())
print("seconds", len(stereo) / SR)
