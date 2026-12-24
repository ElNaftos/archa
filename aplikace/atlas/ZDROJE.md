# Atlas a původ dat

Místní verze sestavená 21. 12. 2026. Data se automaticky nemění. Hlášení obce, pokyny zasahujících složek a skutečné značení mají přednost.

## Silnice a další vrstvy

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), databáze [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Regionální výřezy [Geofabrik](https://download.geofabrik.de/europe.html) z 20. 12. 2026. Stejná licence platí pro odvozené databáze OSM. Orientační hranice [Natural Earth](https://www.naturalearthdata.com/), public domain. Obrázek na úvodní stránce je stylizovaný výřez Prahy na základě OSM.

| Země | Pítka | Prameny, studny a další vodní body | Nemocnice | Lékárny | Běžné přístřešky |
|---|---:|---:|---:|---:|---:|
| Česko | 1 504 | 7 065 | 292 | 2 569 | 17 483 |
| Slovensko | 889 | 13 871 | 117 | 1 703 | 8 045 |
| Rakousko | 8 517 | 4 811 | 197 | 1 518 | 12 669 |
| Německo | 9 007 | 38 282 | 2 179 | 17 117 | 101 874 |
| Polsko | 1 747 | 6 951 | 1 000 | 12 880 | 49 486 |

Jde o počty záznamů, nikoli jedinečných prověřených zařízení. Hraniční body se mohou objevit ve více výřezech. Body pocházejí z uzlů a geometrických středů obálek cest a budov. Relace nejsou zahrnuty. U vody je kategorie pítka odvozena z amenity=drinking_water, zbývající vodní body zahrnují i water_point. Nejde o rozbor vody. Přístřešky mohou být otevřená zastřešení zastávek.

## Civilní ochrana

Vrstva je samostatná. Kód z ní vylučuje komunitní záznamy o bunkrech, které mohou být historické. Souřadnice neslouží jako záruka místa pro veřejnost, vstupu ani otevření.

- Česko má 80 různých adres z přehledů [Prahy 6](https://www.praha6.cz/potrebuji-vyresit/stale_ukryty_8361.html) a [Prahy 7](https://www.praha7.cz/potrebuji-zaridit/krizove-situace/ochrana-obyvatelstva/seznam-ukrytu/). Zahrnuty jsou pouze jednoznačné shody adres s OSM. Seznam je výrazně neúplný. Celostátní mapu [HZS ČR](https://hzscr.gov.cz/ukryti-odbornici) se nepodařilo načíst. Předem ověřte pokyny obce.
- Slovensko má 182 záznamů [města Bratislavy](https://geoportal.bratislava.sk/hSite/rest/services/demografia/Kryty_civilnej_ochrany/MapServer/4) s lokalizací, určením pro obyvatele a evidovaným stavem způsobilosti. Provoz ke dni použití není znám.
- Polsko má 90 044 [míst ochrany KG PSP](https://dane.gov.pl/pl/dataset/28058/resource/1393918), metadata uvádějí 14. 12. 2026. Převzaté jsou souřadnice, místní názvy, adresa a přeložený režim dostupnosti. Mohou být otevřená pouze na vyžádání nebo v určitých hodinách. Nezaměňujte s certifikovanými odolnými kryty.
- Rakousko a Německo nemají v této verzi ověřenou vrstvu civilních krytů. Viz [vyjádření BBK](https://www.bbk.bund.de/DE/Themen/Risikomanagement/Baulicher-Bevoelkerungsschutz/Schutzbauwerke/schutzbauwerke_node.html).

## Technické poznámky

atlas.cpp je zdroj importéru pro planetární soubory osm.pbf. Sestavení používá C++17, libosmium 2.22, protozero 1.8, SQLite a zlib. Pro provoz není kompilátor potřeba. Soubory .db mají tabulku p pro body a r pro bloky cest. Souřadnice jsou délka a šířka ve stupních násobené 100 000. Soubor .lines obsahuje zjednodušené přehledové tahy a řeky. Nepoužívejte pro měření délky trasy. Licence knihovny Leaflet, ikon Lucide a písem Source Serif 4 a Geist jsou v adresáři web.

## Rozhlas a telefonní čísla

Seznam 203 položek FM je výběr z [dat Českého rozhlasu](https://portal.rozhlas.cz/vysilace), pásmo VKV, příznak v provozu. Kapesní verze má 32 záznamů Radiožurnálu. Stav vysílačů při konkrétním výpadku není známý.

[EU 112](https://digital-strategy.ec.europa.eu/en/policies/112) · [Česko](https://hzscr.gov.cz/tisnova-komunikace-v-ceske-republice-2) · [Slovensko](https://www.slovensko.sk/sk/zivotne-situacie/zivotna-situacia/_sluzby-poskytovane-prostrednic/) · [Rakousko](https://www.oesterreich.gv.at/de/themen/notfaelle_unfaelle_und_kriminalitaet/notrufnummern) · [Německo](https://gesund.bund.de/notfallnummern) · [Polsko](https://bip.uke.gov.pl/numeracja/tablice-numerow-kierowania-alarmowego-nka%2C4%2C6.html).
