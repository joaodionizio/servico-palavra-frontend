"""Prepara fontes locais de autenticação com fallback para os conjuntos completos.

Requer fonttools e brotli no ambiente de preparação. Os nomes derivados são
reservados a esta composição e mantêm os avisos OFL de public/fonts.
"""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

web = Path(__file__).resolve().parents[2]
out = web / "public" / "auth-assets" / "fonts"
out.mkdir(parents=True, exist_ok=True)
# A interface aceita qualquer texto digitado. Caracteres fora deste conjunto
# continuam disponíveis nas fontes latinas completas e no fallback do sistema.
body = set(range(0x20, 0x7f)) | set(range(0xa0, 0x100))
body |= {0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026,
         0x20ac, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0xfffd}
# Lora é usada somente na composição editorial de texto fixo desta jornada.
editorial = """Sentinelas da Manhã SERVIÇO Serviço da Palavra
Acompanhe formações, favoritos, progresso e sua caminhada espiritual em um só lugar.
Crie sua conta para acompanhar formações, favoritos, progresso e plano bíblico.
Sua caminhada de formação bíblica e espiritual em um só lugar.
“ Tua palavra é lâmpada para os meus pés e luz para o meu caminho. ”
“ Ignorar as Escrituras é ignorar Cristo. ” — São Jerônimo"""
display = {ord(c) for c in editorial} | {0x20, 0xa0}
# O menu usa ‹ e ›. A família editorial da aplicação também recebe texto dinâmico.
for family, codes, prefix, weights in (
    ("inter", body, "auth", (400, 700)),
    ("lora", display, "auth", (400, 700)),
    ("inter", body | {0x2039, 0x203a}, "app", (700,)),
    ("lora", body, "app", (700,)),
):
    for weight in weights:
        font = TTFont(web / "public" / "fonts" / f"sp-{family}-latin-{weight}.woff2", recalcTimestamp=False)
        options = subset.Options()
        options.layout_features = ["kern", "liga", "clig", "ccmp", "locl", "mark", "mkmk"]
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14, 16, 17]
        options.name_languages = [0x409]
        options.name_legacy = True
        sub = subset.Subsetter(options=options)
        sub.populate(unicodes=codes)
        sub.subset(font)
        name = f"SP {prefix.title()} {family.title()}"
        style = "Regular" if weight == 400 else "Bold"
        names = {1: name, 2: style, 3: f"{name} {style}", 4: f"{name} {style}",
                 6: f"SP{prefix.title()}{family.title()}-{style}", 16: name, 17: style, 21: name, 22: style}
        for record in list(font["name"].names):
            if record.nameID in names:
                font["name"].setName(names[record.nameID], record.nameID, record.platformID,
                                     record.platEncID, record.langID)
        font.flavor = "woff2"
        buffer = BytesIO()
        font.save(buffer)
        data = buffer.getvalue()
        filename = f"{prefix}-{family}-{weight}-{sha256(data).hexdigest()[:12]}.woff2"
        if not (out / filename).exists():
            (out / filename).write_bytes(data)
        print(filename, len(data))
