"""Build the self-contained share page. Optionally package it for TapTap with --zip."""
import argparse
from pathlib import Path
import shutil
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]


def build_page():
    npm = shutil.which("npm.cmd") or shutil.which("npm")
    if not npm:
        raise SystemExit("Node.js with npm is required to build the share page.")
    bundle = subprocess.run(
        [
            npm, "exec", "--yes", "--package=esbuild@0.28.2", "--", "esbuild",
            "game.js", "--bundle", "--format=iife", "--global-name=StellarDrift",
            "--target=chrome64", "--charset=utf8", "--minify", "--legal-comments=none",
        ],
        cwd=ROOT,
        stdout=subprocess.PIPE,
        check=True,
    ).stdout.decode("utf-8").replace("\r\n", "\n")
    template = (ROOT / "tools/page.html").read_text(encoding="utf-8")
    styles = (ROOT / "styles.css").read_text(encoding="utf-8")
    for marker, tag, content in (
        ("/* game styles */", "style", styles),
        ("/* game bundle */", "script", bundle),
    ):
        if template.count(marker) != 1 or f"</{tag}" in content.lower():
            raise ValueError(f"Cannot inline {tag} in the HTML template")
        template = template.replace(marker, content.rstrip("\n"))
    return template.encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--zip", type=Path, dest="archive")
    args = parser.parse_args()
    page = build_page()
    (ROOT / "index.html").write_bytes(page)
    if args.archive:
        entry = ZipInfo("StellarDrift/index.html", (1980, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        with ZipFile(args.archive, "x") as package:
            folder = ZipInfo("StellarDrift/", entry.date_time)
            folder.create_system = 3
            folder.external_attr = (0o40755 << 16) | 0x10
            package.writestr(folder, b"")
            package.writestr(entry, page, compress_type=ZIP_DEFLATED, compresslevel=9)


if __name__ == "__main__":
    main()
