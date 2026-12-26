"""Build the phase-approved music/effects and the four local character takes into one timed mix."""
from array import array
from hashlib import sha256
from pathlib import Path
from subprocess import check_output, run
import math
import re
import sys
import wave

takes, masters, output = map(Path, sys.argv[1:4])
rate = 48000
# Cue references follow the original storyboard numbering.
shot_lengths = {1: 3, 2: 3, 5: 0, 8: 0, 9: 0, 14: 5, 15: 0}
black_holds = {13: 1.079, 15: 1.079, 16: 3}

def at(shot, offset=0):
    return round(offset + sum(
        shot_lengths.get(index, 5) + (.45 + black_holds[index] if index in black_holds else 0)
        for index in range(1, shot)
    ), 3)

seconds = at(20)
dialogue = array('f', [0]) * round(rate * seconds)
score = array('f', [0]) * round(rate * seconds)

def insert(destination, source, start, length, gain, attack=.014, release=.13, seek=0, filters=None):
    command = ['ffmpeg', '-v', 'error', '-ss', str(seek), '-i', str(source), '-t', str(length)]
    if filters:
        command += ['-af', filters]
    decoded = array('f')
    decoded.frombytes(check_output(command + ['-ar', str(rate), '-ac', '1', '-f', 'f32le', '-']))
    start_sample = round(start * rate)
    count = min(len(decoded), len(destination) - start_sample)
    fade_in, fade_out = max(1, round(attack * rate)), max(1, round(release * rate))
    for i in range(count):
        envelope = min(1., i / fade_in, (count - 1 - i) / fade_out)
        destination[start_sample + i] += decoded[i] * gain * envelope

# End the opening score with the drink, before the collapse.
insert(score, masters / 'm1-score.wav', 0, at(13), .86, .32, .73,
       filters='atempo=.76')
for index, (start, end) in enumerate([
    (at(4, .90), at(4, 3.12)),
    (at(10, .16), at(10, 2.85)),
    (at(11, .18), at(11, 1.90)),
    (at(13, 1.78), at(13, 3.55)),
]):
    voice_filters = 'highpass=f=82,equalizer=f=290:t=q:w=1.2:g=-1.7,acompressor=threshold=.17:ratio=2'
    if index == 3:
        # The approved take starts with a 140 ms breath before the words.
        voice_filters += ",aeval='val(0)*(1+clip((0.14-t)/0.015,0,1))'"
    insert(dialogue, takes / f'line{index}.wav', start, end-start, .83, .007, .058,
           filters=voice_filters)
    for i in range(round((start-.13)*rate),round((end+.19)*rate)):
        score[i] *= 1-.73*min(1,(i/rate-start+.13)/.13,(end+.19-i/rate)/.19)
for i in range(round(at(12)*rate),round(at(13)*rate)):
    t=i/rate
    dip = max(0, min(1, (t-at(12, .42))/.21, (at(13)-t)/.16))
    score[i] *= 1 - .975 * dip

# Keep the lab bed through the transformation and build it toward the reveal.
black_start = at(17) - black_holds[16]
ambience_ramp_start = at(14)
ambience_ramp_length = at(16) - ambience_ramp_start
transformation_spread = at(14, 1.15)
insert(dialogue, masters / 'lab-ambience.wav', 0, black_start, .57, .13, .08,
       filters='asplit=4[a][b][c][d];[a][b]acrossfade=d=2[ab];[ab][c]acrossfade=d=2[abc];[abc][d]acrossfade=d=2,'
               f"volume='1+clip((t-{ambience_ramp_start})/{ambience_ramp_length},0,1)':eval=frame")
insert(dialogue, masters / 'airflow.wav', at(1), at(5) - at(1), .25, .04, .20,
       filters='asplit[a][b];[a][b]acrossfade=d=2')
CUES = [
    ('lab-glass-clink',at(4,.19),.3,.39),
    ('lab-pour',at(6,.25),2.34,.69),('lab-bubbles',at(6,1.37),3.63,.81),
    ('lab-pour',at(7,.08),1.55,.46),('lab-bubbles',at(7,.25),3.15,.65),('red-mixture-riser',at(7),1.87,.67),
    ('power-surge-electric',at(7,.46),1.14,.53),('lab-glass-clink',at(7,2.46),.3,.40),
    ('heartbeat-m1',at(11,.20),2.80,1.56),
    ('transformation-groan',at(12,4.32),.68,.27),('lab-fall',at(13,.16),1.01,.91*3),
    ('transformation-riser',at(14,1.02),.98,.62),('transformation-groan',transformation_spread+.22,1.78,.76),
    ('power-surge-electric',transformation_spread+1.27,1.09,.65),('monster-roar',transformation_spread+2.53,1.30,.69),
    ('escape-stomps-m1',at(17,.20),2.25,1.),('reveal-boom-m1',at(17,.63),1.52,.61),
    ('distant-sirens-m1',at(18,.52),4.20,1.02),
]
for name,start,length,gain in CUES:
    filename=masters/(name+'.wav')
    insert(dialogue,filename,start,length,gain,.04 if name!='lab-fall' else .004,.20)
insert(dialogue, masters / 'lab-swallow.wav', at(12, .63), .57, .65, .025, .07)
insert(dialogue, masters / 'lab-swallow.wav', at(12, 2.04), .63, .72, .025, .07, filters='atempo=0.92')
insert(dialogue, masters / 'lab-flask-drop.wav', at(13, .48), 1.323, .84, .006, .07)
insert(dialogue, masters / 'body-stretch-m1.wav', at(14, .03), 1.97, .83, .03, .055, filters='atempo=0.80')
insert(dialogue, masters / 'reveal-boom-m1.wav', at(16, 4.45), .55, .92*6, .008, .08)
for time, frequency in [(at(16,.34),60000),(at(17,.53),65000)]:
    insert(dialogue,masters/'lab-glass-clink.wav',time,.23,.52,.002,.055,
           filters=f'asetrate={frequency},aresample=48000')
for time, duration, pitch, volume in [(transformation_spread+.55,.98,47000,.62),
                                      (transformation_spread+1.32,1.08,38000,.68)]:
    insert(dialogue,masters/'transformation-groan.wav',time,duration,volume,.12,.32,
           filters=f'asetrate={pitch},aresample=48000')

# Start the roar on the exterior reveal and let its tail carry into the wide shot.
insert(dialogue, masters / 'monster-roar.wav', at(17, .045), 5.56, 1.16, .022, .24, filters='atempo=.62')
# Overlap two strong siren sweeps so the alert stays audible through the handoff.
insert(dialogue, masters / 'rising-sirens-m2.wav', at(19), at(20) - at(19), 2.40, .035, .10,
       filters='atrim=start=2.87:end=4.48,asetpts=PTS-STARTPTS,atempo=.59,asplit[a][b];[a][b]acrossfade=d=0.24')

# Fade the scene audio before each black hold.
def silence_mix(start, end):
    fade_out = round((start - .45) * rate)
    quiet_start = round((start - .05) * rate)
    quiet_end = round((end + .045) * rate)
    for i in range(fade_out, quiet_end):
        gain = max(0., (quiet_start - i) / (quiet_start - fade_out))
        dialogue[i] *= gain
        score[i] *= gain
    # Bring the score back cleanly while allowing the reveal cue to start on the cut.
    fade_in_samples = round(.16 * rate)
    for i in range(fade_in_samples):
        dialogue[quiet_end + i] *= min(1., i / (.018 * rate))
        score[quiet_end + i] *= i / fade_in_samples

for shot, hold in black_holds.items():
    end = at(shot + 1)
    start = round(end - hold, 3)
    silence_mix(start, end)
# Let the same riser carry from each shot through its black hold.
simple_riser = masters / 'blackout-simple-riser.wav'
for shot in (13, 14):
    insert(dialogue, simple_riser, at(shot, 3.55), 2.979, .9, .005, .06, seek=.081)
# Back-time the full recording from the cut to the monster leaving the lab.
with wave.open(str(simple_riser),'rb') as recording:
    full_riser_seconds = recording.getnframes() / recording.getframerate()
insert(dialogue, simple_riser, at(17) - full_riser_seconds,
       full_riser_seconds, .9, .005, .045)
# Start on the reveal cut, past the source's quiet lead-in. Stretch the roar
# without shifting its pitch and bring up its quieter middle and tail.
insert(dialogue, masters / 'monster-roar.wav', at(16), 5, 1.05, .008, .12, seek=.22,
       filters='atempo=0.62,highpass=f=55,equalizer=f=150:t=q:w=0.8:g=2,'
               'equalizer=f=1050:t=q:w=0.9:g=1.8,'
               'acompressor=threshold=0.085:ratio=2.8:attack=8:release=115:makeup=2.3')
with wave.open(str(takes/'m1-stems.wav'),'wb') as wav:
    wav.setparams((2, 2, rate, 0, 'NONE', 'not compressed'))
    wav.writeframes(array('h',(round(32767*k) for a,b in zip(dialogue,score,strict=True)
                              for k in (.78*math.tanh(a/.78),.76*math.tanh(b/.76)))).tobytes())
run(['ffmpeg','-v','error','-y','-i',str(takes/'m1-stems.wav'),'-c:a','aac','-aac_ms','0','-aac_is','0',
     '-b:a','144k','-movflags','+faststart',str(output)],check=True)

client = Path(__file__).resolve().parents[2] / 'client'
if output.resolve() == client / 'public/media/stories/m19-dr-boss/soundtrack.m4a':
    source = client / 'src/m19-origin-story.ts'
    revision = sha256(output.read_bytes()).hexdigest()[:16]
    updated, count = re.subn(r"(/soundtrack\.m4a\?v=)[0-9a-f]{16}'", rf"\g<1>{revision}'", source.read_text())
    if count != 1:
        raise ValueError('Could not update the M1 soundtrack revision')
    source.write_text(updated)
