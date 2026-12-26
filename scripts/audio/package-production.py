"""Install only verified compressed Phase 05B exports and generate the client registry."""
import hashlib
import json
from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parents[2]
manifest = Path(sys.argv[1]).resolve()
data = json.loads(manifest.read_text())
timing = json.loads((manifest.parent / data["narration"]["timing"]).resolve().read_text())
assert len(data["events"]) == 75 and len(data["assets"]) == 112
assets = {}
files = []
for entry in data["assets"]:
    key = entry["asset_id"]
    assert key.replace("-", "").isalnum() and key not in assets
    exports = {}
    for codec in ("m4a", "ogg"):
        export = entry["formats"][codec]
        source = (manifest.parent / export["relative_path"]).resolve()
        assert source.suffix == "." + codec and source.stat().st_size == export["bytes"]
        assert hashlib.sha256(source.read_bytes()).hexdigest() == export["sha256"]
        assert export["verification"]["complete_decode"] and export["verification"]["true_peak_dbtp"] <= -1
        name = key + "." + codec
        files.append((source, name))
        exports[codec] = {"url": "/audio/production/" + name, "bytes": export["bytes"],
                          "sha256": export["sha256"]}
    assets[key] = {"seconds": entry["duration_seconds"], "channels": entry["channels"], "files": exports}
    if entry["loop"]:
        rate = entry["sample_rate_hz"]
        assets[key]["loop"] = [entry["loop"]["start_frame"] / rate,
                               entry["loop"]["end_frame_exclusive"] / rate]
    if entry["category"] == "Narration":
        assets[key]["narration"] = True

pitch = {"01": .03, "02": .04, "03": .03, "04": .03, "10": .04, "11": .03, "12": .04, "14": .05}
events = {}
for e in data["events"]:
    key = e["id"]
    entries = e["mastered_assets"]
    assert entries and all(asset in assets for asset in entries)
    events[key] = {"assets": entries, "bus": e["bus"], "mode": e["playback"],
                   "pitch": pitch.get(key, 0), "cooldown": .075 if key in ("01", "02", "12") else 3 if key=="06" else 2 if key=="22D" else .12,
                   "priority": 100 if key=="45" else 80 if key in ("06", "20C", "22D") else 60 if key in ("03", "04", "09", "15", "16", "17", "25", "47") else 40}

stories = {}
for scene in timing["scenes"]:
    event = scene["event_id"]
    assert scene["narration_asset"] in events[event]["assets"]
    score = "m1-score" if scene["story"] == "M1" else "m2-score"
    story = stories.setdefault(scene["story"], {"score": score, "scenes": []})
    story["scenes"].append({"event": event, "start": scene["start_in_story_seconds"],
                            "seconds": scene["recommended_scene_seconds"],
                            "narration": scene["narration_asset"], "narrationOffset": scene["narration_start_in_scene"]})

out = ROOT / "client/public/audio/production"
out.mkdir(parents=True, exist_ok=True)
assert not {p.name for p in out.iterdir()} - {name for _, name in files}, "Unexpected production audio file"
for source, name in files:
    shutil.copyfile(source, out / name)
registry = ROOT / "client/src/production-audio-data.json"
registry.write_text(json.dumps({"assets": assets, "events": events, "stories": stories},
                               separators=(",", ":")) + "\n")
print(f"{len(files)} compressed files, {sum((out / name).stat().st_size for _, name in files):,} bytes")
