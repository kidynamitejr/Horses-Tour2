# "Full Gallop": a harder original track for the Horsewide Wrapped.
# 150 BPM, E minor, distorted power chords, pounding drums, driving bass.
# Everything is synthesized here, so the track is ours to use freely.
import numpy as np
import wave
from functools import lru_cache

SR = 44100
BPM = 150
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 40
LEN = int(BARS * BAR * SR) + SR
L = np.zeros(LEN)
R = np.zeros(LEN)
rng = np.random.default_rng(11)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    j = min(LEN, i + len(sig))
    s = sig[: j - i] * gain
    L[i:j] += s * (1 - pan)
    R[i:j] += s * (1 + pan)


def saw(f, t):
    return 2 * ((f * t) % 1) - 1


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def highpass(x, cutoff):
    return x - lowpass(x, cutoff)


@lru_cache(maxsize=None)
def power_chord(root, dur, palm=False):
    """Distorted guitar-ish power chord (root, fifth, octave)."""
    n = int((dur + 0.06) * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for k, interval in enumerate((0, 7, 12)):
        f = midi(root + interval)
        for det in (-0.006, 0.0, 0.007):
            s += saw(f * (1 + det), t + k * 0.003)
    s /= 9
    s = np.tanh(s * (9 if not palm else 6))           # distortion
    s = lowpass(s, 1800 if palm else 3800)
    s = highpass(s, 90)
    e = np.ones(n)
    a = int(0.003 * SR)
    e[:a] = np.linspace(0, 1, a)
    decay = np.exp(-t * (18 if palm else 1.2))
    rel = t > dur
    e[rel] = np.maximum(0, 1 - (t[rel] - dur) / 0.05)
    return s * e * decay


@lru_cache(maxsize=None)
def bass(note, dur):
    n = int((dur + 0.02) * SR)
    t = np.arange(n) / SR
    f = midi(note)
    s = np.sin(2 * np.pi * f * t) + 0.5 * np.tanh(3 * saw(f, t))
    s = lowpass(s, 900)
    e = np.exp(-t * 4)
    e[t > dur] *= np.maximum(0, 1 - (t[t > dur] - dur) / 0.02)
    return s * e


@lru_cache(maxsize=None)
def lead(note, dur):
    n = int((dur + 0.1) * SR)
    t = np.arange(n) / SR
    f = midi(note)
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.5 * t) * np.clip(t * 4, 0, 1)
    ph = np.cumsum(f * vib) / SR
    s = 0.6 * (2 * (ph % 1) - 1) + 0.4 * (2 * ((ph * 2.003) % 1) - 1)
    s = np.tanh(s * 4)
    s = lowpass(s, 3200)
    e = np.clip(t / 0.01, 0, 1) * np.where(t > dur, np.maximum(0, 1 - (t - dur) / 0.1), 1)
    return s * e


def kick():
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    f = 45 + 160 * np.exp(-t * 40)
    ph = 2 * np.pi * np.cumsum(f) / SR
    click = rng.uniform(-1, 1, n) * np.exp(-t * 300) * 0.4
    return np.tanh(2.2 * np.sin(ph) * np.exp(-t * 10)) + click


SN_NOISE = rng.uniform(-1, 1, int(0.3 * SR))


@lru_cache(maxsize=None)
def snare():
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    noise = highpass(SN_NOISE[:n], 1200)
    tone = np.sin(2 * np.pi * 200 * t) * np.exp(-t * 30)
    return np.tanh(1.6 * (noise * np.exp(-t * 13) + 0.7 * tone))


@lru_cache(maxsize=None)
def hat(open_=False):
    n = int((0.22 if open_ else 0.04) * SR)
    t = np.arange(n) / SR
    noise = highpass(rng.uniform(-1, 1, n), 8000)
    return noise * np.exp(-t * (12 if open_ else 90))


@lru_cache(maxsize=None)
def crash():
    n = int(1.6 * SR)
    t = np.arange(n) / SR
    noise = highpass(rng.uniform(-1, 1, n), 5000)
    return noise * np.exp(-t * 2.5)


@lru_cache(maxsize=None)
def riser(dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = highpass(rng.uniform(-1, 1, n), 2000)
    return noise * (t / dur) ** 2


# E minor riff roots (low E = 40). Each bar: list of (eighth index, root, palm, length in 8ths)
RIFF_A = [(0, 40, True, 1), (1, 40, True, 1), (2, 40, False, 2), (4, 40, True, 1), (5, 40, True, 1), (6, 43, False, 1), (7, 45, False, 1)]
RIFF_B = [(0, 40, True, 1), (1, 40, True, 1), (2, 48, False, 2), (4, 47, False, 2), (6, 45, False, 1), (7, 43, False, 1)]
CHORUS = [36, 43, 38, 40]  # C, G, D, E (stabs held)

# Lead hooks (8ths), E minor pentatonic-ish
HOOK_1 = [64, None, 67, 69, 71, None, 69, 67, 69, None, 67, 64, 62, None, 64, None]
HOOK_2 = [76, None, 74, 71, 74, None, 76, 79, 76, None, 74, 71, 69, 67, 64, None]

# Song map
plan = (["intro"] * 4 + ["verse"] * 8 + ["build"] * 2 + ["chorus"] * 8 + ["verse"] * 6
        + ["build"] * 2 + ["chorus"] * 8 + ["end"] * 2)
plan = plan[:BARS]

for bar, part in enumerate(plan):
    t0 = bar * BAR
    e8 = BEAT / 2

    # Guitars
    if part in ("intro", "verse", "build", "end"):
        riff = RIFF_B if bar % 2 else RIFF_A
        if part == "intro" and bar < 2:
            riff = [(0, 40, False, 8)]
        for idx, root, palm, ln in riff:
            pc = power_chord(root, e8 * ln * 0.92, palm)
            add(pc, t0 + idx * e8, -0.45, 0.5)
            add(pc, t0 + idx * e8 + 0.012, 0.45, 0.5)
    elif part == "chorus":
        root = CHORUS[bar % 4]
        for half in range(2):
            pc = power_chord(root, BAR / 2 * 0.95, False)
            add(pc, t0 + half * BAR / 2, -0.45, 0.55)
            add(pc, t0 + half * BAR / 2 + 0.012, 0.45, 0.55)

    # Bass: 8ths following the root
    if part != "intro" or bar >= 2:
        for e in range(8):
            if part == "chorus":
                root = CHORUS[bar % 4]
            else:
                riff = RIFF_B if bar % 2 else RIFF_A
                root = [r for i, r, _, ln in riff if i <= e][-1]
            add(bass(root - 12 + 12, e8 * 0.9), t0 + e * e8, 0.0, 0.45)

    # Drums
    if part == "intro" and bar < 2:
        add(kick(), t0, 0, 1.0)
        add(crash(), t0, 0.2, 0.25)
    elif part == "build":
        for s16 in range(16):
            add(snare(), t0 + s16 * BEAT / 4, 0.0, 0.12 + 0.025 * s16 * (1 + (bar % 2)))
        add(kick(), t0, 0, 1.0)
        add(riser(BAR), t0, 0, 0.18)
    elif part == "end" and bar == BARS - 1:
        add(kick(), t0, 0, 1.0)
        add(crash(), t0, 0.2, 0.35)
    else:
        double = part == "chorus"
        for b in range(4):
            add(kick(), t0 + b * BEAT, 0, 1.0)
            if double or b in (0, 2):
                add(kick(), t0 + b * BEAT + e8, 0, 0.75)
            if b in (1, 3):
                add(snare(), t0 + b * BEAT, 0.05, 0.55)
            for h in range(2):
                add(hat(open_=(double and h == 1)), t0 + b * BEAT + h * e8, 0.3, 0.14)
        if bar % 4 == 0:
            add(crash(), t0, -0.2, 0.25)
        if bar % 4 == 3:
            for k in range(4):
                add(snare(), t0 + 3 * BEAT + k * BEAT / 4, -0.05, 0.3 + 0.07 * k)

    # Lead
    if part == "chorus" or (part == "verse" and bar >= 8 and bar % 2 == 0):
        if bar % 2 == 0:
            hook = HOOK_2 if part == "chorus" else HOOK_1
            for k, note in enumerate(hook):
                if note is None:
                    continue
                ln = 1
                while k + ln < len(hook) and hook[k + ln] is None and ln < 3:
                    ln += 1
                add(lead(note, e8 * ln * 0.9), t0 + k * e8, 0.1, 0.16)

# Master: glue + limiter
d = int(BEAT * 0.5 * SR)
L[d:] += 0.1 * R[:-d]
R[d:] += 0.1 * L[:-d]
st = np.stack([L, R], axis=1)[: int(BARS * BAR * SR)]
st /= np.max(np.abs(st))
st = np.tanh(st * 1.8) / np.tanh(1.8) * 0.9
f = int(0.02 * SR)
st[:f] *= np.linspace(0, 1, f)[:, None]
st[-f:] *= np.linspace(1, 0, f)[:, None]
with wave.open("/tmp/music/full-gallop.wav", "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((st * 32767).astype("<i2").tobytes())
print("seconds", len(st) / SR)
