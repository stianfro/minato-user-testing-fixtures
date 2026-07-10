#!/usr/bin/env python3
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TEXT_SUFFIXES = {
    "",
    ".cs",
    ".csproj",
    ".go",
    ".html",
    ".java",
    ".js",
    ".json",
    ".md",
    ".mod",
    ".py",
    ".sh",
    ".toml",
    ".txt",
    ".xml",
    ".yaml",
    ".yml",
}
EXPECTED_CONTEXTS = (
    "primary-probe",
    "fixtures/auto",
    "fixtures/node",
    "fixtures/python",
    "fixtures/go",
    "fixtures/java",
    "fixtures/dotnet",
    "fixtures/static",
    "monorepo/services/web",
    "failures/compile",
    "failures/no-detect",
    "failures/noisy",
)


def repository_files():
    for path in ROOT.rglob("*"):
        if not path.is_file():
            continue
        if any(part in {".git", ".cache", "node_modules", "target", "bin", "obj", "__pycache__"} for part in path.parts):
            continue
        yield path


def validate_text() -> None:
    failures: list[str] = []
    for path in repository_files():
        if path.suffix not in TEXT_SUFFIXES and path.name not in {"Dockerfile", "Procfile", "Staticfile", "justfile"}:
            continue
        text = path.read_text(encoding="utf-8")
        relative = path.relative_to(ROOT)
        if "\r" in text:
            failures.append(f"{relative}: contains CR characters")
        if "\u2014" in text:
            failures.append(f"{relative}: contains an em dash")
        if text.endswith("\n\n"):
            failures.append(f"{relative}: extra blank line at end of file")
        for line_number, line in enumerate(text.splitlines(), start=1):
            if line.rstrip() != line:
                failures.append(f"{relative}:{line_number}: trailing whitespace")
            if "\t" in line and path.suffix != ".go" and path.name not in {"Makefile"}:
                failures.append(f"{relative}:{line_number}: tab character")
    if failures:
        raise SystemExit("\n".join(failures))


def validate_formats() -> None:
    for path in repository_files():
        if path.suffix == ".json":
            json.loads(path.read_text(encoding="utf-8"))
        elif path.suffix in {".xml", ".csproj"} or path.name == "pom.xml":
            ET.parse(path)


def validate_layout() -> None:
    missing = [context for context in EXPECTED_CONTEXTS if not (ROOT / context).is_dir()]
    if missing:
        raise SystemExit(f"missing fixture contexts: {', '.join(missing)}")

    compile_source = (ROOT / "failures/compile/main.go").read_text(encoding="utf-8")
    if "intentionalCompileFailure" not in compile_source:
        raise SystemExit("compile failure sentinel is missing")

    detection_files = sorted(path.name for path in (ROOT / "failures/no-detect").iterdir())
    if detection_files != ["README.txt"]:
        raise SystemExit("detection fixture must contain only README.txt")

    noisy_source = (ROOT / "failures/noisy/emit.js").read_text(encoding="utf-8")
    if not re.search(r"const LINE_COUNT = 240;", noisy_source):
        raise SystemExit("noisy fixture must remain bounded at 240 lines")

    server_source = (ROOT / "primary-probe/src/server.js").read_text(encoding="utf-8")
    for forbidden in ("Object.entries(process.env)", "JSON.stringify(process.env)", "req.rawHeaders"):
        if forbidden in server_source:
            raise SystemExit(f"primary server contains unsafe reflection pattern: {forbidden}")

    dockerfile = (ROOT / "primary-probe/Dockerfile").read_text(encoding="utf-8")
    for required in (
        "FROM node:22-alpine@sha256:",
        "ARG FIXTURE_VERSION",
        "npm ci --omit=dev --ignore-scripts",
        "USER node",
    ):
        if required not in dockerfile:
            raise SystemExit(f"primary Dockerfile is missing: {required}")

    static_project = (ROOT / "fixtures/static/project.toml").read_text(encoding="utf-8")
    for required in ('[_]', 'schema-version = "0.2"', '[[io.buildpacks.build.env]]'):
        if required not in static_project:
            raise SystemExit(f"static project.toml is missing: {required}")


def main() -> None:
    validate_layout()
    validate_formats()
    validate_text()
    print("repository validation passed")


if __name__ == "__main__":
    main()
