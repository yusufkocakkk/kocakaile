#!/usr/bin/env python3
"""Koçak Aile Müzesi — veri doğrulama ve statik çıktı üretici.

Girdiler:
  data/family.json   (kişiler, birliktelikler, yerler, güzergâhlar, zaman tüneli, kaynaklar)
  data/stories.json  (hikâye sayfaları)

Çıktılar:
  js/family-data.js  (site için birleşik veri; file:// üzerinden de çalışır)
  data/family.ged    (GEDCOM 5.5.1)
  hayat/*.html       (birey/yer hikâye sayfaları)
  hayat/index.html   (hikâye dizini)
"""
from __future__ import annotations

import html
import json
import os
import re
import shutil
from collections import defaultdict
from pathlib import Path

ROOT = Path(os.environ.get("MUSEUM_ROOT", str(Path(__file__).resolve().parents[1]))).resolve()
FAMILY_PATH = ROOT / "data" / "family.json"
STORIES_PATH = ROOT / "data" / "stories.json"
GED_PATH = ROOT / "data" / "family.ged"
JS_PATH = ROOT / "js" / "family-data.js"
STORY_DIR = ROOT / "hayat"


def load_json(path: Path):
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def validate(family, stories):
    people = family["people"]
    ids = [p["id"] for p in people]
    assert len(ids) == len(set(ids)), "Yinelenen kişi id'si"
    idset = set(ids)
    places = {p["id"] for p in family["places"]}
    sources = {s["id"] for s in family["sources"]}
    assert len(places) == len(family["places"]), "Yinelenen yer id'si"
    assert len(sources) == len(family["sources"]), "Yinelenen kaynak id'si"

    for u in family["unions"]:
        assert u["partners"], f"Boş birliktelik: {u['id']}"
        for x in u["partners"] + u["children"]:
            assert x in idset, f"Bilinmeyen kişi {x} ({u['id']})"
        assert len(u["partners"]) in (1, 2), f"Beklenmeyen partner sayısı: {u['id']}"
    for r in family["routes"]:
        for x in [r["from"], r["to"], *r.get("via", [])]:
            assert x in places, f"Bilinmeyen yer {x} ({r['id']})"
    for t in family["timeline"]:
        if t.get("place"):
            assert t["place"] in places, f"Bilinmeyen zaman tüneli yeri: {t['place']}"
    for p in people:
        for s in p.get("sources", []):
            assert s == "Aile" or s in sources, f"Bilinmeyen kaynak {s} ({p['id']})"
        if p.get("story"):
            pass
    for s in stories:
        assert s["slug"] and s["title"] and s["sections"], f"Eksik hikâye: {s.get('slug')}"
        for x in s.get("persons", []):
            assert x in idset, f"Hikâyede bilinmeyen kişi {x} ({s['slug']})"
        for x in s.get("places", []):
            assert x in places, f"Hikâyede bilinmeyen yer {x} ({s['slug']})"
        for sec in s["sections"]:
            for x in sec.get("sources", []):
                assert x == "Aile" or x in sources, f"Hikâyede bilinmeyen kaynak {x} ({s['slug']})"
    print(f"OK: {len(people)} kişi, {len(family['unions'])} birliktelik, {len(family['places'])} yer, {len(stories)} hikâye")


def write_js(family, stories):
    JS_PATH.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps({"family": family, "stories": stories}, ensure_ascii=False, separators=(",", ":"))
    JS_PATH.write_text(
        "/* Otomatik üretildi — tools/build.py. Kaynak: data/family.json + data/stories.json */\n"
        "window.FAMILY_DATA = " + payload + ";\n",
        encoding="utf-8",
    )


def ged_escape(text: str) -> str:
    return re.sub(r"\s+", " ", str(text)).replace("\r", " ").replace("\n", " ").strip()


def write_gedcom(family):
    people = family["people"]
    unions = family["unions"]
    pid = {p["id"]: f"@I{i}@" for i, p in enumerate(people, 1)}
    fid = {u["id"]: f"@F{i}@" for i, u in enumerate(unions, 1)}
    fams = defaultdict(list)
    famc = defaultdict(list)
    for u in unions:
        for x in u["partners"]:
            fams[x].append(fid[u["id"]])
        for x in u["children"]:
            famc[x].append(fid[u["id"]])

    L = []
    L += ["0 HEAD", "1 SOUR KOCAK_MUSEUM", "1 NAME Koçak Aile Müzesi", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED",
          "1 CHAR UTF-8", "1 LANG Turkish", "1 DATE 25 DEC 2026", "1 SUBM @U1@", "0 @U1@ SUBM", "1 NAME Koçak Aile Müzesi"]
    for p in people:
        x = pid[p["id"]]
        L.append(f"0 {x} INDI")
        L.append(f"1 NAME {ged_escape(p['name'])}")
        L.append(f"1 SEX {p['sex']}")
        b = p.get("birth")
        if b:
            L.append("1 BIRT")
            if b.get("year"):
                L.append(f"2 DATE {b['year']}")
            if b.get("place"):
                L.append(f"2 PLAC {ged_escape(b['place'])}")
        d = p.get("death")
        if d:
            L.append("1 DEAT")
            if d.get("year"):
                L.append(f"2 DATE {d['year']}")
            if d.get("date"):
                L.append(f"2 NOTE {ged_escape(d['date'])}")
        elif p.get("deathNote"):
            L.append(f"1 NOTE {ged_escape(p['deathNote'])}")
        L.append(f"1 _LIVING {'Y' if p.get('living') else 'N'}")
        L.append(f"1 _EVIDENCE {'Aile tanıklığı' if p.get('sources') == ['Aile'] else 'Aile tanıklığı + kaynak'}")
        for f in famc.get(p["id"], []):
            L.append(f"1 FAMC {f}")
        for f in fams.get(p["id"], []):
            L.append(f"1 FAMS {f}")
        if p.get("role"):
            L.append(f"1 TITL {ged_escape(p['role'])}")
        if p.get("summary"):
            L.append(f"1 NOTE {ged_escape(p['summary'])}")
        if p.get("story"):
            L.append(f"1 _STORY hayat/{p['story']}.html")
    for u in unions:
        L.append(f"0 {fid[u['id']]} FAM")
        partners = u["partners"]
        if len(partners) == 1:
            L.append(f"1 HUSB {pid[partners[0]]}" if next(p for p in people if p["id"] == partners[0])["sex"] == "M" else f"1 WIFE {pid[partners[0]]}")
        else:
            a, b = partners
            sa = next(p for p in people if p["id"] == a)["sex"]
            sb = next(p for p in people if p["id"] == b)["sex"]
            husband = a if sa == "M" else b
            wife = b if sa == "M" else a
            L.append(f"1 HUSB {pid[husband]}")
            L.append(f"1 WIFE {pid[wife]}")
        for c in u["children"]:
            L.append(f"1 CHIL {pid[c]}")
        if u.get("type") == "marriage":
            L.append("1 MARR")
        L.append(f"1 _EVIDENCE {ged_escape(u.get('evidence', 'Aile tanıklığı'))}")
        if u.get("cousin"):
            L.append("1 _REL Cousin marriage")
        if u.get("note"):
            L.append(f"1 NOTE {ged_escape(u['note'])}")
    L.append("0 TRLR")
    GED_PATH.parent.mkdir(parents=True, exist_ok=True)
    GED_PATH.write_text("\n".join(L) + "\n", encoding="utf-8")


def label_class(label: str) -> str:
    s = (label or "").lower()
    if "doğrulanmış" in s or "resmî" in s:
        return "verified"
    if "rivayet" in s or "olasılık" in s:
        return "rivayet"
    if "aile" in s:
        return "family"
    if "çözülemedi" in s:
        return "unresolved"
    return "context"


def write_stories(family, stories):
    STORY_DIR.mkdir(parents=True, exist_ok=True)
    people = {p["id"]: p for p in family["people"]}
    places = {p["id"]: p for p in family["places"]}
    sources = {s["id"]: s for s in family["sources"]}
    src_label = lambda sid: "Aile tanıklığı" if sid == "Aile" else f"{sid} · {sources[sid]['short']}"

    def chips(ids, lookup, kind, cls=""):
        out = []
        for i in ids:
            item = lookup[i]
            name = html.escape(item["name"])
            href = f"../index.html#{'kisi' if kind == 'person' else 'yer'}/{i}"
            out.append(f'<a class="chip {cls}" href="{href}">{name}</a>')
        return "".join(out)

    def header():
        return f'''<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <meta name="description" content="Koçak Aile Müzesi — hikâye sayfası">
  <title>{{title}} · Koçak Aile Müzesi</title>
  <link rel="icon" type="image/svg+xml" href="../assets/favicon.svg">
  <link rel="stylesheet" href="../css/style.css">
</head>
<body class="story-page">
<a class="skip-link" href="#icerik">İçeriğe geç</a>
<header class="story-top">
  <a class="brand brand--small" href="../index.html"><span class="brand-mark">K</span><span>Koçak Aile Müzesi</span></a>
  <nav class="story-nav" aria-label="Hikâye sayfası gezinmesi">
    <a href="../index.html">Müze</a>
    <a href="../index.html#agac">Aile Ağacı</a>
    <a href="../index.html#harita">Harita</a>
    <a href="../index.html#hikayeler">Hikâyeler</a>
  </nav>
</header>
<main id="icerik">
'''

    def footer():
        return '''</main>
<footer class="story-footer">
  <p><strong>Koçak Aile Müzesi</strong> · Yerel aile kullanımı için hazırlanmıştır. Bu sayfa kamuya açık bir yayın değildir; canlı kişilere ait ayrıntılar aile onayı olmadan yayımlanmamalıdır.</p>
  <p><a href="../index.html#kaynaklar">Kaynakça ve etiketler</a> · <a href="index.html">Tüm hikâyeler</a> · <a href="../index.html">Müzeye dön</a></p>
</footer>
</body>
</html>
'''

    story_cards = []
    for s in stories:
        story_cards.append({
            "slug": s["slug"], "title": s["title"], "kicker": s["kicker"], "teaser": s.get("teaser", ""),
            "evidence": s.get("evidence", ""), "cls": label_class(s.get("evidence", "")),
        })

    for s in stories:
        title = html.escape(s["title"])
        parts = [header().replace("{title}", title)]
        parts.append('<article class="story-article">')
        parts.append(f'''<header class="story-hero">
  <p class="eyebrow">{html.escape(s["kicker"])}</p>
  <h1>{html.escape(s["title"])}</h1>
  <p class="story-subtitle">{html.escape(s["subtitle"])}</p>
  <p class="story-teaser">{html.escape(s.get("teaser", ""))}</p>
  <div class="story-meta">
    <span class="evidence evidence--{label_class(s.get("evidence", ""))}">{html.escape(s.get("evidence", ""))}</span>
    <span class="story-people">{chips(s.get("persons", []), people, "person", "chip--person")}</span>
    <span class="story-places">{chips(s.get("places", []), places, "place", "chip--place")}</span>
  </div>
</header>''')
        for sec in s["sections"]:
            cls = label_class(sec.get("label", ""))
            parts.append('<section class="story-section reveal">')
            parts.append(f'<div class="section-head"><span class="section-label section-label--{cls}">{html.escape(sec.get("label", ""))}</span><h2>{html.escape(sec["heading"])}</h2></div>')
            for para in sec.get("paragraphs", []):
                parts.append(f"<p>{html.escape(para)}</p>")
            if sec.get("quote"):
                parts.append(f'<blockquote>{html.escape(sec["quote"])}</blockquote>')
            if sec.get("sources"):
                sc = []
                for sid in sec["sources"]:
                    if sid == "Aile":
                        sc.append('<span class="source-chip source-chip--family">Aile tanıklığı</span>')
                    else:
                        src = sources[sid]
                        sc.append(f'<a class="source-chip" href="../index.html#kaynak-{sid}" title="{html.escape(src["title"])}">{html.escape(src_label(sid))}</a>')
                parts.append('<p class="source-line">Kaynaklar: ' + " ".join(sc) + "</p>")
            parts.append("</section>")

        # other stories (hikâye makalesinin içinde, aynı okuma genişliğinde)
        parts.append('<aside class="story-more"><h2>Diğer hikâyeler</h2><div class="story-more-grid">')
        for c in story_cards:
            if c["slug"] == s["slug"]:
                continue
            parts.append(f'''<a class="more-card" href="{c["slug"]}.html">
  <span class="eyebrow">{html.escape(c["kicker"])}</span>
  <strong>{html.escape(c["title"])}</strong>
  <span class="more-teaser">{html.escape(c["teaser"])}</span>
</a>''')
        parts.append('</div><p class="back-line"><a class="btn btn--ghost" href="../index.html#agac">Aile ağacına dön</a> <a class="btn btn--ghost" href="index.html">Tüm hikâyeler</a></p></aside>')
        parts.append('</article>')
        parts.append(footer())
        (STORY_DIR / f'{s["slug"]}.html').write_text("".join(parts), encoding="utf-8")

    # story index
    idx = [header().replace("{title}", "Hikâyeler")]
    idx.append('''<article class="story-article">
<header class="story-hero">
  <p class="eyebrow">Koçak Aile Müzesi</p>
  <h1>Hikâyeler</h1>
  <p class="story-subtitle">Kişiler, köyler ve bir çay fabrikası: aile hafızasının anlatıları.</p>
  <p class="story-teaser">Her hikâye, hangi bilginin doğrulanmış, hangisinin aile tanıklığı veya rivayet olduğunu etiketleriyle birlikte anlatır.</p>
</header>
<section class="story-section"><div class="story-more-grid">''')
    for c in story_cards:
        idx.append(f'''<a class="more-card" href="{c["slug"]}.html">
  <span class="eyebrow">{html.escape(c["kicker"])}</span>
  <strong>{html.escape(c["title"])}</strong>
  <span class="more-teaser">{html.escape(c["teaser"])}</span>
  <span class="evidence evidence--{c["cls"]}">{html.escape(c["evidence"])}</span>
</a>''')
    idx.append('</div></section></article>')
    idx.append(footer())
    (STORY_DIR / "index.html").write_text("".join(idx), encoding="utf-8")


def main():
    family = load_json(FAMILY_PATH)
    stories = load_json(STORIES_PATH)
    validate(family, stories)
    write_js(family, stories)
    write_gedcom(family)
    write_stories(family, stories)
    # Aşama 1 raporunun site içi kopyası (bağlantıların taşınabilir olması için)
    report_src = ROOT.parent / "arastirma" / "Stage1_Arastirma_Raporu.md"
    if report_src.exists() and not os.environ.get("MUSEUM_SKIP_REPORT"):
        report_dst = ROOT / "arastirma" / "Stage1_Arastirma_Raporu.md"
        report_dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(report_src, report_dst)
        print(f"Kopyalandı: {report_dst.relative_to(ROOT)}")
    print(f"Yazıldı: {JS_PATH.relative_to(ROOT)}")
    print(f"Yazıldı: {GED_PATH.relative_to(ROOT)}")
    print(f"Yazıldı: {STORY_DIR.relative_to(ROOT)}/*.html ({len(stories)+1} dosya)")


if __name__ == "__main__":
    main()
