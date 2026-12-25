"""曲と効果音を最初から作り直す: ../py/bin/python make.py
comp.py(作曲→MIDI) → render.sh(fluidsynth) → synth.py(合成パート) → sfx.py(効果音) → mix.py(音作り・混合・仕上げ・env.json) → tail.py(締めの一音)
点検: check.py -s -v / sfxcheck.py / harm.py / onset.py / salience.py"""
import subprocess,sys,os
os.chdir(os.path.dirname(os.path.abspath(__file__))); P=sys.executable; os.makedirs('tmp',exist_ok=True)
for c in ([[P,'nudge.py']] if not os.path.exists('nudge.json') else [])+[[P,'comp.py'],['./render.sh'],[P,'synth.py'],[P,'sfx.py'],[P,'mix.py']+sys.argv[1:],[P,'tail.py']]:
    print('>',' '.join(c),flush=True); subprocess.run(c,check=True)
