"""Publish a verified, signed APK to the Linux release directory used by StudyPulse."""

import argparse
import fcntl
import hashlib
import json
import os
import re
import shutil
import tempfile
from pathlib import Path


def sha256(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def publish(apk, directory, version, version_code):
    releases = directory / "releases"
    releases.mkdir(parents=True, exist_ok=True)
    target = releases / f"StudyPulse-{version}.apk"
    latest = directory / "latest.json"
    with (directory / ".publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if latest.exists():
            previous = json.loads(latest.read_text(encoding="utf-8"))
            if version_code < previous["versionCode"] or (
                version_code == previous["versionCode"] and version != previous["version"]
            ):
                raise SystemExit("The Android version code must increase with each release.")

        with tempfile.TemporaryDirectory(dir=directory) as work:
            staged = Path(work) / "release.apk"
            shutil.copyfile(apk, staged)
            digest = sha256(staged)
            if target.exists():
                if sha256(target) != digest:
                    raise SystemExit("This version already has a different APK. Bump the Android version.")
            else:
                staged.chmod(0o644)
                os.replace(staged, target)

            release = {
                "version": version,
                "versionCode": version_code,
                "bytes": target.stat().st_size,
                "sha256": digest,
            }
            manifest = Path(work) / "latest.json"
            manifest.write_text(json.dumps(release) + "\n", encoding="utf-8")
            manifest.chmod(0o644)
            os.replace(manifest, latest)
    print(json.dumps(release))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", type=Path, help="Signed APK matching mobile/app.json")
    parser.add_argument("directory", type=Path, help="Android release directory served by Nginx")
    args = parser.parse_args()
    config = json.loads(Path(__file__).with_name("app.json").read_text(encoding="utf-8"))["expo"]
    version, version_code = config["version"], config["android"]["versionCode"]
    if not re.fullmatch(r"\d{1,4}\.\d{1,4}\.\d{1,4}", version) or type(version_code) is not int or version_code < 1:
        raise SystemExit("Invalid Android version in mobile/app.json.")
    publish(args.apk, args.directory, version, version_code)
