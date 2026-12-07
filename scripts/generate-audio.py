import asyncio
import json
import math
import sys
import time
from pathlib import Path

import edge_tts
import lameenc
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
PACK_DIR = ROOT / "content" / "egypt"
AUDIO_DIR = PACK_DIR / "audio"
SFX_DIR = AUDIO_DIR / "sfx"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)
SFX_DIR.mkdir(parents=True, exist_ok=True)

VOICE = "ar-EG-SalmaNeural"

# Light/targeted Tashkeel for natural Egyptian Arabic pronunciation (no heavy classical endings)
GOVERNORATE_TTS_NAMES = {
    "EG-01": "مُحافَظَة الإسكَندَرِيّة",
    "EG-02": "مُحافَظَة البِحيرة",
    "EG-03": "مُحافَظَة كَفر الشِّيخ",
    "EG-04": "مُحافَظَة الغَربِيّة",
    "EG-05": "مُحافَظَة الدَّقَهلِيّة",
    "EG-06": "مُحافَظَة دُمياط",
    "EG-07": "مُحافَظَة الشَّرقِيّة",
    "EG-08": "مُحافَظَة المِنُوفِيّة",
    "EG-09": "مُحافَظَة بُور سَعيد",
    "EG-10": "مُحافَظَة الإسماعِيلِيّة",
    "EG-11": "مُحافَظَة السُّوَيْس",
    "EG-12": "مُحافَظَة شَمال سِيناء",
    "EG-13": "مُحافَظَة جَنوب سِيناء",
    "EG-14": "مُحافَظَة القاهِرَة",
    "EG-15": "مُحافَظَة الجِيزة",
    "EG-16": "مُحافَظَة القَليُوبِيّة",
    "EG-17": "مُحافَظَة الفَيُّوم",
    "EG-18": "مُحافَظَة بَني سُوَيْف",
    "EG-19": "مُحافَظَة المِنيا",
    "EG-20": "مُحافَظَة أَسيوط",
    "EG-21": "مُحافَظَة سُوهاج",
    "EG-22": "مُحافَظَة قِنا",
    "EG-23": "مُحافَظَة الأُقصُر",
    "EG-24": "مُحافَظَة أَسوان",
    "EG-25": "مُحافَظَة مَطروح",
    "EG-26": "مُحافَظَة الوادي الجَديد",
    "EG-27": "مُحافَظَة البَحر الأَحمَر",
}

VOICE_CLIPS = [
    ("sfx/praise-1.mp3", "بْرافو!"),
    ("sfx/praise-2.mp3", "مُمتاز!"),
    ("sfx/praise-3.mp3", "أَحسَنت!"),
    ("sfx/praise-4.mp3", "رائِع!"),
    ("sfx/retry.mp3", "حاوِل تاني"),
]


async def synth_tts_with_retry(text: str, out_path: Path, max_retries: int = 5) -> None:
    if out_path.exists() and out_path.stat().st_size > 1000:
        print(f"[skip] {out_path.relative_to(PACK_DIR)} ({out_path.stat().st_size:,} bytes)")
        return

    last_err: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            communicate = edge_tts.Communicate(text, VOICE, rate="-4%")
            await communicate.save(str(out_path))
            size = out_path.stat().st_size if out_path.exists() else 0
            if size < 1000:
                raise RuntimeError(f"Generated file too small ({size} bytes)")
            print(f"[ok] {out_path.relative_to(PACK_DIR)} ({size:,} bytes)")
            return
        except Exception as exc:
            last_err = exc
            wait_s = min(2 ** attempt, 20)
            print(f"[retry {attempt}/{max_retries}] {out_path.name}: {exc} -> waiting {wait_s}s")
            await asyncio.sleep(wait_s)
    raise RuntimeError(f"Failed TTS for {out_path}: {last_err}")


def encode_pcm_to_mp3(samples: np.ndarray, sample_rate: int, out_path: Path, bitrate: int = 64) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype(np.int16).tobytes()

    encoder = lameenc.Encoder()
    encoder.set_bit_rate(bitrate)
    encoder.set_in_sample_rate(sample_rate)
    encoder.set_channels(1)
    encoder.set_quality(2)

    mp3_bytes = encoder.encode(pcm16) + encoder.flush()
    out_path.write_bytes(mp3_bytes)
    size = out_path.stat().st_size
    if size <= 200:
        raise RuntimeError(f"SFX file too small: {out_path} ({size} bytes)")
    print(f"[sfx] {out_path.relative_to(PACK_DIR)} ({size:,} bytes)")


def tone(freq: float, duration: float, sr: int = 24000, amp: float = 0.45, harmonic: float = 0.22) -> np.ndarray:
    t = np.linspace(0, duration, int(sr * duration), endpoint=False)
    wave = np.sin(2 * math.pi * freq * t) + harmonic * np.sin(2 * math.pi * (freq * 2) * t)
    attack = max(1, int(sr * 0.008))
    decay = np.exp(-5.0 * t / duration)
    env = np.ones_like(t)
    env[:attack] = np.linspace(0.0, 1.0, attack)
    env *= decay
    return (amp * wave * env).astype(np.float32)


def generate_sfx() -> None:
    sr = 24000

    # snap.mp3: crisp wooden marimba double-pop (C5 -> G5)
    snap = np.concatenate([
        tone(523.25, 0.09, sr, amp=0.5, harmonic=0.18),
        tone(783.99, 0.16, sr, amp=0.55, harmonic=0.15),
    ])
    encode_pcm_to_mp3(snap, sr, SFX_DIR / "snap.mp3")

    # wrong.mp3: gentle soft low boop (no harsh buzzer)
    wrong = np.concatenate([
        tone(260.0, 0.12, sr, amp=0.35, harmonic=0.05),
        tone(196.0, 0.22, sr, amp=0.32, harmonic=0.05),
    ])
    encode_pcm_to_mp3(wrong, sr, SFX_DIR / "wrong.mp3")

    # win.mp3: cheerful ascending major arpeggio (C5 - E5 - G5 - C6)
    win = np.concatenate([
        tone(523.25, 0.11, sr, amp=0.45, harmonic=0.2),
        tone(659.25, 0.11, sr, amp=0.45, harmonic=0.2),
        tone(783.99, 0.12, sr, amp=0.48, harmonic=0.2),
        tone(1046.50, 0.36, sr, amp=0.52, harmonic=0.22),
    ])
    encode_pcm_to_mp3(win, sr, SFX_DIR / "win.mp3")

    # hint.mp3: bright friendly bell chime (E5 -> B5)
    hint = np.concatenate([
        tone(659.25, 0.11, sr, amp=0.38, harmonic=0.15),
        tone(987.77, 0.24, sr, amp=0.42, harmonic=0.12),
    ])
    encode_pcm_to_mp3(hint, sr, SFX_DIR / "hint.mp3")

    # click.mp3: subtle short soft tap
    click = tone(620.0, 0.045, sr, amp=0.28, harmonic=0.1)
    encode_pcm_to_mp3(click, sr, SFX_DIR / "click.mp3")


async def main() -> int:
    data_path = PACK_DIR / "data.json"
    if not data_path.exists():
        print("[error] content/egypt/data.json must exist before generating fact voiceovers.", file=sys.stderr)
        return 1

    with open(data_path, "r", encoding="utf-8") as f:
        dataset = json.load(f)

    # 1. Synthesize SFX MP3s locally
    generate_sfx()

    # 2. Generate sequential Arabic TTS clips (names, explorer facts, praise/retry)
    tasks: list[tuple[str, Path]] = []
    for gov in dataset["governorates"]:
        gid = gov["id"]
        tts_name = GOVERNORATE_TTS_NAMES.get(gid, f"محافظة {gov['name_ar']}")
        tasks.append((tts_name, PACK_DIR / gov["audio_file"]))

        explorer = next((c for c in gov["knowledge_cards"] if c["level_id"] == "explorer"), None)
        if explorer and explorer.get("audio_file"):
            tasks.append((explorer["summary"], PACK_DIR / explorer["audio_file"]))

    for rel_path, text in VOICE_CLIPS:
        tasks.append((text, AUDIO_DIR / rel_path))

    print(f"\nGenerating {len(tasks)} Arabic TTS clips with {VOICE} sequentially...")
    for text, out_path in tasks:
        await synth_tts_with_retry(text, out_path)
        await asyncio.sleep(0.25)

    print("\n[PASS] All audio assets generated and verified (>1KB).")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
