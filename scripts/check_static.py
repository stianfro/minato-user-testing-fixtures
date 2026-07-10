#!/usr/bin/env python3
import json
import subprocess
from html.parser import HTMLParser
from pathlib import Path


class StrictParser(HTMLParser):
    def error(self, message: str) -> None:
        raise ValueError(message)


index = Path("fixtures/static/public/index.html")
text = index.read_text(encoding="utf-8")
parser = StrictParser()
parser.feed(text)
parser.close()

required = ("minato-static-fixture", 'data-version="static-v1"')
missing = [value for value in required if value not in text]
if missing:
    raise SystemExit(f"static fixture is missing: {', '.join(missing)}")

print("static index is valid")

health = json.loads(Path("fixtures/static/public/healthz").read_text(encoding="utf-8"))
version = json.loads(Path("fixtures/static/public/version").read_text(encoding="utf-8"))
if health != {"status": "ok"}:
    raise SystemExit("static health response is invalid")
if version != {"runtime": "static", "version": "static-v1"}:
    raise SystemExit("static version response is invalid")

descriptor_result = subprocess.run(
    [
        "yq",
        "--input-format=toml",
        "--output-format=json",
        "eval",
        ".",
        "fixtures/static/project.toml",
    ],
    check=True,
    capture_output=True,
    text=True,
)
descriptor = json.loads(descriptor_result.stdout)
build_environment = descriptor["io"]["buildpacks"]["build"]["env"]
actual_environment = {item["name"]: item["value"] for item in build_environment}
expected_environment = {
    "BP_WEB_SERVER": "nginx",
    "BP_WEB_SERVER_ROOT": "public",
}
if actual_environment != expected_environment:
    raise SystemExit("static Buildpacks environment is invalid")

if Path("fixtures/static/Staticfile").read_text(encoding="utf-8").strip() != "root: public":
    raise SystemExit("Staticfile root is invalid")

print("static endpoints and Buildpacks configuration are valid")
