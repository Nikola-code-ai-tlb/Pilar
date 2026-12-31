# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["piper-tts==1.9.2", "onnx==1.23.2", "imageio-ffmpeg==0.8.2"]
# ///
"""Rebuild bundled readings with 'uv run scripts/audio.py'.

This optional authoring step runs locally. The reader needs neither Python nor
the model. Piper ru_RU-dmitri-medium was trained on the OHF-Voice CC0 dataset.
https://huggingface.co/rhasspy/piper-voices/blob/main/ru/ru_RU/dmitri/medium/MODEL_CARD
"""

import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.request import urlretrieve

import imageio_ffmpeg
import numpy as np
import onnx
from piper_tts import PiperVoice, SynthesisConfig
from piper_tts.patch_voice_with_alignment import add_alignment_output

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "src" / "content"
AUDIO = ROOT / "public" / "audio"
MODEL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium.onnx"
CHECKSUMS = {
    "": "9ed9941bac7373f2ec1be36627e0e71a349a59ca5522d4363fd50701db05193a",
    ".json": "c3741c9c1558fc38e902fd80d39155c32a7d019d7d17e3a43eac66b7bd3fbe09",
}


def load_voice():
    cache = Path(tempfile.gettempdir()) / "pilar_audio_render"
    cache.mkdir(exist_ok=True)
    for ext, checksum in CHECKSUMS.items():
        path = cache / ("dmitri.onnx" + ext)
        if not path.exists():
            urlretrieve(MODEL + ext, path)
        if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
            raise ValueError(f"Unexpected model checksum: {path}")
    model = onnx.load(cache / "dmitri.onnx")
    # Ask Piper for VITS duration predictions alongside the actual samples.
    add_alignment_output(model)
    onnx.save(model, cache / "aligned.onnx")
    return PiperVoice.load(cache / "aligned.onnx", config_path=cache / "dmitri.onnx.json")


def pronounce(voice, sentence):
    # eSpeak sometimes chooses the wrong stress in a homograph or place name.
    overrides = {
        "дома": "dʌmˈɑ",
        "города": "ɡʌrʌdˈɑ" if "целые" in sentence else "ɡˈorʌdʌ",
        "голоса": "ɡʌɭʌsˈɑ",
        "еду": "jidˈu",
        "теперь": "tʲipʲˈerʲ",
        "несебр": "nʲisʲˈɛbr",
        "больших": "bʌɭʃˈyx",
        "стоунхендж": "stˈounxʲindʃ",
        "эпидавре": "ɛpʲidˈɑvrʲi",
        "акрополь": "akrˈopʌɭʲ",
    }
    (sentence_phones,) = voice.phonemize(sentence)
    phones = "".join(sentence_phones).replace('"', "").split()
    tokens = sentence.lower().split()
    for i, (word, sound) in enumerate(zip(tokens, phones, strict=True)):
        token = word.rstrip(".,!?")
        if token in overrides:
            phones[i] = overrides[token] + word[len(token):]
    return voice.phonemes_to_ids(list(" ".join(phones)))


def render(voice, paragraphs, day, speed):
    rate = voice.config.sample_rate
    space_id = voice.config.phoneme_id_map[" "][0]
    slow = speed == "slow"
    config = SynthesisConfig(length_scale=1.44 if slow else 1.0, noise_w_scale=0.15)
    starts = []
    audio = []
    # Encoder and decoder priming in the constant bitrate MP3 stream.
    samples = 1105
    for text in paragraphs:
        for sentence in re.split(r"(?<=[.?!])\s+", text):
            ids = pronounce(voice, sentence)
            wave, durations = voice.phoneme_ids_to_audio(ids, config, include_alignments=True)
            assert durations.sum() == len(wave)
            ends = np.cumsum(durations)
            # Each space contributes a phoneme id and a padding id.
            offsets = [0] + [int(ends[i + 1]) for i, item in enumerate(ids) if item == space_id]
            starts.extend(round((samples + offset) / rate, 3) for offset in offsets)
            pause = int(rate * (0.41 if slow else 0.30))
            audio.extend([wave, np.zeros(pause)])
            samples += len(wave) + pause
    starts[0] = 0
    assert len(starts) == sum(len(p.split()) for p in paragraphs)
    assert all(x < y for x, y in zip(starts, starts[1:]))
    data = np.concatenate(audio)
    pcm = (data / np.abs(data).max() * 30000).astype("<i2").tobytes()
    mp3 = subprocess.run([
        imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-f", "s16le", "-ar", str(rate),
        "-ac", "1", "-i", "pipe:0", "-b:a", "64k", "-f", "mp3", "-id3v2_version", "0", "pipe:1"
    ], input=pcm, stdout=subprocess.PIPE, check=True).stdout
    name = f"demo-{day}-{speed}.mp3"
    (AUDIO / name).write_bytes(mp3)
    return {"url": f"/audio/{name}", "duration": round(len(mp3) / 8000, 3), "starts": starts}


def main():
    AUDIO.mkdir(parents=True, exist_ok=True)
    voice = load_voice()
    readings = (CONTENT / "readings.ts").read_text(encoding="utf8").split("paragraphs: [")[1:]
    recordings = []
    for day, reading in enumerate(readings, 1):
        texts = re.findall(r"\bp\(\s*'([^']+)'", reading)
        tracks = {speed: render(voice, texts, day, speed) for speed in ("native", "slow")}
        print(day, "actual pace", round(tracks["native"]["duration"] / tracks["slow"]["duration"], 3))
        recordings.append(tracks)
    (CONTENT / "recordings.json").write_text(json.dumps(recordings, indent=2) + "\n", encoding="utf8")


if __name__ == "__main__":
    main()
