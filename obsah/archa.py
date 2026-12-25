#!/usr/bin/env python3
# ARCHA – nastroj obsahu (Claude Code). Jen standardni knihovna Pythonu 3.
# Spousteni z korene projektu:
#   python3 obsah/archa.py sestav       # sestavi balicek z mistnich podkladu
#   python3 obsah/archa.py kontrola     # overi index a soubory (bez site)
#   python3 obsah/archa.py aktualizace  # rucni stazeni zprav z RSS/Atom
#   python3 obsah/archa.py aktualizace --vzorek obsah/vzorky/zpravy.xml  # import mimo ostry balicek
import sys, os, json, re, html, zlib, struct, hashlib, tempfile, datetime
import urllib.request, urllib.error, urllib.parse, xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.abspath(__file__))          # .../obsah
BALICEK = os.path.join(ROOT, "balicek")                    # adresar indexu
DATA = os.path.join(BALICEK, "data")
INDEX = os.path.join(BALICEK, "index.json")
ZDROJE = os.path.join(ROOT, "zdroje.json")

SEKCE = {"mapy", "prirucky", "komunikace", "zpravy"}
POLE = ["id", "sekce", "nazev", "popis", "jazyk", "zdroj", "url",
        "vydano", "ulozeno", "soubor", "licence", "demo"]
MUZE_NULL = {"url", "vydano"}
PRIPONY = {".txt", ".pdf", ".png", ".jpg", ".jpeg"}
ID_RE = re.compile(r"^[a-z0-9-]+$")
CAS_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
MAGIE = {".pdf": b"%PDF", ".png": b"\x89PNG\r\n\x1a\n",
         ".jpg": b"\xff\xd8\xff", ".jpeg": b"\xff\xd8\xff"}

LIMIT_SOUBOR = 2 * 1024 * 1024      # max 2 MB na jedno stazeni
LIMIT_BALICEK = 50 * 1024 * 1024    # max 50 MB cely balicek
LIMIT_CAS = 10                      # s na jeden pozadavek
MAX_ZPRAV = 20                      # max zprav z jednoho zdroje na beh (zdroj muze mit mensi limit)
MAX_CELKEM = 80                     # max zprav na beh ze vsech zdroju
MAX_TEXT = 800                      # max znaku shrnuti zpravy


def nyni():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _slug(s):
    s = s.lower().replace(" ", "-")
    s = re.sub(r"[^a-z0-9-]", "", s)
    s = re.sub(r"-+", "-", s).strip("-")
    return s or "x"


# ---------- kontrola (bez site) ----------
def overit(index, base):
    """Vrati seznam chyb. base = adresar indexu."""
    chyby = []
    if not isinstance(index, dict):
        return ["index neni objekt JSON"]
    if index.get("verze") != 1:
        chyby.append("verze musi byt 1")
    for p in ("vytvoreno",):
        if not CAS_RE.match(str(index.get(p, ""))):
            chyby.append(f"pole {p} neni UTC cas")
    polozky = index.get("polozky")
    if not isinstance(polozky, list):
        return chyby + ["polozky musi byt seznam"]
    videna = set()
    datadir = os.path.realpath(os.path.join(base, "data"))
    for i, it in enumerate(polozky):
        p = f"polozka[{i}]"
        if not isinstance(it, dict):
            chyby.append(f"{p}: neni objekt"); continue
        for k in POLE:
            if k not in it:
                chyby.append(f"{p}: chybi pole {k}")
        if chyby and any(f"{p}: chybi pole" in c for c in chyby[-len(POLE):]):
            pass
        for k, v in it.items():
            if k not in POLE:
                chyby.append(f"{p}: nezname pole {k}")
            if v is None and k not in MUZE_NULL:
                chyby.append(f"{p}: pole {k} nesmi byt null")
        idv = it.get("id", "")
        if not ID_RE.match(str(idv)):
            chyby.append(f"{p}: id '{idv}' neni [a-z0-9-]")
        if idv in videna:
            chyby.append(f"{p}: duplicitni id '{idv}'")
        videna.add(idv)
        if it.get("sekce") not in SEKCE:
            chyby.append(f"{p}: sekce '{it.get('sekce')}' neni povolena")
        for k in ("nazev", "popis", "zdroj", "licence"):
            if not str(it.get(k, "")).strip():
                chyby.append(f"{p}: pole {k} je prazdne")
        if it.get("jazyk") != "cs":
            chyby.append(f"{p}: jazyk ma byt 'cs'")
        if not isinstance(it.get("demo"), bool):
            chyby.append(f"{p}: demo musi byt true/false")
        ul = str(it.get("ulozeno", ""))
        if not CAS_RE.match(ul):
            chyby.append(f"{p}: ulozeno neni UTC cas")
        vyd = it.get("vydano")
        if vyd is not None and not CAS_RE.match(str(vyd)):
            chyby.append(f"{p}: vydano neni UTC cas")
        # zpravy: skutecny cas vydani + odkaz na original
        if it.get("sekce") == "zpravy":
            if vyd is None:
                chyby.append(f"{p}: zprava musi mit cas vydani")
            if not it.get("url"):
                chyby.append(f"{p}: zprava musi mit odkaz na original")
            elif not _webovy(it.get("url")):
                chyby.append(f"{p}: odkaz neni webova adresa")
            if vyd is not None and vyd == ul and not it.get("demo"):
                chyby.append(f"{p}: cas ulozeni vydavan za cas vydani")
        # soubor a bezpecnost cesty
        sb = it.get("soubor", "")
        if not isinstance(sb, str) or not sb:
            chyby.append(f"{p}: soubor chybi"); continue
        if sb.startswith("/") or "\\" in sb or ".." in sb.split("/") or ":" in sb:
            chyby.append(f"{p}: soubor '{sb}' neni bezpecna relativni cesta"); continue
        pr = os.path.splitext(sb)[1].lower()
        if pr not in PRIPONY:
            chyby.append(f"{p}: pripona '{pr}' neni povolena")
        cesta = os.path.join(base, sb)
        real = os.path.realpath(cesta)
        if os.path.islink(cesta) or not (real == datadir or real.startswith(datadir + os.sep)):
            chyby.append(f"{p}: soubor '{sb}' vede mimo data/ nebo je symlink"); continue
        if not os.path.isfile(real):
            chyby.append(f"{p}: soubor '{sb}' neexistuje"); continue
        try:
            with open(real, "rb") as f:
                hlava = f.read(16)
            if pr == ".txt":
                open(real, "r", encoding="utf-8").read()
            elif not hlava.startswith(MAGIE[pr]):
                chyby.append(f"{p}: soubor '{sb}' neodpovida typu {pr}")
        except UnicodeDecodeError:
            chyby.append(f"{p}: TXT '{sb}' neni platne UTF-8")
        except OSError as e:
            chyby.append(f"{p}: soubor '{sb}' nelze cist: {e}")
    return chyby


def nacist_index(cesta=INDEX):
    with open(cesta, "r", encoding="utf-8") as f:
        return json.load(f)


def zapsat_atomicky(index, cesta=INDEX):
    """Overi a az pak atomicky nahradi index. Pri chybe zachova puvodni."""
    base = os.path.dirname(cesta)
    chyby = overit(index, base)
    if chyby:
        raise ValueError("novy index neprosel kontrolou:\n  " + "\n  ".join(chyby))
    fd, tmp = tempfile.mkstemp(dir=base, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(index, f, ensure_ascii=False, indent=2)
            f.flush(); os.fsync(f.fileno())   # pri vypadku proudu nezustane prazdny soubor
        os.replace(tmp, cesta)   # atomicke nahrazeni
    finally:
        if os.path.exists(tmp):
            try:
                os.remove(tmp)
            except OSError:
                pass


# ---------- kontrolni soucty (odhali neuplnou kopii nebo poskozeny soubor) ----------
def _sha256(cesta):
    h = hashlib.sha256()
    with open(cesta, "rb") as f:
        for blok in iter(lambda: f.read(65536), b""):
            h.update(blok)
    return h.hexdigest()


def zapsat_soucty(index):
    """Zapise balicek/soucty.json pro vsechny soubory z indexu. Selhani neni fatalni."""
    soucty = {}
    for it in index.get("polozky", []):
        cesta = os.path.join(BALICEK, it["soubor"])
        if os.path.isfile(cesta):
            soucty[it["soubor"]] = _sha256(cesta)
    cil = os.path.join(BALICEK, "soucty.json")
    try:
        with open(cil + ".tmp", "w", encoding="utf-8") as f:
            json.dump({"algoritmus": "sha256", "soubory": soucty}, f, ensure_ascii=False, indent=1)
            f.flush(); os.fsync(f.fileno())
        os.replace(cil + ".tmp", cil)
    except OSError as e:
        if os.path.exists(cil + ".tmp"):
            os.remove(cil + ".tmp")
        print(f"VAROVANI: kontrolni soucty se nepodarilo zapsat ({e.__class__.__name__}).")


def overit_soucty(index):
    """Vrati (chyby, varovani). Chybi-li soucty.json, je to jen varovani."""
    cil = os.path.join(BALICEK, "soucty.json")
    try:
        with open(cil, "r", encoding="utf-8") as f:
            soucty = json.load(f)["soubory"]
    except FileNotFoundError:
        return [], ["soucty.json chybi – uplnost kopie nelze overit (spust 'sestav')"]
    except (ValueError, KeyError, TypeError):
        return ["soucty.json je poskozeny"], []
    chyby, varovani = [], []
    for it in index.get("polozky", []):
        rel = it.get("soubor")
        cesta = os.path.join(BALICEK, rel)
        if not os.path.isfile(cesta):
            continue   # chybejici soubor uz hlasi overit()
        if rel not in soucty:
            varovani.append(f"{rel}: bez kontrolniho souctu")
        elif _sha256(cesta) != soucty[rel]:
            chyby.append(f"{rel}: obsah nesouhlasi se souctem (poskozeny soubor nebo neuplna kopie)")
    return chyby, varovani


# ---------- generator schematicke mapy (PNG, jen stdlib) ----------
def _png(cesta, w=480, h=320):
    def barva(x, y):
        if x < 6 or y < 6 or x >= w - 6 or y >= h - 6:
            return (40, 60, 90)
        if abs(x * h - y * w) < w * 5:
            return (120, 150, 120)
        return (225, 230, 235)
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            raw += bytes(barva(x, y))
    comp = zlib.compress(bytes(raw), 9)

    def chunk(typ, d):
        return (struct.pack(">I", len(d)) + typ + d +
                struct.pack(">I", zlib.crc32(typ + d) & 0xffffffff))
    with open(cesta, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)))
        f.write(chunk(b"IDAT", comp))
        f.write(chunk(b"IEND", b""))


# ---------- zakladni mistni obsah ----------
def _zapis(cesta, text):
    os.makedirs(os.path.dirname(cesta), exist_ok=True)
    with open(cesta, "w", encoding="utf-8") as f:
        f.write(text)


ZAKLAD = [
    {"id": "rodinny-plan", "sekce": "komunikace", "nazev": "Rodinný komunikační plán (šablona k vyplnění)",
     "popis": "Prázdná šablona pro domácnost. Doplňte místo setkání a kontakty, vytiskněte a dejte na viditelné místo.",
     "zdroj": "Vlastní šablona ARCHA", "url": None,
     "licence": "Vlastní obsah ARCHA (CC0)", "soubor": "data/plan.txt", "demo": False},
    {"id": "checklist-offline", "sekce": "prirucky", "nazev": "Jak zprovoznit Archu na počítači a mobilu",
     "popis": "Kontrolní seznam krok za krokem: nabití, spuštění, připojení mobilu a zkouška bez internetu.",
     "zdroj": "Vlastní obsah ARCHA", "url": None,
     "licence": "Vlastní obsah ARCHA (CC0)", "soubor": "data/checklist.txt", "demo": False},
    {"id": "mapa-cr-schema", "sekce": "mapy", "nazev": "Orientační schéma ČR (bez měřítka)",
     "popis": "Vlastní schematický obrázek. Území: celá Česká republika. Měřítko: žádné, jen schéma.",
     "zdroj": "Vlastní obsah ARCHA", "url": None,
     "licence": "Vlastní obsah ARCHA (CC0)", "soubor": "data/mapa-cr-schema.png", "demo": False},
    {"id": "demo-rodina", "sekce": "komunikace", "nazev": "UKÁZKA rodinného plánu",
     "popis": "Prázdná šablona pro domácnost (ukázka pro test integrace).",
     "zdroj": "Vlastní šablona ARCHA", "url": None,
     "licence": "Vlastní obsah", "soubor": "data/plan.txt", "demo": True},
]

PLAN_TXT = ("RODINNÝ KOMUNIKAČNÍ PLÁN\n=======================\n\n"
            "Vyplňte propiskou, vytiskněte a dejte na viditelné místo (třeba na lednici).\n\n"
            "Místo setkání: ____\n"
            "Náhradní místo setkání: ____\n"
            "Kontakt mimo region (příbuzný nebo známý): ____\n"
            "Společné heslo: ____\n\n"
            "Členové domácnosti a jejich telefony:\n- ____\n- ____\n- ____\n\n"
            "Léky a zdravotní potřeby, na které nesmíme zapomenout:\n- ____\n\n"
            "DŮLEŽITÁ ČÍSLA\n"
            "112  tísňová linka (kdekoli v EU)\n"
            "155  záchranka\n"
            "150  hasiči\n"
            "158  policie\n"
            "1239 plyn – pohotovost\n"
            "1210 horská služba\n")

CHECKLIST_TXT = ("JAK ZPROVOZNIT ARCHU NA POČÍTAČI A MOBILU\n"
                 "=========================================\n\n"
                 "[ ] Nabijte notebook a mobil, připravte powerbanku.\n"
                 "[ ] Na počítači otevřete složku ARCHA, potom složku aplikace\n"
                 "    a dvakrát klikněte na soubor „Spustit ARCHU“.\n"
                 "[ ] V prohlížeči se otevře Archa. Pokud ne, napište do adresního\n"
                 "    řádku: 127.0.0.1:8765 (tato adresa funguje jen na tomto počítači).\n"
                 "[ ] Mobil: připojte ho ke stejné domácí Wi-Fi jako počítač. Sdílení\n"
                 "    do mobilu zapíná zkušenější člen rodiny podle aplikace/README.md.\n"
                 "[ ] Vyzkoušejte, že Archa funguje i po restartu počítače a bez internetu.\n"
                 "[ ] Vytiskněte rodinný plán, kontakty, mapu a tento seznam pro případ\n"
                 "    vybití baterií.\n")


def sestav():
    os.makedirs(DATA, exist_ok=True)
    _zapis(os.path.join(DATA, "plan.txt"), PLAN_TXT)
    _zapis(os.path.join(DATA, "checklist.txt"), CHECKLIST_TXT)
    mp = os.path.join(DATA, "mapa-cr-schema.png")
    if not os.path.isfile(mp):
        _png(mp)
    # zachovej jiz stazene zpravy
    stare = []
    if os.path.isfile(INDEX):
        try:
            stare = [x for x in nacist_index()["polozky"] if x.get("sekce") == "zpravy"]
        except Exception:
            stare = []
    cas = nyni()
    polozky = []
    for z in ZAKLAD:
        it = dict(z); it["jazyk"] = "cs"; it["vydano"] = None; it["ulozeno"] = cas
        polozky.append({k: it[k] for k in POLE})
    polozky += stare
    index = {"verze": 1, "vytvoreno": cas, "polozky": polozky}
    zapsat_atomicky(index)
    zapsat_soucty(index)
    print(f"Sestaveno: {len(polozky)} polozek -> {os.path.relpath(INDEX)}")
    return kontrola()


def kontrola():
    try:
        index = nacist_index()
    except FileNotFoundError:
        print("CHYBA: index.json neexistuje. Spust 'sestav'."); return 1
    except json.JSONDecodeError as e:
        print(f"CHYBA: index.json je poskozeny JSON: {e}"); return 1
    chyby = overit(index, BALICEK)
    ch2, varovani = overit_soucty(index)
    chyby += ch2
    for v in varovani:
        print("VAROVANI:", v)
    pocet = {s: 0 for s in SEKCE}
    for it in index.get("polozky", []):
        if it.get("sekce") in pocet:
            pocet[it["sekce"]] += 1
    print("Pokryti sekci:", ", ".join(f"{s}={pocet[s]}" for s in
          ("mapy", "prirucky", "komunikace", "zpravy")))
    if chyby:
        print(f"KONTROLA: {len(chyby)} chyb")
        for c in chyby:
            print("  -", c)
        return 1
    print(f"KONTROLA OK: {len(index.get('polozky', []))} polozek, bez chyb.")
    return 0


# ---------- aktualizace zprav (RSS/Atom) ----------
def _text(el, *jmena):
    for j in jmena:
        d = el.find(j)
        if d is not None and (d.text or "").strip():
            return d.text.strip()
    return ""


def _cas_rss(s):
    s = (s or "").strip()
    for fmt in ("%a, %d %b %Y %H:%M:%S %z", "%Y-%m-%dT%H:%M:%S%z",
                "%Y-%m-%dT%H:%M:%SZ"):
        try:
            d = datetime.datetime.strptime(s, fmt)
            if d.tzinfo is None:
                d = d.replace(tzinfo=datetime.timezone.utc)
            return d.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        except (ValueError, OverflowError):
            continue
    try:                                    # napr. "Thu, 24 Dec 2026 14:39:34 GMT"
        d = parsedate_to_datetime(s)
        if d.tzinfo is None:
            d = d.replace(tzinfo=datetime.timezone.utc)
        return d.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except (ValueError, TypeError, IndexError, OverflowError):
        return None


def _parse_cap(xml_bytes, zdroj, web):
    """Vystrahy CHMU (format CAP): jen ceske a jen skutecne vystrahy, stejny jev spojeny do jedne zpravy."""
    N = "{urn:oasis:names:tc:emergency:cap:1.2}"
    k = ET.fromstring(xml_bytes); vydano = _cas_rss(_text(k, N + "sent")); skup = {}
    ident = _text(k, N + "identifier")
    if not vydano or _text(k, N + "status") != "Actual" or _text(k, N + "msgType") == "Cancel":
        return []
    for i in k.iter(N + "info"):
        jev = _text(i, N + "event")
        if not _text(i, N + "language").startswith("cs") or not jev or jev.startswith("Žádn") or _text(i, N + "responseType") == "None":
            continue
        od, do = (_text(i, N + x)[:16].replace("T", " ") for x in ("onset", "expires"))
        s = skup.setdefault((jev, od, do), {"kde": [], "text": _text(i, N + "description"), "rada": _text(i, N + "instruction")})
        s["kde"] += [_text(a, N + "areaDesc") for a in i.iter(N + "area")]
    def den(t):
        return f"{int(t[8:10])}. {int(t[5:7])}. {t[11:16]}" if len(t) == 16 else "odvolání"
    return [{"nazev": f"Výstraha: {jev}, od {den(od)} do {den(do)}", "url": f"{web}#{ident}-{n}", "vydano": vydano, "zdroj": zdroj,
             "popis": f"Kde: {', '.join(dict.fromkeys(x for x in s['kde'] if x))}. {s['text']} {s['rada']}"}
            for n, ((jev, od, do), s) in enumerate(skup.items())]


def _webovy(u):
    """Jen plny odkaz http(s) s domenou. Portal by kvuli jedinemu jinemu odmitl cely seznam."""
    try:
        c = urllib.parse.urlsplit(str(u or ""))
        return c.scheme in ("http", "https") and bool(c.hostname)
    except ValueError:
        return False


def _parse_feed(xml_bytes, zdroj):
    koren = ET.fromstring(xml_bytes)
    tag = koren.tag.split("}")[-1]
    polozky = []
    if tag == "rss":
        uzly = koren.iter("item")
    else:  # Atom
        uzly = (e for e in koren if e.tag.split("}")[-1] == "entry")
    for e in uzly:
        nazev = _text(e, "title", "{http://www.w3.org/2005/Atom}title")
        link = _text(e, "link", "guid")
        if not link:
            la = e.find("{http://www.w3.org/2005/Atom}link")
            if la is not None:
                link = la.get("href", "")
        popis = _text(e, "description", "{http://www.w3.org/2005/Atom}summary")
        datum = _cas_rss(_text(e, "pubDate", "{http://www.w3.org/2005/Atom}updated",
                               "{http://www.w3.org/2005/Atom}published"))
        if nazev and _webovy(link) and datum:
            polozky.append({"nazev": nazev, "url": link, "popis": popis, "vydano": datum,
                            "zdroj": zdroj})
    return polozky


def _stahni(url):
    req = urllib.request.Request(url, headers={"User-Agent": "ARCHA/1 (offline portal)"})
    with urllib.request.urlopen(req, timeout=LIMIT_CAS) as r:
        return r.read(LIMIT_SOUBOR + 1)


def _ocisti(s):
    s = html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    s = re.split(r"\s*The post .{0,300}(?:appeared first on|$)", s)[0]     # paticka redakcniho systemu
    s = re.sub(r"\s+", " ", s).strip()
    return s[:MAX_TEXT]


def _zkrat(s, n):
    """Zkrati text na cele slovo a prida tri tecky."""
    if len(s) <= n:
        return s
    return s[:n - 1].rsplit(" ", 1)[0].rstrip(" ,.;:") + "…"


def aktualizace(vzorek=None):
    """Ostre: stahne zpravy a atomicky je slouci do indexu.
    --vzorek: jen import z mistniho souboru, mimo ostry balicek (vypis bez zapisu)."""
    try:
        with open(ZDROJE, "r", encoding="utf-8") as f:
            cfg = json.load(f)
    except FileNotFoundError:
        print("CHYBA: chybi obsah/zdroje.json"); return 1

    nove = []
    if vzorek:
        with open(vzorek, "rb") as f:
            data = f.read()
        parsed = _parse_feed(data, "VZOREK (mimo ostry balicek)")
        print(f"VZOREK: nacteno {len(parsed)} zprav z {os.path.relpath(vzorek)} (bez zapisu do balicku):")
        for z in parsed[:MAX_ZPRAV]:
            print(f"  - {z['vydano']} | {z['nazev'][:70]} | {z['url'][:60]}")
        return 0

    zdroje = cfg.get("zdroje", [])

    def stahni(z):
        try:
            return _stahni(z["url"])
        except (urllib.error.URLError, OSError) as e:
            return e
    with ThreadPoolExecutor(8) as ex:       # zdroje najednou, at se na vypadek jednoho neceka
        stazene = list(ex.map(stahni, zdroje))
    for z, data in zip(zdroje, stazene):
        try:
            if isinstance(data, Exception):
                raise data
            if len(data) > LIMIT_SOUBOR:
                print(f"PRESKOCENO {z['nazev']}: prekrocen limit {LIMIT_SOUBOR} B"); continue
            zpr = _parse_cap(data, z["nazev"], z.get("web", z["url"])) if z.get("format") == "cap" else _parse_feed(data, z["nazev"])
            zpr = sorted(zpr, key=lambda p: p["vydano"], reverse=True)[:min(z.get("limit", MAX_ZPRAV), MAX_ZPRAV)]
            nove += [(z["nazev"], p) for p in zpr]
            print(f"Zdroj {z['nazev']}: {len(zpr)} zprav")
        except (urllib.error.URLError, OSError, ET.ParseError) as e:
            print(f"Zdroj {z['nazev']} nedostupny ({e.__class__.__name__}): zachovavam posledni obsah.")
    if not nove:
        print("Zadne nove zpravy. Index beze zmeny. (Pro test importu pouzij --vzorek.)")
        return 0

    index = nacist_index()
    podle_id = {it["id"]: it for it in index["polozky"]}
    os.makedirs(os.path.join(DATA, "zpravy"), exist_ok=True)
    cas = nyni()
    pridano = 0
    nove_soubory = []
    rozepsany = [None]

    def uklid():
        for cil in nove_soubory + ([rozepsany[0]] if rozepsany[0] else []):
            if cil and os.path.isfile(cil):
                os.remove(cil)

    try:
        for zdroj_jmeno, z in nove[:MAX_CELKEM]:
            ident = "zprava-" + hashlib.sha1(z["url"].encode()).hexdigest()[:12]
            rel = f"data/zpravy/{ident}.txt"
            if ident in podle_id and os.path.isfile(os.path.join(BALICEK, rel)):
                continue   # jiz ulozena zprava se nikdy neprepisuje
            telo = (f"{z['nazev']}\n\nULOŽENÁ ZPRÁVA (nikoli živé hlášení)\n"
                    f"Zdroj: {zdroj_jmeno}\nVydáno: {z['vydano']}\nOriginál: {z['url']}\n\n"
                    f"{_ocisti(z['popis'])}\n")
            cil = os.path.join(BALICEK, rel)
            rozepsany[0] = cil + ".tmp"
            with open(cil + ".tmp", "w", encoding="utf-8") as f:
                f.write(telo)
                f.flush(); os.fsync(f.fileno())
            os.replace(cil + ".tmp", cil)
            rozepsany[0] = None
            nove_soubory.append(cil)
            podle_id[ident] = {
                "id": ident, "sekce": "zpravy", "nazev": z["nazev"][:120],
                "popis": _zkrat(_ocisti(z["popis"]), 200) or "(bez shrnutí)", "jazyk": "cs",
                "zdroj": zdroj_jmeno, "url": z["url"], "vydano": z["vydano"],
                "ulozeno": cas, "soubor": rel, "licence": "Metadata a kratke shrnuti, (c) zdroj",
                "demo": False}
            pridano += 1
        index["polozky"] = list(podle_id.values())
        zapsat_atomicky(index)   # overi + atomicky nahradi
    except (ValueError, OSError) as e:
        uklid()                  # nove soubory bez indexu ani rozepsane .tmp nenechavame
        print(f"CHYBA pri zapisu ({e.__class__.__name__}), posledni funkcni archiv zachovan: {e}")
        return 1
    zapsat_soucty(index)
    print(f"Aktualizace OK: pridano {pridano} novych zprav, drive ulozene beze zmeny.")
    return 0


def main(argv):
    if len(argv) < 2 or argv[1] not in ("sestav", "kontrola", "aktualizace"):
        print(__doc__ or "Pouziti: sestav | kontrola | aktualizace [--vzorek CESTA]")
        return 2
    if argv[1] == "sestav":
        return sestav()
    if argv[1] == "kontrola":
        return kontrola()
    vz = None
    if "--vzorek" in argv:
        vz = argv[argv.index("--vzorek") + 1]
    return aktualizace(vzorek=vz)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
