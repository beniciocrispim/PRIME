"""Generate original instrumental previews bundled with PRIME. No samples or external music."""
import wave, math, array, random, subprocess, tempfile
from pathlib import Path
RATE=22050
ROOT=Path(__file__).resolve().parent.parent/'public'/'audio'
ROOT.mkdir(parents=True,exist_ok=True)
tracks=[
 ('pulso',124,[36,36,43,39],[60,63,67,70,67,63,58,63],1.0),
 ('foco',84,[38,41,43,36],[62,65,69,67,65,62,60,57],.56),
 ('impulso',116,[41,41,48,39],[65,68,72,75,72,68,63,68],.86),
 ('ritmo',94,[33,36,40,38],[57,60,64,67,64,60,62,64],.78),
 ('respiro',72,[36,43,41,38],[60,67,72,65,69,64,62,67],.40),
]
def hz(n):return 440*2**((n-69)/12)
for idx,(name,bpm,roots,notes,energy) in enumerate(tracks):
 rng=random.Random(100+idx)
 beat=60/bpm; length=16*beat; total=int(length*RATE)
 data=[0.0]*total
 def add(at,dur,fn):
  a=int(at*RATE); n=min(total-a,int(dur*RATE))
  for i in range(max(0,n)):data[a+i]+=fn(i/RATE)
 for k in range(16):
  at=k*beat;root=roots[(k//4)%4]
  if idx!=4:
   add(at,.28,lambda t:.64*energy*math.sin(2*math.pi*(53*t+38*(1-math.exp(-t*33))/33))*math.exp(-t*13))
   if k%4 in (1,3): add(at,.12,lambda t:energy*.20*(rng.uniform(-1,1)+.4*math.sin(2*math.pi*155*t))*math.exp(-t*32))
   for j in (0,.5):add(at+j*beat,.065,lambda t:.065*energy*rng.uniform(-1,1)*math.exp(-t*65))
  for j in (0,.5):
   f=hz(root+(12 if j==.5 and k%4==3 else 0))
   add(at+j*beat,beat*.44,lambda t,f=f:.20*energy*(math.sin(2*math.pi*f*t)+.25*math.sin(4*math.pi*f*t))*min(t/.012,1)*math.exp(-t*5))
  for j in (0,.5):
   note=notes[(k*2+int(j*2))%len(notes)]; f=hz(note)
   dur=min(.65,beat*.9)
   add(at+j*beat,dur,lambda t,f=f:.115*(math.sin(2*math.pi*f*t)+.27*math.sin(2*math.pi*f*2*t))*min(t/.018,1)*math.exp(-t*4.5))
  if k%4==0:
   for shift in (12,15 if idx!=4 else 16,19):
    f=hz(root+shift);d=beat*3.8
    add(at,d,lambda t,f=f,d=d:.044*math.sin(2*math.pi*f*t)*min(t/.2,1)*min(1,max(0,(d-t)/.38)))
 out=array.array('h',(int(max(-1,min(1,v))*27000*min(1,i/(RATE*.06),(total-i)/(RATE*.25))) for i,v in enumerate(data)))
 with tempfile.TemporaryDirectory() as temp:
  wav=Path(temp)/'track.wav'
  with wave.open(str(wav),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(RATE);w.writeframes(out.tobytes())
  subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),'-codec:a','libmp3lame','-b:a','48k',str(ROOT/(name+'.mp3'))],check=True)
