#!/usr/bin/env python3
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SKIPPED_DIRECTORIES = {
    ".cache",
    ".git",
    "__pycache__",
    "bin",
    "node_modules",
    "obj",
    "target",
}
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
TEXT_NAMES = {"Dockerfile", "Procfile", "Staticfile", "justfile"}


for path in ROOT.rglob("*"):
    if not path.is_file() or any(part in SKIPPED_DIRECTORIES for part in path.parts):
        continue
    if path.suffix not in TEXT_SUFFIXES and path.name not in TEXT_NAMES:
        continue
    text = path.read_text(encoding="utf-8")
    normalized = text.rstrip("\n") + "\n"
    if text != normalized:
        path.write_text(normalized, encoding="utf-8")
