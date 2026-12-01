"""Activate #29A from three original Freesound downloads in the audio workspace."""

import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave

import soundfile


TRACKS = (
    (790954, "Outside The Box", "outside-the-box-hiphop-instrumental", 60.043),
    (786562, "Benjamin", "benjamin-hiphop-instrumental", 57.065),
    (786574, "Epidemic", "epidemic-hiphop-music", 57.065),
)
KEY = "hub-playlist"
SAMPLE_RATE = 32_000
GAP_SECONDS = 3
ROOT = Path(__file__).resolve().parents[2]


def run(*command):
    return subprocess.run([str(value) for value in command], check=True, capture_output=True)


def ffmpeg(*arguments):
    return run("ffmpeg", "-nostdin", "-hide_banner", *arguments)


def probe(path):
    data = json.loads(run("ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path).stdout)
    return data["streams"][0], data["format"]


def measure(path):
    result = ffmpeg("-i", path, "-af", "loudnorm=print_format=json", "-f", "null", "-").stderr.decode()
    return json.loads(result[result.rfind("{"):result.rfind("}") + 1])


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def render(workspace, temporary):
    originals = workspace / "originals" / KEY
    inputs = []
    missing = []
    for recording, title, slug, seconds in TRACKS:
        path = originals / f"{recording}__kontraamusic__{slug}.mp3"
        landing = f"https://freesound.org/people/kontraamusic/sounds/{recording}/"
        if not path.is_file():
            missing.append(f"{title}: {landing}download/{path.name} → {path}")
            continue
        stream, container = probe(path)
        if (stream["codec_name"] != "mp3" or stream["channels"] != 2
                or stream["sample_rate"] != "44100" or abs(float(container["duration"]) - seconds) > .08
                or abs(int(container["bit_rate"]) - 192_000) > 3000):
            raise SystemExit(f"{path} does not match the original Freesound metadata.")
        ffmpeg("-v", "error", "-xerror", "-i", path, "-f", "null", "-")
        loudness = measure(path)
        inputs.append((path, float(loudness["input_i"]), float(loudness["input_tp"]), {
            "title": title, "creator": "kontraamusic", "freesound_id": recording,
            "source_url": landing, "license": "https://creativecommons.org/publicdomain/zero/1.0/",
            "original": str(path.relative_to(workspace)), "sha256": digest(path), "bytes": path.stat().st_size,
        }))
    if missing:
        raise SystemExit("Original Freesound downloads required:\n" + "\n".join(missing))

    # Use linear gain only. If a track has a large peak-to-loudness ratio,
    # lower the common target for all three tracks instead of limiting one track.
    # Leave headroom for true-peak overshoot in the compressed exports.
    target = min(-18.0, -5.0 - max(peak - loudness for _, loudness, peak, _ in inputs))
    master = temporary / f"{KEY}.wav"
    frames = 0
    gap_frames = GAP_SECONDS * SAMPLE_RATE
    with wave.open(str(master), "wb") as output:
        output.setparams((2, 2, SAMPLE_RATE, 0, "NONE", "not compressed"))
        for index, (path, loudness, _, record) in enumerate(inputs):
            normalized = temporary / f"{index}.wav"
            gain = target - loudness
            ffmpeg("-v", "error", "-i", path, "-af", f"volume={gain:.3f}dB", "-ar", SAMPLE_RATE,
                   "-c:a", "pcm_s16le", normalized)
            with wave.open(str(normalized), "rb") as track:
                size = track.getnframes()
                record.update(start_frame=frames, end_frame_exclusive=frames + size, gain_db=round(gain, 3))
                output.writeframesraw(track.readframes(size))
            output.writeframesraw(bytes(gap_frames * 4))
            frames += size + gap_frames

    aac = temporary / f"{KEY}.m4a"
    ogg = temporary / f"{KEY}.ogg"
    ffmpeg("-v", "error", "-i", master, "-c:a", "aac", "-b:a", "46k", "-movflags", "+faststart", aac)
    with soundfile.SoundFile(master) as source, soundfile.SoundFile(
            ogg, "w", SAMPLE_RATE, 2, format="OGG", subtype="VORBIS", compression_level=.98) as out:
        for block in source.blocks(blocksize=8192):
            out.write(block)
    asset = {"seconds": frames / SAMPLE_RATE, "channels": 2, "files": {}}
    export_peaks = {}
    for codec, path in (("m4a", aac), ("ogg", ogg)):
        ffmpeg("-v", "error", "-xerror", "-i", path, "-f", "null", "-")
        stream, container = probe(path)
        duration = float(container["duration"])
        peak = float(measure(path)["input_tp"])
        if stream["channels"] != 2 or abs(duration - asset["seconds"]) > .05 or peak > -1:
            raise SystemExit(f"{codec} export failed validation: {stream['channels']} channels, "
                             f"{duration:.3f}s (expected {asset['seconds']:.3f}s), {peak:.2f} dBTP.")
        asset["files"][codec] = {"url": f"/audio/production/{path.name}", "bytes": path.stat().st_size, "sha256": digest(path)}
        export_peaks[codec] = peak
    return asset, {"status": "active", "gap_seconds": GAP_SECONDS, "sample_rate": SAMPLE_RATE,
                   "gain_multiplier": .75, "target_lufs": target, "export_true_peaks_dbtp": export_peaks,
                   "tracks": [item[3] for item in inputs]}


def install(workspace, temporary, asset, playlist):
    registry = ROOT / "client/src/production-audio-data.json"
    production = ROOT / "client/public/audio/production"
    manifest = workspace / "production-manifest.json"
    documents = {path: json.loads(path.read_text()) for path in (registry, manifest)}
    for path, data in documents.items():
        data["assets"][KEY] = asset
        data["events"]["29A"].update(assets=[KEY], mode="stream_loop")
        if not any("menu-music" in item["assets"] for item in data["events"].values()):
            data["assets"].pop("menu-music", None)
        if path == manifest:
            data["hub_playlist"] = playlist
    keep_old = "menu-music" in documents[registry]["assets"]
    remaining = sum(path.stat().st_size for path in production.iterdir()
                    if path.stem != KEY and (keep_old or path.stem != "menu-music"))
    total = remaining + sum(file["bytes"] for file in asset["files"].values())
    if total > 13_630_000:
        raise SystemExit(f"Exports would raise the compressed audio footprint to {total:,} bytes. No assets were installed.")
    for codec in asset["files"]:
        filename = f"{KEY}.{codec}"
        for folder in (production, workspace / "preview/audio"):
            shutil.copyfile(temporary / filename, folder / filename)
        if not keep_old:
            (production / f"menu-music.{codec}").unlink(missing_ok=True)
    for path, data in documents.items():
        path.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False) + "\n")
    preview = workspace / "preview/index.html"
    text = preview.read_text()
    begin, end = "<!-- hub-playlist:start -->", "<!-- hub-playlist:end -->"
    section = (f"{begin}<section><h2>29A · Airport Hub music</h2><p>Outside The Box, Benjamin, Epidemic."
               f" Three seconds between tracks.</p><audio controls preload=\"none\">"
               f"<source src=\"audio/{KEY}.m4a\" type=\"audio/mp4\">"
               f"<source src=\"audio/{KEY}.ogg\" type=\"audio/ogg\"></audio></section>{end}")
    if begin in text:
        preview.write_text(text[:text.index(begin)] + section + text[text.index(end) + len(end):])
    else:
        preview.write_text(text.replace("<section>", section + "<section>", 1))
    print(f"Installed {asset['seconds']:.3f} s hub playlist. Total compressed audio: {total:,} bytes.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: prepare-hub-playlist.py <approved-audio-upgrade folder>")
    workspace = Path(sys.argv[1]).expanduser().resolve()
    with tempfile.TemporaryDirectory() as directory:
        temporary = Path(directory)
        asset, playlist = render(workspace, temporary)
        install(workspace, temporary, asset, playlist)
