"""Prepara fotos integrais e emblema locais. Requer Pillow com suporte a AVIF.

Uso: python3 scripts/auth/prepare-images.py /caminho/fotografia.jpeg
"""
from pathlib import Path
from hashlib import sha256
from io import BytesIO
import sys
from PIL import Image, ImageOps

root = Path(__file__).resolve().parents[2]
output = root / "public" / "auth-assets"
output.mkdir(parents=True, exist_ok=True)

def save(image, name, fmt, **options):
    buffer = BytesIO()
    image.save(buffer, fmt, **options)
    data = buffer.getvalue()
    filename = f"{name}-{sha256(data).hexdigest()[:12]}.{fmt.lower()}"
    (output / filename).write_bytes(data)
    print(filename, len(data))

photo = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB")
qualities = {480: 62, 768: 51, 832: 49, 960: 46, 1200: 62}
for width, quality in qualities.items():
    image = photo.resize((width, round(photo.height * width / photo.width)), Image.Resampling.LANCZOS)
    save(image, f"sentinelas-{width}", "AVIF", quality=quality, speed=3 if width in (768, 832, 960) else 0)
    save(image, f"sentinelas-{width}", "WEBP", quality=80, method=6)
logo = Image.open(root / "public" / "sentinelas-da-manha.png").convert("RGBA")
logo.thumbnail((240, 240), Image.Resampling.LANCZOS)
save(logo, "emblema", "WEBP", quality=88, method=6, alpha_quality=100)
