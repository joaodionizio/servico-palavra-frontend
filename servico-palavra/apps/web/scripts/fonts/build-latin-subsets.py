"""Gera subconjuntos latinos locais, mantendo os arquivos completos como fallback.

Requer fonttools e brotli no ambiente de preparação. As fontes derivadas
recebem nomes próprios para respeitar os nomes reservados das originais.
"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

directory = Path(__file__).resolve().parents[2] / "public" / "fonts"
ranges = [(0x0000, 0x024F), (0x0300, 0x036F), (0x1E00, 0x1EFF),
          (0x2000, 0x206F), (0x20A0, 0x20CF), (0x2100, 0x214F),
          (0x2190, 0x21FF), (0x2200, 0x27FF), (0x2B00, 0x2BFF), (0xFB00, 0xFB06)]
unicodes = {code for start, end in ranges for code in range(start, end + 1)}
for family in ("inter", "lora"):
    for weight in (400, 700):
        font = TTFont(directory / f"{family}-{weight}.woff2", recalcTimestamp=False)
        options = subset.Options()
        options.layout_features = ["*"]
        options.name_IDs = ["*"]
        options.name_languages = ["*"]
        options.name_legacy = True
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=unicodes)
        subsetter.subset(font)
        name = f"SP {family.title()} Latin"
        style = "Regular" if weight == 400 else "Bold"
        names = font["name"]
        replacements = {1: name, 2: style, 3: f"{name} {style}",
                        4: f"{name} {style}", 6: f"SP{family.title()}Latin-{style}",
                        16: name, 17: style, 21: name, 22: style}
        for record in list(names.names):
            if record.nameID in replacements:
                names.setName(replacements[record.nameID], record.nameID,
                              record.platformID, record.platEncID, record.langID)
        font.flavor = "woff2"
        font.save(directory / f"sp-{family}-latin-{weight}.woff2")
