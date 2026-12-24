#!/usr/bin/env python3
# Testy nastroje ARCHA. Spousteni z korene: python3 obsah/test_archa.py
# Bez site, bez instalaci. Vytvari docasne balicky v tempu.
import os, sys, json, tempfile, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import archa

OK = 0
CHYB = 0


def kontrola(nazev, podminka):
    global OK, CHYB
    if podminka:
        OK += 1; print(f"  OK  {nazev}")
    else:
        CHYB += 1; print(f"  CHYBA {nazev}")


def dobry_index(base):
    os.makedirs(os.path.join(base, "data"), exist_ok=True)
    with open(os.path.join(base, "data", "a.txt"), "w", encoding="utf-8") as f:
        f.write("Místo setkání: ____\n")
    return {"verze": 1, "vytvoreno": "2026-01-01T10:00:00Z", "polozky": [
        {"id": "a", "sekce": "komunikace", "nazev": "N", "popis": "P", "jazyk": "cs",
         "zdroj": "Z", "url": None, "vydano": None, "ulozeno": "2026-01-01T10:00:00Z",
         "soubor": "data/a.txt", "licence": "L", "demo": False}]}


def main():
    base = tempfile.mkdtemp(prefix="archa-test-")
    try:
        # 1) platny index projde
        idx = dobry_index(base)
        kontrola("platny index bez chyb", archa.overit(idx, base) == [])

        # 2) duplicitni ID
        d = json.loads(json.dumps(idx)); d["polozky"].append(dict(d["polozky"][0]))
        kontrola("duplicitni ID odhaleno",
                 any("duplicitni id" in c for c in archa.overit(d, base)))

        # 3) pokus o unik z adresare
        d = json.loads(json.dumps(idx)); d["polozky"][0]["soubor"] = "../../tajne.txt"
        kontrola("uteku z adresare zabraneno",
                 any("bezpecna relativni" in c for c in archa.overit(d, base)))

        # 4) chybejici soubor
        d = json.loads(json.dumps(idx)); d["polozky"][0]["soubor"] = "data/neni.txt"
        kontrola("chybejici soubor odhalen",
                 any("neexistuje" in c for c in archa.overit(d, base)))

        # 5) zprava bez casu vydani a odkazu
        d = json.loads(json.dumps(idx)); d["polozky"][0]["sekce"] = "zpravy"
        ch = archa.overit(d, base)
        kontrola("zprava vyzaduje vydano+url",
                 any("cas vydani" in c for c in ch) and any("odkaz na original" in c for c in ch))

        # 6) cas ulozeni vydavan za cas vydani
        d = json.loads(json.dumps(idx))
        d["polozky"][0].update(sekce="zpravy", url="https://e.org/x",
                               vydano="2026-01-01T10:00:00Z")
        kontrola("cas ulozeni != cas vydani",
                 any("vydavan za cas vydani" in c for c in archa.overit(d, base)))

        # 7) prazdne polozky je platne
        kontrola("prazdne polozky platne",
                 archa.overit({"verze": 1, "vytvoreno": "2026-01-01T10:00:00Z",
                               "polozky": []}, base) == [])

        # 8) atomicky zapis: vadny index neprepise posledni funkcni
        b2 = tempfile.mkdtemp(prefix="archa-atom-")
        try:
            os.makedirs(os.path.join(b2, "data"))
            with open(os.path.join(b2, "data", "a.txt"), "w", encoding="utf-8") as f:
                f.write("x")
            ip = os.path.join(b2, "index.json")
            good = dobry_index(b2)
            archa.zapsat_atomicky(good, ip)
            puvodni = open(ip, encoding="utf-8").read()
            spatny = json.loads(json.dumps(good)); spatny["polozky"][0]["sekce"] = "nesmysl"
            hodil = False
            try:
                archa.zapsat_atomicky(spatny, ip)
            except ValueError:
                hodil = True
            kontrola("vadny zapis zamitnut", hodil)
            kontrola("posledni funkcni index zachovan",
                     open(ip, encoding="utf-8").read() == puvodni)
        finally:
            shutil.rmtree(b2, ignore_errors=True)

        # 9) simulace vypadku site pri parsovani feedu
        try:
            archa._parse_feed(b"<rss><channel>", "Z")
            kontrola("poskozeny feed hlasi chybu", False)
        except Exception:
            kontrola("poskozeny feed hlasi chybu", True)

        # 10) parser RSS vzorku
        vz = os.path.join(os.path.dirname(os.path.abspath(__file__)), "vzorky", "zpravy.xml")
        parsed = archa._parse_feed(open(vz, "rb").read(), "VZOREK")
        kontrola("parser nacte 2 zpravy ze vzorku", len(parsed) == 2 and
                 all(p["vydano"] and p["url"] for p in parsed))

        # 11) aktualizace neprepise jiz ulozenou zpravu a po selhani uklidi nove soubory
        b3 = tempfile.mkdtemp(prefix="archa-test-")
        puv = (archa.BALICEK, archa.DATA, archa.nacist_index, archa.zapsat_atomicky, archa._stahni)
        try:
            ip = os.path.join(b3, "index.json")
            archa.BALICEK, archa.DATA = b3, os.path.join(b3, "data")
            archa.nacist_index = lambda cesta=ip: puv[2](cesta)
            archa.zapsat_atomicky = lambda index, cesta=ip: puv[3](index, cesta)
            puv[3](dobry_index(b3), ip)
            feed = lambda titul, konec: (
                '<rss version="2.0"><channel><title>t</title><item><title>%s</title>'
                '<link>https://example.org/a</link><description>%s</description>'
                '<pubDate>Mon, 21 Dec 2026 08:00:00 +0100</pubDate></item>%s</channel></rss>'
                % (titul, titul, konec)).encode()
            archa._stahni = lambda url: feed("PUVODNI", "")
            archa.aktualizace()
            zp = os.path.join(b3, "data", "zpravy")
            soubor = os.path.join(zp, os.listdir(zp)[0])
            puvodni = open(soubor, encoding="utf-8").read()
            archa._stahni = lambda url: feed("PREPSANO", "")
            archa.aktualizace()
            kontrola("ulozena zprava se neprepisuje",
                     open(soubor, encoding="utf-8").read() == puvodni and "PUVODNI" in puvodni)
            def selze(index, cesta=ip):
                raise ValueError("test")
            archa.zapsat_atomicky = selze
            archa._stahni = lambda url: feed("PUVODNI", '<item><title>Nova</title>'
                '<link>https://example.org/b</link><description>x</description>'
                '<pubDate>Mon, 21 Dec 2026 08:05:00 +0100</pubDate></item>')
            archa.aktualizace()
            kontrola("po selhani indexu nezustane osirely soubor", len(os.listdir(zp)) == 1)

            # 12-14) preruseni zapisu druhe zpravy a selhani os.replace u indexu
            archa.zapsat_atomicky = lambda index, cesta=ip: puv[3](index, cesta)
            dva = '<item><title>Nova1</title><link>https://example.org/c</link>' \
                  '<description>x</description><pubDate>Mon, 21 Dec 2026 08:06:00 +0100</pubDate></item>' \
                  '<item><title>Nova2</title><link>https://example.org/d</link>' \
                  '<description>y</description><pubDate>Mon, 21 Dec 2026 08:07:00 +0100</pubDate></item>'
            archa._stahni = lambda url: feed("PUVODNI", dva)
            pravy_replace = os.replace
            index_pred = open(ip, encoding="utf-8").read()
            pocet = [0]
            def padne_druha(src, dst):
                if dst.endswith(".txt"):
                    pocet[0] += 1
                    if pocet[0] == 2:
                        raise OSError("disk plny (test)")
                return pravy_replace(src, dst)
            os.replace = padne_druha
            try:
                rc = archa.aktualizace()
            finally:
                os.replace = pravy_replace
            kontrola("preruseny zapis druhe zpravy: archiv beze zmeny, zadne zbytky",
                     rc == 1 and open(ip, encoding="utf-8").read() == index_pred
                     and os.listdir(zp) == [os.path.basename(soubor)]
                     and open(soubor, encoding="utf-8").read() == puvodni)
            def padne_index(src, dst):
                if dst.endswith("index.json"):
                    raise OSError("selhani replace (test)")
                return pravy_replace(src, dst)
            os.replace = padne_index
            try:
                rc = archa.aktualizace()
            finally:
                os.replace = pravy_replace
            kontrola("selhani os.replace u indexu: archiv citelny, zadne zbytky",
                     rc == 1 and open(ip, encoding="utf-8").read() == index_pred
                     and os.listdir(zp) == [os.path.basename(soubor)]
                     and not [n for n in os.listdir(b3) if n.endswith(".tmp")]
                     and archa.overit(json.load(open(ip, encoding="utf-8")), b3) == [])
            rc = archa.aktualizace()
            kontrola("po odstraneni chyby aktualizace dobehne (3 zpravy)",
                     rc == 0 and len(os.listdir(zp)) == 3)

            # 15-16) kontrolni soucty odhali poskozeny soubor
            idx3 = json.load(open(ip, encoding="utf-8"))
            kontrola("soucty po aktualizaci souhlasi", archa.overit_soucty(idx3) == ([], []))
            with open(soubor, "a", encoding="utf-8") as f:
                f.write("poskozeno")
            kontrola("poskozeny soubor odhalen souctem", len(archa.overit_soucty(idx3)[0]) == 1)
        finally:
            archa.BALICEK, archa.DATA, archa.nacist_index, archa.zapsat_atomicky, archa._stahni = puv
            shutil.rmtree(b3, ignore_errors=True)
    finally:
        shutil.rmtree(base, ignore_errors=True)

    print(f"\nVYSLEDEK: {OK} OK, {CHYB} chyb")
    return 1 if CHYB else 0


if __name__ == "__main__":
    sys.exit(main())
