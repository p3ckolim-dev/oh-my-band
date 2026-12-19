"""Reproduce pinned, licensed sample import using Python and macOS afconvert.

Only writes the five WAVs, attribution manifest, and upstream license in public.
Temporary originals are removed automatically. No extra packages are required.
"""
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import urllib.request
import wave

REV = '8b6faa8847b4c02f4b5dd42c1836c28ffbe89d33'
BASE = f'https://raw.githubusercontent.com/studiorack/salamander-drumkit/{REV}/'
SAMPLES = {
    'crash': 'crash1_OH_FF_1.flac',
    'hihat': 'hihatClosed_OH_F_1.flac',
    'tom': 'hiTom_OH_F_1.flac',
    'snare': 'snare_OH_F_1.flac',
    'kick': 'kick_OH_F_1.flac',
}
OUT = Path('public/audio/drums')


def fetch(url):
    with urllib.request.urlopen(url) as r:
        assert r.status == 200
        return r.read()


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'LICENSE.txt').write_bytes(fetch(BASE + 'LICENSE'))
    manifest = {'title': 'Salamander Drumkit', 'author': 'Alexander Holm (Rytmenpinne)',
                'license': 'CC-BY-SA-3.0',
                'licenseURL': 'https://creativecommons.org/licenses/by-sa/3.0/',
                'authorURL': 'https://rytmenpinne.wordpress.com/sounds-and-such/salamander-drumkit/',
                'sourceRevision': REV, 'samples': []}
    with tempfile.TemporaryDirectory(prefix='omb-audio-') as temp:
        for instrument, filename in SAMPLES.items():
            url = BASE + 'Samples/' + filename
            source = fetch(url)
            assert source[:4] == b'fLaC'
            original = Path(temp) / filename
            original.write_bytes(source)
            dest = OUT / (instrument + '.wav')
            command = ['afconvert', '-f', 'WAVE', '-d', 'LEI16', str(original), str(dest)]
            subprocess.run(command, check=True)
            converted = dest.read_bytes()
            with wave.open(str(dest)) as w:
                spec = {'channels':w.getnchannels(), 'sampleRate':w.getframerate(),
                        'frames':w.getnframes(), 'sampleWidth':w.getsampwidth()}
            manifest['samples'].append({'instrument':instrument,'file':str(dest.relative_to('public')),
                'sourceURL':url,'sourceBytes':len(source),'sourceSHA256':hashlib.sha256(source).hexdigest(),
                'bytes':len(converted),'sha256':hashlib.sha256(converted).hexdigest(), **spec,
                'conversion':'macOS afconvert -f WAVE -d LEI16 INPUT.flac OUTPUT.wav; full duration, original channels and sample rate; no trim, normalization or synthesis'})
    (OUT / 'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
