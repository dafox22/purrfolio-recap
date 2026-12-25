# Kalibrace Recapu na skutečných peněženkách, 25. 12. 2026

Podklad pro recap 2027. Produkční kód (`STORY_VERSION = 17`) běžel nad živými daty Coingecka mimo repo. Appka, server ani databáze se nezměnily. Jsou tu jen souhrny, žádné adresy.

## Vzorek

- **Majitelé Seekeru:** náhodné Seeker Genesis Tokeny z chainu přes Helius. Čísla telefonů jsou rozložená rovnoměrně přes všech 122 145 kusů. Do Coingecka šlo 819 peněženek, recap z nich dostalo **280**.
- **Srovnávací obchodníci:** 50 peněženek z čerstvých obchodů ($SKR, $JUP, $BONK, trendující pooly), recap dostalo 18, bot byl 21.
- **Předvýběr:** první kolo (50 majitelů) bez předvýběru, druhé (398) aspoň 10 transakcí v 5 dnech, třetí (371) aspoň 50 transakcí v 9 dnech. Přísnější předvýběr vynechá asi 3 % lidí, kteří by recap dostali, hlavně ty nejméně aktivní.
- **Cena:** 24 256 volání, všechna s odpovědí 200.
- **Přesnost:** podíly typů mají u 280 recapů odchylku nejvýš asi 6 procentních bodů.

Co vzorek neříká: jde o peněženku, která drží Seeker token. Kdo obchoduje z jiné a přidá si ji, dopadne lépe. Uživatelé Recapu se navíc hlásí sami, takže budou aktivnější než náhodný majitel. Příběhy se počítaly v čase UTC.

## 1. Kdo recap vůbec dostane

Z náhodných majitelů Seekeru asi **14 až 15 %**. Bez předvýběru 7 z 50, odhad z druhého i třetího kola vychází stejně. Asi 35 % majitelů udělalo za rok méně než 10 transakcí jakéhokoli druhu. Boti tvoří 1 až 2 %.

Jiná hranice, přepočteno na 433 majitelích z prvních dvou kol (bez botů):

| Hranice | Obchody od 5 $ | od 2 $ | od 1 $ |
|---|---:|---:|---:|
| 10 obchodů, 5 dní (dnes 5 $) | 113 | 139 | 152 |
| 8 obchodů, 4 dny | 136 | 152 | 170 |
| 5 obchodů, 3 dny | 164 | 179 | 190 |

## 2. Co z příběhu lidé uvidí

Podíl recapů, které mají danou obrazovku:

| Obchodů za rok | Recapů | Top tokeny | Držení | Stáří | DNA | Early | Standing | Typ Loaf |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 až 14 | 44 | 70 % | 93 % | 70 % | 25 % | 16 % | 14 % | 52 % |
| 15 až 24 | 56 | 79 % | 96 % | 88 % | 46 % | 29 % | 39 % | 39 % |
| 25 až 59 | 70 | 93 % | 99 % | 94 % | 79 % | 39 % | 63 % | 24 % |
| 60 až 199 | 70 | 99 % | 94 % | 99 % | 89 % | 53 % | 87 % | 7 % |
| 200 a víc | 40 | 97 % | 97 % | 97 % | 95 % | 75 % | 95 % | 3 % |

Medián je 39 obchodů v 19 dnech. Horních 10 % má přes 319 obchodů.

## 3. Typy karet

| Typ | Dnes | Bez $SKR u Diamond | Vyhrává nejvzácnější rys, bez $SKR |
|---|---:|---:|---:|
| Diamond Paw | 36 % | 25 % | 16 % |
| Loaf | 24 % | 31 % | 24 % |
| Survivor | 15 % | 16 % | 8 % |
| Scout | 12 % | 13 % | 11 % |
| Zoomies | 9 % | 11 % | 14 % |
| Night | 3 % | 4 % | 15 % |
| Hopper | 0 % (1 z 280) | 0 % | 12 % |

- **Diamond Paw** splní 58 % lidí, protože nejdelší držení má medián 325 dní. 41 ze 101 karet stojí na $SKR, který drží skoro každý majitel Seekeru.
- **Hopper** splní 23 lidí, ale jiný typ ho skoro vždy přebije.
- **Night** závisí na časové zóně: v UTC 8 lidí, v čase Singapuru 21. Okno 22:00 až 4:00 je čtvrtina dne, takže 25 % nočních obchodů je náhoda.
- **$SKR** je nejobchodovanější token u 99 z 248 recapů, které ho ukazují (40 %).
- Samotné posouvání prahů nestačí. Diamond od 270 dní dá 19 %, ale Loaf stoupne na 29 %.

**Nejvzácnější rys:** místo pevných skóre vyhraje rys, který má v celém vzorku nejméně lidí v takové síle. Rys se počítá jen nad spodní hranicí: Diamond 180 dní, Scout růst 10x a pravidlo Early, Survivor 50 %, Hopper 2 období, Night 40 %, Zoomies 40 %. Vyzkoušeno i tak, že se pravidlo nastavilo na jedné polovině vzorku a zkusilo na druhé: podíly zůstaly podobné (Diamond 18 až 21 %, Loaf 21 až 27 %). Cena: Hopper od 2 období místo 3, text karty by se musel upravit.

## 4. Historie

Čtyři peněženky, jedna stránka na okno. Prosinec 2025 vrátil obchody u tří, leden 2025 u jedné. Data stará 23 měsíců tedy Coingecko aspoň někdy vrací a rok 2026 by měl jít načíst i v prosinci 2027. Z ledna 2024 nepřišlo nic, ale neví se, jestli ty peněženky tehdy obchodovaly.

## 5. Cena recapu

| | Volání: medián | průměr | 95 % do |
|---|---:|---:|---:|
| Hotový recap | 19 | 45 | 148 |
| Málo dat | 13 | 13 | 14 |
| Bot | 86 | 77 | 90 |

Nejdražší recap stál 786 volání, strop 1 000 nikdo nenarazil. Průměr zahrnuje plnění prázdné cache.

## Návrh pro 2027

1. Krátký „mini recap" pro lidi s 5 až 24 obchody, jen z obrazovek, které jim vyjdou. Teprve potom snížit hranici na 5 obchodů a 3 dny.
2. $SKR vynechat z Diamond Paw, jako už je vynechaný z „You were early".
3. Typ karty vybírat podle nejvzácnějšího rysu, tabulku rozložení uložit na serveru.

Obrazovka „Not much data" už přidání další peněženky radí (`mobile/features/recap/story-texts.ts`). Jak navázat za rok: [../recap-2027.md](../recap-2027.md).
