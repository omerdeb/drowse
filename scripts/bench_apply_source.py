#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Put this checkout's tab unloader into a packaged build and print its memory prefs.

Lets the benchmark measure JS and pref changes without a full Gecko build. The
native Services.zen helpers stay the packaged ones; the unloader falls back to JS
for any that are missing. Prints JSON: {"pref.name": value}.
"""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

import yaml

ROOT = Path(__file__).resolve().parents[1]
MODULE = "modules/zen/ZenLiteTabUnloader.sys.mjs"
PLATFORM = "XP_WIN" if sys.platform == "win32" else "XP_LINUX"


def replace_module(omni: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        # Python's zipfile can't open Mozilla's optimized jar layout; these unpack it and
        # exit 1 or 2 for the warning.
        command = (
            ["unzip", "-q", "-o", str(omni), "-d", tmp]
            if shutil.which("unzip")
            else ["7z", "x", "-y", "-tzip", f"-o{tmp}", str(omni)]
        )
        result = subprocess.run(command, capture_output=True, text=True)
        target = Path(tmp) / MODULE
        if result.returncode > 2 or not target.is_file():
            raise SystemExit(f"could not unpack {MODULE} from {omni}: {result.stdout[-800:]}{result.stderr[-800:]}")
        shutil.copyfile(ROOT / "src/zen/tabs/ZenLiteTabUnloader.sys.mjs", target)
        with zipfile.ZipFile(omni, "w", zipfile.ZIP_STORED) as jar:
            for path in sorted(Path(tmp).rglob("*")):
                if path.is_file():
                    jar.write(path, path.relative_to(tmp).as_posix())


def memory_prefs() -> dict:
    entries = yaml.safe_load((ROOT / "prefs/zen/zen-lite-memory.yaml").read_text(encoding="utf-8"))
    return {
        e["name"]: e["value"]
        for e in entries
        if ("condition" not in e or PLATFORM in e["condition"]) and not e["name"].startswith("app.update.")
    }


if __name__ == "__main__":
    replace_module(Path(sys.argv[1]) / "browser" / "omni.ja")
    print(json.dumps(memory_prefs()))
