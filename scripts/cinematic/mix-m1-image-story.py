"""Build the phase-approved music/effects and the five local character takes into one timed mix."""
from array import array
from pathlib import Path
from subprocess import check_output, run
import math
import sys
import wave

takes, masters, output = map(Path, sys.argv[1:4])
rate, shot_seconds = 48000, 5
black_interlude = .45 + 3
seconds = 19 * shot_seconds + black_interlude

def at(shot, offset=0):
    return (shot - 1) * shot_seconds + offset + (black_interlude if shot > 16 else 0)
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

# Extend the score with a soft overlap, keeping the established tempo.
insert(score, masters / 'm1-score.wav', 0, seconds, .86, .32, .73,
       filters='atempo=.76,asplit[a][b];[a][b]acrossfade=d=3')
for index, (start, end, speed) in enumerate([
    (at(4, 4.12), at(5, 2.96), 1.075),
    (at(8, .16), at(8, 1.83), 1),
    (at(9, .18), at(9, 2.58), 1),
    (at(11, .17), at(11, 2.94), 1),
    (at(13, .72), at(13, 3.25), 1),
]):
    insert(dialogue, takes / f'line{index}.wav', start, end-start, .83, .007, .058,
           filters=f'atempo={speed},highpass=f=82,equalizer=f=290:t=q:w=1.2:g=-1.7,acompressor=threshold=.17:ratio=2')
    for i in range(round((start-.13)*rate),round((end+.19)*rate)):
        score[i] *= 1-.73*min(1,(i/rate-start+.13)/.13,(end+.19-i/rate)/.19)
for i in range(round(at(12)*rate),round(at(13)*rate)):
    t=i/rate
    dip = max(0, min(1, (t-at(12, 1.25))/.36, (at(13)-t)/.16))
    score[i] *= 1 - .975 * dip

insert(dialogue, masters / 'lab-ambience.wav', at(2), at(12) - at(2), .38, .13, .5,
       filters='asplit=3[a][b][c];[a][b]acrossfade=d=2[ab];[ab][c]acrossfade=d=2')
CUES = [
    ('airflow',at(1),5,.25),('lab-glass-clink',at(4,.19),.3,.39),
    ('lab-pour',at(6,.25),2.34,.69),('lab-bubbles',at(6,1.37),3.63,.81),('red-mixture-riser',at(7),1.87,.67),
    ('power-surge-electric',at(7,.46),1.14,.53),('lab-glass-clink',at(7,2.46),.3,.40),
    ('heartbeat-m1',at(11,.20),2.80,.78),('lab-sip',at(12,.63),1.21,.65),
    ('transformation-groan',at(12,4.32),.68,.27),('lab-fall',at(13,.16),1.01,.91),
    ('lab-glass-clink',at(13,1.46),.3,.58),('body-stretch-m1',at(14,.35),1.86,.83),
    ('transformation-riser',at(14,2.78),2.0,.62),('transformation-groan',at(15,.22),1.78,.76),
    ('power-surge-electric',at(15,1.27),1.09,.65),('monster-roar',at(15,2.53),1.30,.69),
    ('reveal-boom-m1',at(16,.12),2.68,.92),('monster-roar',at(16,2.02),2.98,.93),
    ('escape-stomps-m1',at(17,.20),2.25,1.),('reveal-boom-m1',at(17,.63),1.52,.61),
    ('distant-sirens-m1',at(18,.52),4.20,1.02),('monster-roar',at(18,1.47),2.65,.58),
    ('rising-sirens-m2',at(19,.06),4.55,.86),
]
for name,start,length,gain in CUES:
    filename=masters/(name+'.wav')
    insert(dialogue,filename,start,length,gain,.04 if name!='lab-fall' else .004,.20)
for time, frequency in [(at(13,.98),63120),(at(13,1.32),80352),(at(13,2.11),69216),
                        (at(16,.34),60000),(at(17,.53),65000)]:
    insert(dialogue,masters/'lab-glass-clink.wav',time,.23,.52,.002,.055,
           filters=f'asetrate={frequency},aresample=48000')
for time, duration, pitch, volume in [(at(14,4.88),.85,52800,.53),
                                    (at(15,.55),.98,47000,.62),(at(15,1.32),1.08,38000,.68)]:
    insert(dialogue,masters/'transformation-groan.wav',time,duration,volume,.12,.32,
           filters=f'asetrate={pitch},aresample=48000')
with wave.open(str(takes/'m1-stems.wav'),'wb') as wav:
    wav.setparams((2, 2, rate, 0, 'NONE', 'not compressed'))
    wav.writeframes(array('h',(round(32767*k) for a,b in zip(dialogue,score,strict=True)
                              for k in (.78*math.tanh(a/.78),.76*math.tanh(b/.76)))).tobytes())
run(['ffmpeg','-v','error','-y','-i',str(takes/'m1-stems.wav'),'-c:a','aac','-aac_ms','0','-aac_is','0',
     '-b:a','144k','-movflags','+faststart',str(output)],check=True)
