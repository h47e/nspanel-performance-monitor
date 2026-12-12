#!/usr/bin/env python3

from pathlib import Path
import hashlib
import subprocess

root = Path(__file__).resolve().parent

modules = [
    "00-i18n.js",
    "01-core.js",
    "02-history-tests.js",
    "03-archive.js",
    "04-rtt.js",
    "05-panels.js",
    "06-statistics.js",
    "07-init-profiler.js",
    "08-init-benchmark.js",
    "09-benchmark-archive.js",
    "10-navigation.js",
    "11-language.js",
    "12-layout.js",
    "13-overview.js",
]

parts = []

for name in modules:
    path = root / "src" / name
    content = path.read_text(encoding="utf-8")

    parts.append(
        f"// Module: {name}\n\n{content.strip()}"
    )

bundle = (
    "// NSPanel Performance Monitor 1.8.1 RC3\n"
    "// Generated file. Edit src/ instead.\n\n"
    + "\n\n".join(parts)
    + "\n"
)

target = root / "dist/nspanel-performance-monitor.js"

target.parent.mkdir(exist_ok=True)

temporary = target.with_name(
    target.stem + ".tmp.js"
)

temporary.write_text(bundle, encoding="utf-8")

subprocess.run(
    ["node", "--check", str(temporary)],
    check=True
)

temporary.replace(target)

sha = hashlib.sha256(
    target.read_bytes()
).hexdigest()

print("Build successful")
print("File:", target.name)
print("Modules:", len(modules))
print("Lines:", len(bundle.splitlines()))
print("Bytes:", len(target.read_bytes()))
print("SHA256:", sha)
