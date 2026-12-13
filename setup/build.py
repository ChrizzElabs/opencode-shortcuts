"""Build the branded x64 setup with the existing Inno Setup compiler."""
import json
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw


root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / "package-files.json").read_bytes())
version = json.loads((root / "package.json").read_bytes())["version"]
hashes = {entry["path"]: entry["sha256"] for entry in manifest["files"]}

image = Image.new("RGBA", (256, 256))
draw = ImageDraw.Draw(image)
draw.rounded_rectangle((10, 10, 246, 246), radius=52, fill="#392176")
draw.rounded_rectangle((43, 61, 212, 195), radius=20, fill="#1e153e")
for y, end in ((92, 155), (126, 128), (160, 145)):
    draw.rounded_rectangle((63, y, end, y + 13), radius=6, fill="#f3eefe")
draw.line([(159, 144), (176, 161), (203, 121)], fill="#66efcd", width=16, joint="curve")
image.save(root / "setup/quick-instructions.ico", sizes=[(i, i) for i in (16, 24, 32, 48, 64, 128, 256)])

compiler = Path(sys.argv[1]).resolve(strict=True)
subprocess.run([str(compiler), f"/DRelease={version}", f"/DPackageSHA={hashes['package.json']}",
                f"/DBundleSHA={hashes['dist/gui-experimental.cjs']}", f"/DLicenseSHA={hashes['LICENSE']}",
                str(root / "setup/Quick-Instructions.iss")], check=True)
