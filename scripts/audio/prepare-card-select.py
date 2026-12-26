"""Render Airport Chaos's original card-selection cue. Offline tools only; no external samples."""
import hashlib, json, math, pathlib, random, struct, subprocess, tempfile, wave
root = pathlib.Path(__file__).resolve().parents[2]
rate, duration = 48000, .56
rng = random.Random(741)
frames = []
# Warm fingertip impact, resonant glass body, and a restrained airy tail.
for i in range(int(rate * duration)):
    t = i / rate
    attack = 1 - math.exp(-t / .003)
    body = .22 * math.sin(2 * math.pi * (110 * t + 7 * .018 * (1 - math.exp(-t / .018)))) * math.exp(-t / .045)
    body += .12 * math.sin(2 * math.pi * 220 * t) * math.exp(-t / .085)
    shimmer = sum(gain * math.sin(2 * math.pi * frequency * t) * math.exp(-t / decay)
                  for frequency, gain, decay in [(554.365, .10, .105), (830.609, .055, .15), (1661.219, .018, .09)])
    air = (rng.random() * 2 - 1) * .012 * math.exp(-t / .022)
    fade = min(1, max(0, (duration - t) / .08))
    frames.append((body + shimmer + air) * attack * fade)
# Low-level early reflections give depth without a long cinematic sting on every tap.
for delay, gain in [(int(rate * .029), .12), (int(rate * .053), .06)]:
    dry = frames[:]
    for i in range(delay, len(frames)):
        frames[i] += dry[i - delay] * gain
peak = max(abs(value) for value in frames)
with tempfile.TemporaryDirectory() as temporary:
    source = pathlib.Path(temporary) / 'card-select.wav'
    with wave.open(str(source), 'wb') as output:
        output.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
        output.writeframes(b''.join(struct.pack('<h', round(value / peak * .60 * 32767)) for value in frames))
    target = root / 'client/public/audio/ui/card-select.m4a'
    target.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(source), '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', str(target)], check=True)
    metadata = {'file':'/audio/ui/card-select.m4a', 'category':'ui', 'duration':duration,
                'bytes':target.stat().st_size, 'source':'Airport Chaos original; prepare-card-select.py',
                'sha256':hashlib.sha256(source.read_bytes()).hexdigest()}
    (root / 'scripts/audio/card-select.json').write_text(json.dumps(metadata, indent=2) + '\n')
print(f'Original card selection cue: {duration}s, {target.stat().st_size} bytes')
