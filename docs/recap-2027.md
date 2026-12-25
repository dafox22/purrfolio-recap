# Recap 2027: odkud začít

Napsáno 25. 12. 2026 pro toho, kdo bude na podzim 2027 dělat další Recap (člověk nebo Claude) a nebude mít nic z původní konverzace. Tabulky a detaily měření jsou v [research/recap-calibration-2026-12.md](research/recap-calibration-2026-12.md).

**Stav:** v kódu není z tohohle nic. Jsou to měření a návrhy, od Foxyho k nim zatím není schválení.

## To hlavní

1. **Recap dostane jen asi každý sedmý majitel Seekeru (14 až 15 %)**, když použije jen peněženku se Seeker tokenem. To je větší problém než cokoli v typech karet.
2. **Kdo má málo obchodů, má chudý příběh.** Při 10 až 14 obchodech vidí DNA 25 % lidí, „Still standing" 14 %, a 52 % skončí jako Loaf. Medián všech recapů je 39 obchodů.
3. **Karty jsou nevyrovnané:** Diamond Paw 36 %, Loaf 24 %, Hopper 1 člověk z 280. Diamond stojí ve 41 ze 101 případů na $SKR.
4. **Pevné prahy to nespraví.** Když se zpřísní Diamond, přibude Loafů. Lepší vyšlo pravidlo „vyhrává nejvzácnější rys".

Změřeno na 280 recapech náhodných majitelů Seekeru, odchylka podílů asi 6 procentních bodů. Skuteční uživatelé se hlásí sami a můžou přidat další peněženky, takže budou aktivnější.

## Co postavit, v tomhle pořadí

1. **Mini recap** pro 5 až 24 obchodů, složený jen z obrazovek, které danému člověku vyjdou. Teprve s ním snížit hranici z 10 obchodů a 5 dní na 5 obchodů a 3 dny. Samotné snížení by pustilo o 45 % víc lidí, ale do prázdného příběhu. S obchody od 1 $ místo 5 $ by to bylo o 68 % víc.
2. **$SKR vynechat z Diamond Paw.** Seznam `NEVER_EARLY` v `backend/src/story-early.ts` ho už vynechává z „You were early", stačí ho použít i u výpočtu `real` ve funkci `card` v `backend/src/story.ts`. Diamond tím klesne z 36 na 25 %, Loaf stoupne na 31 %, proto dělat spolu s bodem 3.
3. **Nejvzácnější rys** místo skóre ve funkci `card`, viz níž.

Obrazovka „Not much data" už dnes radí přidat další peněženku, to se stavět nemusí.

## Pravidlo „nejvzácnější rys"

Pro každý typ se zjistí, kolik procent lidí má daný rys aspoň tak silný. Vyhraje typ s nejmenším procentem. Rys pod spodní hranicí nesoutěží, a když nesoutěží žádný, je to Loaf.

Rozložení z roku 2026 (procento z 280 recapů, které má aspoň danou hodnotu). Surová data se smažou, tahle tabulka je jediná kopie:

| Typ | Co se měří | Spodní hranice | Hodnota: % lidí |
|---|---|---|---|
| Diamond | nejdelší držení ve dnech, bez $SKR a velkých coinů | 180 | 180: 44, 210: 42, 240: 41, 270: 39, 300: 33, 330: 25, 345: 14, 355: 4 |
| Scout | kolikrát narostl počet držitelů, jen druh `early` | 10 | 10: 18, 15: 14, 20: 11, 30: 8, 50: 4, 100: 2 |
| Survivor | % nakoupených tokenů, které ještě žijí, od 8 nákupů | 50 | 50: 30, 60: 27, 70: 24, 80: 20, 90: 17, 100: 14 |
| Hopper | počet období v DNA | 2 | 2: 25, 3: 8, 4: 2 |
| Night | % obchodů mezi 22:00 a 4:00 | 40 | 40: 19, 50: 11, 60: 6, 70: 2, 80: 1 |
| Zoomies | % držení kratších než 2 dny, od 4 držení | 40 | 40: 30, 50: 25, 60: 21, 70: 16, 80: 9, 90: 5, 100: 2 |

Výsledek: Diamond 16 %, Loaf 24 %, Survivor 8 %, Scout 11 %, Zoomies 14 %, Night 15 %, Hopper 12 %.

Pozor na:
- **Držení závisí na datu.** Tabulka platí pro recap otevřený 25. prosince. Kdo ho otevře 1. prosince, má každé držení o 24 dní kratší.
- **Trh se změní.** Survivor a Scout závisí na tom, jaký byl rok. V listopadu 2027 rozložení přeměřit.
- **Night je nejslabší.** Měřeno v UTC, skutečná zóna výsledek mění (v čase Singapuru splní dnešní pravidlo víc než dvakrát tolik lidí). Čtvrtina nočních obchodů je čistá náhoda.
- **Hopper od 2 období** potřebuje jiný text karty, dnešní počítá se třemi.

## Srovnání s rokem 2026

- **Uložené recapy z roku 2026 zmizí 1. 1. 2027** (`recaps_kept_until` ve funkci `daily_cleanup`, `backend/supabase/schema.sql`). Rok 2026 se proto bude muset načíst z Coingecka znovu.
- **Nejspíš to půjde.** Jedna ze čtyř zkoušených peněženek vrátila i obchody z ledna 2025, tedy 23 měsíců staré. Na začátku práce to ověřit na několika peněženkách s obchody v lednu 2026.
- **Stojí to víc:** druhý rok je aspoň 12 volání navíc na peněženku.
- **Slíbené cíle:** appka v roce 2026 slíbila „Next year we check if you kept it". Cíle zapečetěné na chainu jsou v tabulce `promises` do konce roku 2027, ostatní jen v telefonu (`mobile/features/recap/goal.ts`).

## Co v kódu drží rok 2026

- Server: `RECAP_YEAR` v `backend/src/recap-jobs.ts`, text v `push.ts`, datum v `daily_cleanup`.
- Appka: `RECAP_YEAR` nebo `YEAR` v `mobile/components/recap/` (`first-trade`, `early`, `hold`, `age`), texty s „2026" a „2027" v `mobile/app/end.tsx`, `recap.tsx`, `mobile/features/recap/story-texts.ts` a klíče v `goal.ts`. Projít `grep -rnE "\b202[67]\b" backend/src mobile`.
- Každá změna příběhu: zvednout `STORY_VERSION` v `backend/src/story.ts`.

## Náklady

Hotový recap: medián 19 volání, průměr 45, 95 % do 148, nejdražší 786. Málo dat: 13. Bot: 77. Průměr je s prázdnou cache, v plném provozu bude nižší.

## Jak měření zopakovat

Skripty byly jednorázové a v repu nejsou. Postup:

1. **Souhlas:** živá volání na Coingecko jen se souhlasem Foxyho a s pevným stropem. Zjistit plán a limit klíče (`GET /key`) a znovu přečíst [podmínky API](https://www.coingecko.com/en/api_terms), hlavně ukládání dat (6.1) a konec přístupu (10.4).
2. **Peněženky:** přes Helius `getProgramAccountsV2` na Token-2022 najít minty Seeker Genesis Tokenu. Filtr `memcmp` na adresu skupiny (`SGT_GROUP_ADDRESS` v `backend/src/seeker.ts`) na bajtech 202 a 410, číslo telefonu je u64 na bajtu 442. Majitele dá `getTokenLargestAccounts` a `getMultipleAccounts`. Peněženky lidí z čerstvých obchodů nebrat: 21 z 50 byli boti.
3. **Předvýběr:** `getSignaturesForAddress`. Kdo má za rok pod 10 transakcí, recap nedostane.
4. **Běh:** produkční `RecapJobs` s `MemoryStore` a `MemoryJobStore`, vlastní `fetchFn` s tvrdým stropem a ukládáním odpovědí na disk, pevný čas `now`, 250 volání za minutu, bez Supabase. Druhý průchod je pak zadarmo a jde na něm zkoušet pravidla.
5. **Kontrola:** přehrání z disku musí dát stejné typy karet jako živý běh. Pravidlo nastavit na jedné polovině vzorku a ověřit na druhé.
6. **Úklid:** nechat jen souhrny bez adres.

V roce 2026 to bylo 869 peněženek, 24 256 volání a asi dvě hodiny běhu.
