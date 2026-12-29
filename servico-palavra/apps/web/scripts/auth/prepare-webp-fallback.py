"""Gera o WebP móvel de reserva a partir da fotografia original aprovada."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys

from PIL import Image, ImageOps

if len(sys.argv) != 2:
    raise SystemExit("Uso: python3 scripts/auth/prepare-webp-fallback.py fotografia.jpeg")

original = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB")
if original.size != (1200, 1600):
    raise SystemExit("A fotografia aprovada deve ter 1200 × 1600 pixels.")

output = Path(__file__).resolve().parents[2] / "public" / "auth-assets"
for width in (640, 768):
    image = original.resize((width, round(width * 4 / 3)), Image.Resampling.LANCZOS)
    buffer = BytesIO()
    image.save(buffer, "WEBP", quality=68, method=6)
    data = buffer.getvalue()
    name = f"sentinelas-{width}-{sha256(data).hexdigest()[:12]}.webp"
    (output / name).write_bytes(data)
    print(name)
