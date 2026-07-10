#!/usr/bin/env python3
import json
import subprocess
from html.parser import HTMLParser
from pathlib import Path


class StrictParser(HTMLParser):
    def error(self, message: str) -> None:
        raise ValueError(message)


public_directory = Path("fixtures/static/public")
expected_endpoint_files = ["healthz", "index.html", "version"]
actual_endpoint_files = sorted(
    path.relative_to(public_directory).as_posix()
    for path in public_directory.rglob("*")
    if path.is_file()
)
if actual_endpoint_files != expected_endpoint_files:
    raise SystemExit(
        "static endpoint files are invalid: "
        f"expected {expected_endpoint_files}, got {actual_endpoint_files}"
    )

index = public_directory / "index.html"
text = index.read_text(encoding="utf-8")
parser = StrictParser()
parser.feed(text)
parser.close()

required = ("minato-static-fixture", 'data-version="static-v1"')
missing = [value for value in required if value not in text]
if missing:
    raise SystemExit(f"static fixture is missing: {', '.join(missing)}")

print("static index is valid")

health = json.loads((public_directory / "healthz").read_text(encoding="utf-8"))
version = json.loads((public_directory / "version").read_text(encoding="utf-8"))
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
expected_environment = [
    {"name": "BP_WEB_SERVER", "value": "nginx"},
    {"name": "BP_WEB_SERVER_ROOT", "value": "public"},
]
if build_environment != expected_environment:
    raise SystemExit("static Buildpacks environment is invalid")

if Path("fixtures/static/Staticfile").read_text(encoding="utf-8").strip() != "root: public":
    raise SystemExit("Staticfile root is invalid")

print("static endpoints and Buildpacks configuration are valid")
