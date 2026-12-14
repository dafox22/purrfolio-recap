# Optimalizace Coingecko callů (13. 12. 2026)

Zadání: `docs/prompts/coingecko-optimize.md` (necommitované). Výchozí stav: `main` @ `f2c67c1`, po prvním kroku `d4e75a7` (nasazeno 13. 12.). Ochrana proti zneužití (zadání B) je v §9.

> **Stav 14. 12. 2026:** vše v tomto reportu je **pushnuté a nasazené** (`main` @ `006f647`). Všech 7 SQL souborů `backend/supabase/2026-12-*.sql` běží v produkční Supabase (spuštěno a ověřeno 13. 12.). Ve Vercelu jsou nastavené `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `KEEP_BOT_VERDICTS=1` a `SOLANA_MAINNET_RPC_URL` (Helius). Ověřeno 14. 12. na Seekeru: přihlášení s nonce o 76 znacích prošlo a kontrola SGT přes Helius našla token (peněženka s SGT dostala limit 10 přidaných peněženek). Poznámky „nepushnuté“ a „SQL nespuštěné“ níže popisují stav při psaní reportu 13. 12.

Živé cally za celou práci: **144 z 300** (nahrávky pro simulaci a ověření PnL). Žádný živý call po nahrávání.

## 1. Shrnutí

- **Cally na recap (simulace, 5 000 recapů):** 25,7 → **24,1** (−6 %). Na prvních 100 recapů s prázdnou cache 67,4 → **51,7** (−23 %). p99 94 → **85**, max 154 → **123**.
- **Celkem na 5 000 recapů:** 128 542 → **120 374** callů. Fronta při 450/min: 285,6 → **267,5 min**.
- **Přesnost:** po každé změně **5 000 / 5 000 stejných příběhů** (finální běh `after-c` proti výchozímu `base-u`). Verdikty bot u 12 peněženek × 3 pořadí odpovědí stejné.
- **Denní stopka 125 000** pustí ~5 200 recapů za den (dříve 40 000 ≈ 1 550; v simulaci by stará stopka odmítla 3 748 z 5 000). Recap po stopce **neodmítne**, ale zařadí na 00:00 UTC.
- **Supabase:** `ahead` z indexu (8 221 → 32 bufferů na dotaz) a kešovaný 5 s; nová appka se ptá podle pořadí, ne každé 2 s (~−77 % dotazů při 1 000 čekajících).
- **#6:** Postgres už JSON komprimuje sám. Kompaktní formát by ušetřil jen **~11 %** místa (§5). Free plán při dnešním provozu do 31. 12. nenaplní ani 2 %. **Doporučení: #6 nedělat; když provoz vyroste nad ~1 000 recapů denně, přejít na Supabase Pro.**
- **Ochrana proti zneužití (§9):** strop 1 000 callů na recap, 1 000 callů denně na přihlášený účet, 10 přidaných peněženek se Seeker Genesis Tokenem a 1 bez něj, upozornění do Telegramu. Uložení verdiktu „bot“ je napsané, ale **vypnuté**.
- **Testy:** backend 209/209, `tsc` čisté; mobil 86/86 (vitest), `tsc` čisté, lint čistý. SQL ověřené v PGlite (produkční schéma + všechny migrace 2×, nové schéma 2×).

## 2. Jak se měřilo

- **Offline simulátor** (scratchpad, ne v repu): produkční `RecapJobs`, `Tokens`, `TokenInfos`, `Market` a `MemoryStore` / `MemoryJobStore` nad nahranými odpověďmi Coingecka. Hodiny jsou pevné (9. 12. 2026), 50 recapů běží souběžně, rate limit je vypnutý a minuty fronty se počítají z počtu callů při 450/min.
- **Populace 5 000 recapů:** 60 % memecoin traderů, 25 % běžných, 10 % tichých, 5 % botů. Peněženky jsou poskládané z reálných řádků 9 nahraných peněženek (posun v čase a záměna tokenů). Tokeny se mezi lidmi překrývají (Zipf 1,1). 88 % recapů má 1 peněženku, 9 % 2 a 3 % 3.
- **Co je syntetické:** obchody jsou reálné. Token info, kategorie coinů, holders a první ceny jsou z velké části syntetické: tvar je reálný, obsah náhodně vybraný z nahrávek. Do počtu callů se počítají stejně. Pro porovnání před a po to nevadí (oba běhy jdou nad stejnými daty), absolutní čísla ale berte jako odhad.
- **Populace je těžší než dnešní provoz.** Reálný průměr 17 recapů z 10. 12. byl 23 callů na recap. Simulace má na prvních 100 recapů 67 callů (prázdná cache) a 25,7 na 5 000.
- **Přesnost:** po každé změně se porovnaly všechny `Story` všech 5 000 recapů (JSON se seřazenými klíči, hash). Musí být stejné.

## 3. Před a po

Simulace 5 000 recapů, 50 souběžně. „Před“ = `base-u` (stav `f2c67c1`), „po“ = `after-c` (vše z tohoto reportu).

**Cally podle endpointu (celkem na 5 000 recapů)**

| Endpoint | Před | Po | Rozdíl |
|---|---:|---:|---:|
| wallet trades | 102 981 | 98 407 | −4,4 % |
| wallet PnL (nové) | 0 | 439 | +439 |
| tokens/multi | 3 435 | 980 | −71 % |
| seznamy kategorií (SOL, stable) | 140 | 5 | −96 % |
| token info | 13 975 | 13 388 | −4,2 % |
| kategorie coinu | 2 095 | 1 749 | −17 % |
| první cena | 2 095 | 1 749 | −17 % |
| holders chart | 3 823 | 3 656 | −4,4 % |
| nálada trhu | 1 | 1 | 0 |
| **celkem** | **128 542** | **120 374** | **−6,4 %** |

**Cally na recap podle toho, kolik recapů už proběhlo (cache se plní)**

| Recapů | Před | Po |
|---:|---:|---:|
| 100 | 67,4 | 51,7 |
| 500 | 41,5 | 36,9 |
| 1 000 | 34,4 | 31,4 |
| 2 000 | 29,5 | 27,2 |
| 5 000 | 25,7 | 24,1 |

**Rozložení na recap (5 000):** p50 19 → 18, p95 85 → 84, p99 94 → 85, max 154 → 123. Podle typu (po): memecoin 24,3, běžný 18,6, tichý 9,3 (před 14,4), bot 85 (před 89,1).

**Fronta při 450 callech/min:** 1 000 lidí 76,4 → 69,7 min, 5 000 lidí 285,6 → 267,5 min.

**Hit rate cache (po, 5 000):** fakta tokenů 97,2 %, token info 91,3 %, kategorie coinů a první ceny 97,7 %, holders 95,1 %. Peněženky 0 %: v simulaci se každá čte jednou (opakované otevření recapu nestojí nic a simulace ho nepočítá).

**Kolik se vejde do plánu (simulace, 24,1 callu na recap):** den 125 000 → ~5 200 recapů, měsíc 470 000 → ~19 500 recapů. Reálný průměr z 10. 12. byl 23 callů na recap (17 recapů), tedy podobně.

**Supabase na jeden recap:** ~23 dotazů (job store 10,2, čtení cache 8,7, zápis cache 3,0 → 2,5 díky sdílené dávce, rezervace rate ~1,2). Polling: 1 000 čekajících s v3 = 500 požadavků/s na Vercel a ~1 000 dotazů/s na Supabase; nová appka s `nextPollMs` ~−77 %, `ahead` navíc z cache 5 s a z indexu.

## 4. Co je hotové

| # | Změna | Stav | Úspora (sim., 5 000 recapů) | Mění výstup? |
|---|---|---|---|---|
| A1 | Singleflight: stejný token, info, kategorie nebo holders se při souběhu stáhne jednou (`flight.ts`) | **nasazeno** (`d4e75a7`) | viz §3 | ne (5 000/5 000 stejných) |
| A2 | Sdílená dávka `tokens/multi`: joby ve stejné chvíli sdílí jeden call po 50 adresách | **nasazeno** (`d4e75a7`) | `multi` 3 435 → 998 | ne |
| L2 | `Market.load()` a seznamy kategorií se počítají do stopek (oprava auditu L2) | **nasazeno** (`d4e75a7`) | `catlist` 140 → 5 | ne |
| #4 | PnL kontrola: když je nejnovější okno prázdné, 1 call na `wallets/{addr}/pnl` zjistí, jestli peněženka kdy obchodovala. Když ne, zbylých 11 oken se nečte | hotovo, necommitováno | tichá peněženka 12 → 2 cally; peněženka, která obchodovala jen dřív, +1 call | ne |
| #5 | Bot pravidlo 25 000 řádků za rok počítá řádky průběžně a další stránku nepustí, když by ho už překročila | hotovo, necommitováno | bot 94 → 85 callů | ne (verdikty 12 peněženek × 3 pořadí stejné) |
| #1 | `ahead` (pořadí ve frontě) z indexu a kešované 5 s na instanci | hotovo, SQL nespuštěné | Supabase: čtení 8 221 → 32 bufferů na dotaz (PGlite, 1 000 jobů) | ne |
| #2 | Server posílá `nextPollMs` podle pořadí (2 / 4 / 7 / 10 s). Stará appka (v3) ho ignoruje a ptá se dál po 2 s | hotovo, necommitováno | při 1 000 čekajících ~−77 % dotazů od nových appek | ne |
| #3 | Denní stopka 125 000; recap po ní **čeká na 00:00 UTC** místo odmítnutí; měsíční stopka 470 000 | hotovo, SQL nespuštěné | víc recapů za den, nikdo není odmítnut | ne pro recap; mění odpověď 429 |
| app | Obrazovka „Daily limit reached“ s odpočtem a pořadím, polling podle `nextPollMs` | hotovo, verze appky nezměněna | — | — |

### 4.1 #4 PnL kontrola (podrobně)

- `GET /onchain/wallets/{addr}/pnl?networks=solana&per_page=1` vrací jen souhrny za celou historii (`total_tokens`, `networks[].tokens`, `token_stats[]`). **Čas prvního obchodu v odpovědi není** (ověřeno živě i v dokumentaci). Myšlenka „nečíst okna před první aktivitou“ proto nejde. Trades nemají řazení ani `total`.
- Pravidlo je proto úzké: peněženka se za „nikdy neobchodovala“ považuje, jen když `total_tokens === 0`, `token_stats` je prázdné pole a síť solana chybí nebo má 0 tokenů. Cokoli jiného (chyba, 404, jiný tvar, řetězec `"0"`) znamená „čti všechna okna jako dřív“. `CallCapError` se předává dál.
- Ztráta řádku je vyloučená: když PnL řekne „nikdy“, peněženka nemá ani jeden token, takže nemá ani řádek obchodu. Ověřeno na všech nahraných peněženkách (PnL u peněženek s obchody v roce 2026 vždy ukazuje tokeny; 11/11 a 14/14 tokenů roku 2026 je v PnL) a v simulaci 5 000/5 000 stejných příběhů.
- Testy: `backend/test/wallet-trades.test.ts` (8 testů včetně 500, 404, `{}`, `"0"`, busy okna a stopky).

### 4.2 #5 bot (podrobně)

- Dřív se 12 oken četlo paralelně a pravidlo 25 000 řádků se kontrolovalo až po dočtení okna, takže bot stál 85–94 callů. Teď `YearRows` drží součet řádků napříč okny a stránka se nepustí, když by rok s běžícími stránkami pravidlo překročil.
- **Verdikt se nemění**: pravidlo zůstává 25 000 řádků (84 stránek) a 40 stránek v jednom okně. Peněženka s přesně 25 000 řádky není bot a přečte se celá (test).
- Ověřeno: 12 peněženek (9 nahraných + 3 posunuté tak, aby obchodovaly dřív) × 3 pořadí odpovědí → stejné verdikty i řádky. bot82: 94 → 85 callů.

### 4.3 #3 čekání na další den (podrobně)

Tok:

1. `recap_admit` (nová verze, 6 argumentů) vrátí `wait`, když dnešní cally (`usage`) dosáhly 125 000. Job vznikne se stavem `waiting` a `run_day` = zítřek (UTC). Do limitu 5 recapů na peněženku se počítá **za den, kdy poběží**.
2. Telefon dostane **429** s `reason: "busy"` a navíc `jobId`, `status: "waiting"`, `resetAt` (00:00 UTC v ms), `position` (pořadí mezi čekajícími, 1 = první) a `nextPollMs`. `GET /recap/:id` vrací totéž se statusem 200.
3. Po půlnoci UTC startuje čekající recapy `drain()`: nejdřív ten, kdo se ptal první (`created_at`, `id`). Spouští ho:
   - **cron `/cron/drain` v 0:00 UTC** (`vercel.json`). Na Hobby se spustí kdykoli mezi 0:00 a 0:59 (dokumentace Vercelu: přesnost ±59 min). Jeden běh pracuje 80 s, pak zavolá sám sebe (`x-drain-hop`, max. 400 skoků) a pokračuje, dokud čekající nejsou prázdní. Stejný Bearer `CRON_SECRET` jako `/cron/daily`.
   - **první dotaz telefonu po půlnoci** (`kick` ve `wake()`). Telefon s otevřenou appkou se ptá po půlnoci každých 5 s (prvních 10 min, pak 1× za minutu).
   - Obojí, takže **nikdo nečeká jen proto, že zavřel appku**: cron to dojede sám. Recap přerušený v půlce (pád instance) najde `stalled()` a dokončí ho.
4. Měsíční stopka 470 000: nad ní nový recap dostane 429 `busy` (jako dnes) a čekající se nespustí (`drain` vrátí `month`, log „waiting recaps held“). Uložené recapy se ukazují dál. Čekající job vydrží 40 dní, pak ho smaže `daily_cleanup`.

**Proč `reason: "busy"`, a ne `"daily"`:** zadání chtělo `daily`, protože ho stará appka zná. Stará appka (v3) ale k `daily` píše „This wallet made its Recaps for today“, a to by nebyla pravda: limit peněženky vyčerpaný není. U `busy` píše „Too many Recaps were opened today. Please come back tomorrow.“, a to sedí. Recap v3 uživatele navíc opravdu čeká: když se zítra vrátí, `start()` najde jeho job. Změna na `daily` je jeden řádek v `routes.ts`. **Rozhoduje Foxy.**

**Vercel Hobby a cron:** limit 100 cron jobů na projekt, každý nejvýš 1× denně, přesnost ±59 min, Vercel „cannot assure a timely cron job invocation“. Funkce max. 300 s. Proto řetězení po 80 s a druhý spouštěč (telefon).

**Coingecko nad plán** (dokumentace, ověřeno 13. 12.):
- Analyst: 500 callů/min, 500 000 kreditů měsíčně, 1 call = 1 kredit, kredity se nepřevádí.
- Overage: $0,0005 za call navíc (FAQ: $250 za každých 500 000 callů). Podle souhrnu dokumentace je overage ve výchozím stavu **vypnutý** a zapíná se v dashboardu. Pak by cally nad 500 000 nejspíš selhaly; HTTP kód pro vyčerpaný měsíc dokumentace neuvádí. Chybové odpovědi se počítají do minutového limitu; jestli i do měsíčního, dokumentace neříká.
- **Pozor:** naše měsíční stopka počítá **kalendářní měsíc UTC** (`usage` od 1. dne). Coingecko resetuje kredity podle fakturačního cyklu. Pokud cyklus nezačíná 1. dne, může se v jednom cyklu sejít víc než 470 000. Datum resetu ukazuje dashboard Coingecka; `GET /key` ho nevrací. **Ověřit před nasazením.**

### 4.4 Obrazovka čekání v appce

![Daily limit reached](waiting-screen-preview.png)

Náhled na Seekeru (vývojový build, `/loading?preview=waiting&position=12&startsIn=20530`). Zlatý nadpis v serifu, pilulka v obvyklém stylu s odpočtem HH:MM:SS do 00:00 UTC, pod ní „You're #N in line.“ a vysvětlení v tónu obrazovky „slow“. Po půlnoci se ukáže „Starting your Recap…“ a appka se ptá každých 5 s. Jakmile se job rozběhne, naváže normální načítání a recap se otevře sám. Texty napsal Claude, Foxy je nepotvrdil.

## 5. #6: kdy se zaplní databáze

**Měřeno:** všech 5 519 peněženek ze simulace a 300 příběhů vloženo do Postgresu (PGlite, stejná komprese TOAST `pglz` jako Supabase), změřeno `pg_total_relation_size`.

| Co | JSON | Na disku (tabulka) |
|---|---:|---:|
| peněženka dnes (`wallet:2026:*`) | 37,0 KB | **14,1 KB** |
| peněženka kompaktně (#6) | 13,5 KB | **12,6 KB** |
| příběh (`jobs.story`) | 14,7 KB | 7,2 KB |

- Postgres velké JSON hodnoty komprimuje sám (TOAST). Opakující se klíče a adresy, které #6 odstraňuje, komprese už z velké části vyřešila. **#6 ušetří ~11 % u peněženek a ~7 % celkem.** Kompaktní formát jsem ověřil jako bezztrátový (5 519/5 519), do kódu jsem ho nedával.
- **Na jeden recap** (1,1 peněženky + příběh + řádek jobu): ~**23 KB**, s rezervou na mrtvé řádky po updatech ~25–30 KB. Sdílené keše tokenů: token info, holders, kategorie a první ceny ~8 MB na 5 000 recapů (bez komprese), drží se do konce roku; fakta tokenů ~8 MB, drží se 12 h.
- **500 MB tedy stačí na ~17 000–20 000 recapů** (populace simulace, reální uživatelé jsou lehčí).
- **Kdy se zaplní:** peněženky i příběhy se drží do 1. 1. 2027. `daily_cleanup` je ten den v 5:00 UTC smaže a místo se uvolní pro další zápisy.
  - Dnešní provoz (17 recapů 10. 12.): do 31. 12. zbývá 19 dní, to je ~320 recapů a **~8–10 MB**. Free plán se nezaplní.
  - Zaplnění do 31. 12. by potřebovalo ~1 000 recapů denně ode dneška.
  - Při plné denní stopce (~5 200 recapů/den) by se 500 MB zaplnilo za ~4 dny. Měsíční stopka 470 000 (~19 500 recapů) leží skoro přesně na 500 MB.
  - Dnešní velikost DB jsem nečetl (produkční DB je zakázaná). Je v Supabase: Reports → Database, nebo `select pg_size_pretty(pg_database_size(current_database()));`.

**Co se stane, když je Free plný** (dokumentace Supabase, 13. 12.):
- 500 MB je kvóta plánu, sama o sobě DB nepřepne do read-only. Free projekt má disk 2 GB. Při **95 % disku** (data + indexy + WAL) přejde DB do **read-only**: každý zápis selže (`25006 read_only_sql_transaction`). Z read-only vyjde sama, až klesne pod 95 %. Když se disk zaplní úplně, Postgres se vypne a zůstane vypnutý do přechodu na Pro.
- Fair Use: když organizace překračuje kvótu (počítá se **průměrná denní velikost za fakturační období**, ne okamžitá), může Supabase omezit projekt. Možnosti jsou odpovědi **402** na všechny API požadavky, read-only nebo pozastavení. Omezení skončí s dalším cyklem nebo hned po přechodu na Pro.
- Pro appku: v read-only selže přihlášení (zápis nonce), každý nový recap (`recap_admit`, job) i `ahead`. Už přihlášení lidé by mohli vidět uložené recapy jen tehdy, když cesta čtení nic nezapisuje; `GET /recap/:id` ale u rozpracovaného jobu zapisuje (`wake`). S 402 nefunguje nic.
- Free projekt se po týdnu bez provozu pozastaví (při provozu nehrozí).

**Supabase Pro:** $25/měsíc, 8 GB disku v ceně, pak $0,125/GB, $10 kredit na compute (Micro). Spend cap je ve výchozím stavu zapnutý, takže účet nepřekvapí. Bez pozastavení. Egress 250 GB.

**Doporučení:** #6 nedělat: ~11 % úspory nestojí za nový formát v cache a riziko chyby v datech. Do 31. 12. při dnešním provozu Free stačí. Pokud se provoz přiblíží ~1 000 recapům denně (`usage.recaps`), přejít na Pro. Je to jedno kliknutí bez změny kódu a 8 GB pokryje i plnou měsíční stopku zhruba 15×.

## 6. Co nedělat a proč (návrhy 7–9)

- **#7 ukládat verdikt bot:** čeká na větu na privacy stránce (nový údaj o peněžence).
- **#8 kategorie coinů ze seznamů 1× denně:** ušetří ≤ 1,4 % a DNA se může změnit. Nedoporučuji.
- **#9 teplá cache top tokenů, delší TTL faktů:** v simulaci ~0 %; delší TTL mění „Still trading“. Nedoporučuji.

## 7. Rizika

- **Simulace není produkce.** Token info, kategorie, holders a první ceny jsou z velké části syntetické a populace je těžší než dnešní uživatelé. Poměry před a po platí, absolutní čísla jsou odhad.
- **#4 PnL:** nový endpoint. Kdyby Coingecko u peněženky s obchody vrátil `total_tokens: 0`, recap by přišel o všechny řádky. Pravidlo proto chce tři shodné znaky (0 tokenů, prázdné `token_stats`, solana 0 nebo chybí). Na nahraných peněženkách se to nestalo. Riziko je malé, ale není nulové.
- **#5 bot:** stránky čekají, když by rok s běžícími stránkami překročil 25 000 řádků. U těžkých peněženek blízko hranice (20 000–25 000 řádků) to může recap zpomalit o pár sekund, verdikt se nemění.
- **#3 čekání:**
  - Cron na Hobby přijde kdykoli mezi 0:00 a 0:59 UTC. Kdo nemá appku otevřenou, může čekat až hodinu po půlnoci.
  - Drain jde přes samovolání `/cron/drain` (fetch na vlastní URL). Kdyby ho něco blokovalo (např. ochrana nasazení), poběží jen první běh 80 s. Zbytek pak spustí telefony a druhý den cron. Ověřit v logu den po nasazení.
  - Za půlnocí se fronta čekajících zpracuje rychlostí 450 callů/min, takže 125 000 callů trvá ~4,6 h. Pořadí ve frontě a odpočet to nezahrnují: odpočet ukazuje start fronty, ne start konkrétního recapu.
  - Stará appka (v3) ukáže „come back tomorrow“ a recap nečeká na ni, čeká na serveru. Když se uživatel vrátí, dostane hotový recap.
  - Měsíční stopka počítá kalendářní měsíc UTC, ne fakturační cyklus Coingecka (§4.3).
  - Když měsíční stopka drží čekající recapy, nová appka ukazuje „Starting your Recap…“ a ptá se 1× za minutu, dokud stopka nepovolí (nebo 40 dní).
- **Polling:** stará appka (v3) se ptá dál po 2 s. Úspora z #2 přijde až s novým APK.
- **H2 (`partial`/`reopen`)** zůstává: výpadek části dat pořád znamená neúplný příběh a přepočet (max. 3×), test `fail-info` (2 % info chyb) dal 455 neúplných příběhů a 0 chyb uložených v cache.

## 8. Deploy checklist

Commity jsou na `main` v tomto pořadí (14. 12. všechny pushnuté a nasazené, SQL spuštěné; postup níže zůstává jako záznam a pro případné vrácení): `ffe0b79` (commit 1), `5894e01` (2), `30ab3d5` (3), `1d32c57` (4, B1), `f7a0284` (5, B2), `a2b4119` (6, B3), `763893b` (7, B4), `656dfc5` (8, B5), `ff2c04b` (report), `ab7f28d` (9, schválené prahy), `76fd51c` (10, rezervace rozpočtu účtu), `a751c63` (11, B6), `4e7ff71` (12, Helius) a tento doplněk reportu. Každý commit prošel testy sám o sobě. Uživatel pushne jen po `ff2c04b`; commity 9–12 zůstávají na později.

**SQL v Supabase, v tomto pořadí, vždy před pushem commitu, který ho potřebuje:** `2026-12-ahead-index.sql` → `2026-12-waiting-recaps.sql` → `2026-12-owner-budget.sql` → `2026-12-seeker-wallets.sql` → `2026-12-alerts.sql` (těchto pět už běží) → `2026-12-owner-reserve.sql` (commit 10) → `2026-12-nonce-claim.sql` (commit 11). Každý soubor jde spustit víckrát a každý má na konci část „Undo“.

**Commit 1: backend #4, #5, #1, #2** (`trades.ts`, `recap-jobs.ts` `ahead`/`nextPollMs`, `routes.ts` `nextPollMs`, testy, `2026-12-ahead-index.sql`, `schema.sql` index)
1. Před pushem (nebo kdykoli, kód funguje i bez něj): v Supabase SQL editoru spustit `backend/supabase/2026-12-ahead-index.sql`. Index se staví nad částí tabulky `jobs`, trvá zlomek sekundy.
2. Push → Vercel deploy `success`, `/health` 200.
3. Ověřit jedním reálným recapem: odpověď `POST /recap` a `GET /recap/:id` nese `nextPollMs` (2000 na začátku fronty), recap doběhne, log bez chyb. Tichá peněženka (bez obchodů v roce): v logu 2 cally.
4. Vrácení: `git revert` commitu. Index může zůstat (nic nerozbije), nebo `drop index if exists public.jobs_in_line;`.

**Commit 2: backend #3** (`job-store.ts`, `supabase.ts`, `recap-jobs.ts` čekání a drain, `routes.ts` `/cron/drain` a 429 s jobem, `vercel.json`, `2026-12-waiting-recaps.sql`, `schema.sql`, testy)
1. **Před pushem povinně** spustit `backend/supabase/2026-12-waiting-recaps.sql`. Nový kód volá `recap_admit` se 6 argumenty, `job_unwait` a sloupec `run_day`. Stará verze `recap_admit` (5 argumentů) zůstává, takže dnešní kód běží dál i po SQL. Soubor jde spustit víckrát.
2. Kontrola po SQL: `select public.recap_admit('test', array[]::text[], 10, 5, 125000, 470000);` **nespouštět** (zapsal by značku). Stačí `select proname, pronargs from pg_proc where proname in ('recap_admit','job_unwait');` → `recap_admit` 5 a 6, `job_unwait` 0.
3. `CRON_SECRET` už ve Vercelu je (používá ho `/cron/daily`). Nic nového nastavovat netřeba.
4. Push → deploy `success`. Ve Vercelu (Settings → Cron Jobs) musí být dva crony: `/cron/daily` 5:00 a `/cron/drain` 0:00 UTC.
5. Ověřit: `curl -i https://…/cron/drain` bez hlavičky → 404. Jeden reálný recap projde jako dřív (`ok`). Čekání samo se v produkci ověřit nedá, dokud se nedosáhne 125 000 callů za den; pokrývají ho testy (limit, pořadí, souběh na hraně, reset, stará appka, měsíc).
6. Den po nasazení: v logu `/cron/drain` řádek `waiting recaps: empty`.
7. Vrácení: `git revert` commitu. Pozor: čekající joby (`waiting`), pokud nějaké jsou, starý kód nespustí. Do 40 dní je smaže `daily_cleanup`; uživatel dostane při dalším otevření nový recap. SQL vrátit podle části „Undo“ na konci souboru (sloupec `run_day` může zůstat).

**Commit 3: mobil** (`api.ts`, `use-recap-job.ts`, `poll.ts` + test, `loading.tsx`, `queue-pill.tsx`)
1. Verze appky se nemění (zadání). Funguje se starým i novým serverem: bez `nextPollMs` se ptá po 2 s, bez čekání vypadá jako dnes.
2. Do nového APK (version code 4) až po commitu 2 na serveru. Náhled: `/loading?preview=waiting&position=12&startsIn=20530` (jen vývojové buildy).

**Commit 4: B1, strop 1 000 callů na recap** (`recap-jobs.ts`, `coingecko.ts`, test). Bez SQL. Vrácení: `git revert`.

**Commit 5: B2, denní rozpočet účtu** (`job-store.ts`, `supabase.ts`, `recap-jobs.ts`, testy, `2026-12-owner-budget.sql`, `schema.sql`)
1. **Před pushem povinně** `2026-12-owner-budget.sql` (po `2026-12-waiting-recaps.sql`). Bez tabulky by se počty nezapisovaly: recap by se nezastavil, jen by rozpočet nefungoval (v logu `owner calls were not saved`).
2. Kontrola: `select to_regclass('public.owner_calls'), (select count(*) from pg_proc where proname = 'owner_calls_add');` → tabulka a 1.
3. Vrácení: `git revert`. Tabulka může zůstat, nebo podle „Undo“.

**Commit 6: B3, Seeker Genesis Token** (`seeker.ts`, `solana.ts`, `auth.ts`, `routes.ts`, `server.ts`, `job-store.ts`, `recap-jobs.ts`, `loading.tsx`, testy, `2026-12-seeker-wallets.sql`, `schema.sql`)
1. **Před pushem povinně** `2026-12-seeker-wallets.sql`. Bez něj by `recap_admit` odmítl i peněženky, které účet bez SGT přidal dřív (měl jich víc než 1).
2. Ve Vercelu musí být `SOLANA_MAINNET_RPC_URL` = Helius (nastavuje Foxy). Prázdná proměnná znamená veřejný uzel jen jako záložní: ten `getTokenAccountsByOwner` rád odmítá a majitel SGT pak pro ten pokus dostane limit 1 peněženky.
3. Ověřit: přihlášení na Seekeru s peněženkou, která má SGT, pak recap se 2+ peněženkami projde. Peněženka bez SGT s 2 přidanými dostane hlášku „A wallet with a Seeker Genesis Token…“ (jen nová appka; stará ukáže svou hlášku pro `wallets`).
4. Vrácení: `git revert`. Tokeny se 4 částmi pak starý kód nepřečte: uživatelé se musí přihlásit znovu. SQL může zůstat (s limitem 10 pro všechny se chová jako dřív).

**Commit 7: B4, verdikt bot do konce roku, vypnutý.** Bez SQL. Zapíná se `KEEP_BOT_VERDICTS=1` ve Vercelu, **až bude venku privacy stránka**, která ho jmenuje. Bez proměnné se nic nemění.

**Commit 8: B5, upozornění do Telegramu** (`alerts.ts`, `coingecko.ts`, `recap-jobs.ts`, `server.ts`, `job-store.ts`, `supabase.ts`, testy, `2026-12-alerts.sql`, `schema.sql`)
1. **Před pushem** `2026-12-alerts.sql` (index `jobs_created` a funkce `alert_counts`). Bez něj a s Telegramem zapnutým by se počty nečetly (log `alert counts were not read`), recap by šel dál.
2. Zapnout: `TELEGRAM_BOT_TOKEN` a `TELEGRAM_CHAT_ID` ve Vercelu. Bez nich se nic neposílá ani nepočítá.
3. Ověřit: zprávu zatím nic nevyvolá (prahy jsou vysoko). Na zkoušku jde dočasně spustit test `alerts.test.ts` lokálně; v produkci nic neposílat uměle.

**Commit 9: schválené prahy upozornění.** Jen komentáře a dokumenty.

**Commit 10: rezervace denního rozpočtu účtu** (`owner-budget.ts`, `coingecko.ts`, `flight.ts`, `recap-jobs.ts`, `job-store.ts`, `supabase.ts`, testy, `2026-12-owner-reserve.sql`, `schema.sql`)
1. Před pushem `2026-12-owner-reserve.sql` (po `2026-12-owner-budget.sql`). Bez něj kód funguje jako dřív: rezervace selže (log `owner calls were not reserved`) a cally se připíší na konci.
2. Kontrola: `select proname from pg_proc where proname in ('owner_calls_reserve', 'owner_calls_release');` → dva řádky.

**Commit 11: B6** (`auth.ts`, `store.ts`, `supabase.ts`, `routes.ts`, testy, `2026-12-nonce-claim.sql`, `schema.sql`)
1. **Před pushem povinně** `2026-12-nonce-claim.sql`. Bez funkce `cache_claim` by žádné přihlášení neprošlo (500).
2. Ověřit na Seekeru jedno přihlášení: nonce má teď 76 znaků místo 32. Standard délku neomezuje, ale peněženku jsem s ním nezkoušel.
3. Vrácení: `git revert`. Nonce vydané novým kódem pak starý neuzná: kdo byl zrovna v půlce přihlášení, přihlásí se znovu.

**Commit 12: Helius.** Bez SQL. `SOLANA_MAINNET_RPC_URL` = Helius ve Vercelu.

**Před nasazením #3 ověřit u Coingecka:** kdy se resetují měsíční kredity (dashboard). Měsíční stopka počítá kalendářní měsíc UTC (§4.3).

## 9. Ochrana proti zneužití (zadání B)

Každá část je samostatný commit s testy i na chybové cesty. Po každé simulace 5 000 recapů: příběhy **5 000 / 5 000 stejné** jako ve výchozím běhu. Konečný stav: max **124** callů na recap (strop 1 000 se nikde nedotkne), celkem 120 411 (po C 120 374; rozdíl dělá souběh v simulaci, ne kód), žádný recap odmítnutý rozpočtem účtu. Rozpočet účtu stojí 3 dotazy do DB na recap (přečíst při startu, přečíst při práci, zapsat na konci).

| | Co | Kde | Stav |
|---|---|---|---|
| B1 | Jeden recap: strop **1 000** callů (dřív 10 000). Nejtěžší z 5 000 simulovaných recapů měl **123**. Test našel chybu: souběžné cally prošly kontrolou před připočtením a strop přelezly (1 003 z 1 000). Call se teď počítá hned při kontrole. | `recap-jobs.ts`, `coingecko.ts` | commit `1d32c57` |
| B2 | Přihlášený účet: **1 000 callů za den UTC** přes všechny jeho nové recapy, včetně dopočtu neúplného příběhu. Po vyčerpání nový recap → 429 `reason: "daily"` (stará appka: „This wallet made its Recaps for today“). Neúplný příběh se pak dá tak, jak je. Běžící recap se zastaví na tom, co zbývá (selže, nepřeleze). Uložené recapy se ukazují dál. Počet, který nejde přečíst nebo zapsat, recap nezastaví. | `recap-jobs.ts`, tabulka `owner_calls` | commit `f7a0284`, SQL nespuštěné |
| B3 | **Seeker Genesis Token:** s SGT až 10 přidaných peněženek, bez něj 1. Kontrola při přihlášení přes Solana RPC, výsledek v podepsaném tokenu (ne v DB). Starý token nebo selhání RPC při přihlášení: kontrola při `/recap`, nic se neukládá; když RPC selže i tam, platí „bez SGT“ pro ten pokus. Přihlášení RPC nikdy nezablokuje. Překročení → `reason: "wallets"`. Dřív přidané peněženky fungují dál (odmítne se jen nová nad limit). | `seeker.ts`, `auth.ts`, `routes.ts`, `recap_admit` | commit `a2b4119`, SQL nespuštěné |
| B4 | Verdikt „bot“ uložený k peněžence do konce roku (M1). Každé další otevření s toutéž bot peněženkou ušetří 85 callů. V simulaci 0, protože se tam žádná bot peněženka neopakuje (232 verdiktů na 232 bot recapů); příběhy se zapnutým i vypnutým 5 000 / 5 000 stejné. | `recap-jobs.ts` | commit `763893b`, **vypnuto** (`KEEP_BOT_VERDICTS`) |
| B5 | Upozornění do Telegramu, jen čísla. Prahy níže jsou schválené (13. 12.). | `alerts.ts`, `alert_counts` | commit `656dfc5`, SQL nespuštěné, bez env vypnuto |
| B6 | `/auth/challenge` bez zápisu do DB a limit 16 KB na tělo, větší 413 | `auth.ts`, `routes.ts`, `cache_claim` | commit `a751c63`, SQL nespuštěné |

### 9.1 B3 podrobně

- Pravidlo SGT je stejné jako v balíčku Solana Mobile `@solana-mobile/skr-genesis-token` (přečtený zdroj 13. 12.), napsané na čistém RPC jako zbytek backendu (bez nové knihovny): `getTokenAccountsByOwner` (Token-2022, jen účty se zůstatkem > 0, zamrazené se počítají), pak `getMultipleAccounts` mintů po 100; mint je SGT, když jeho `TokenGroupMember.group` i `MetadataPointer.metadataAddress` jsou skupina SGT (`GT22s89n…f99Te`).
- Podpis přihlášení se ověřuje proti adrese, na kterou se pak ptáme na SGT (stejná adresa, klíč z adresy, ne z požadavku).
- Token: `adresa.expirace.mac` (starý, nebo SGT neznámý) nebo `adresa.expirace.1|0.mac`. MAC kryje i příznak: změnit, přidat nebo odebrat ho nejde (testy). Appka token nečte, jen ho posílá.
- Timeout 3 s na celou kontrolu, oba dotazy dohromady (dřív 3 s na každý dotaz, tedy 6 s i víc). Přihlášení se tím prodlouží nejvýš o 3 s.
- Příznak platí do konce platnosti tokenu (30 dní): kdo SGT pošle pryč, má 10 peněženek do dalšího přihlášení.
- Hláška v appce (`wallets`): „A wallet with a Seeker Genesis Token can add ten different wallets, any other wallet one. Remove the new ones and try again.“ Verze appky nezměněna; stará appka (v3, dApp Store) ukazuje dál starou hlášku o deseti peněženkách.
- SQL: `recap_admit` odmítne jen požadavek, který přináší **novou** značku nad limit. Bez toho by účet bez SGT, který dřív přidal 3 peněženky, nemohl otevřít ani svůj starý set.

### 9.2 B4 podrobně

- Klíč `bot:2026:<peněženka>` ve sdílené cache do konce roku, jen při `KEEP_BOT_VERDICTS=1`. Další recap s touto peněženkou skončí jako `bot` s 0 cally.
- Je to nový údaj o peněžence: zapnout až s privacy stránkou.
- Vypnuto: nic se nezapisuje ani nečte navíc (test). Cache, která nejde přečíst nebo zapsat: peněženka se čte znovu jako dnes.

### 9.3 B5 podrobně: prahy (schválené 13. 12.)

| Typ | Práh | Proč |
|---|---|---|
| Denní spotřeba | 50 / 80 / 100 % ze 125 000, každý 1× za den UTC, jen nejvyšší dosažený | podle zadání |
| Měsíční spotřeba | 70 / 90 % ze **470 000** (naše stopka), každý 1× za měsíc | 90 % = 423 000, rezerva 77 000 do plánu |
| Začala čekací fronta | první čekající recap dne, 1× denně | podle zadání |
| Účty s vyčerpaným denním rozpočtem | **≥ 3** účty, které v poslední hodině utrácely a mají ≥ 1 000 callů | 1 je normální člověk, 3 za hodinu už vzor |
| Nové účty | **≥ 100** za hodinu („nový“ = žádný starší recap v DB) | dnešní provoz je jednotky za den |
| 429 od Coingecka | **≥ 20** za 5 minut na jedné instanci | při 450/min by 429 neměly chodit vůbec |
| Selhané recapy | **≥ 10 a zároveň ≥ 10 %** recapů zadaných v poslední hodině | malá čísla nehlásí |

- Zpráva nese jen čísla, např. „Purrfolio Recap: 56 % of today's Coingecko calls used (70,000 of 125,000).“ Nikdy adresu, účet ani token (test kontroluje i logy).
- Každý typ nejvýš 1× za hodinu přes všechny instance (sdílená cache; dvě instance ve stejné chvíli můžou poslat obě). Neodeslaná zpráva se zkusí znovu při další kontrole.
- Počty se z DB ptají nejvýš 1× za 5 minut na instanci (`alert_counts`), když recap začíná nebo končí. 429 se počítají v paměti instance.
- Telegram ani DB nikdy neovlivní recap (test s rozbitými upozorněními: recap doběhne).

### 9.4 B6 podrobně (schválené 13. 12.)

- **Před:** každé `POST /auth/challenge` zapsalo nonce do tabulky `cache` (5 min). Cesta je bez přihlášení, takže kdokoli mohl psát do DB v rychlosti požadavků.
- **Teď:** nonce dělá server: 32 náhodných hex znaků, expirace v ms (12 hex), klíčovaný hash obou (32 hex), celkem 76 písmen a číslic. `/auth/challenge` nic nezapisuje (test: 50 nonce, 0 zápisů).
- `/auth/verify` ověří hash a expiraci (5 min), pak podpis peněženky, a teprve potom zapíše „použito“ (`cache_claim`, řádek v `cache`, drží minutu po expiraci, maže ho `daily_cleanup`). Zápis tak stojí platný podpis. Nonce platí jednou i pro dvě přihlášení naráz (test).
- Podvržený nonce, posunutá expirace, nonce jiného serveru nebo špatný podpis: odmítnuto bez zápisu (test).
- DB nejde zapsat: přihlášení neprojde (500), žádný token.
- Nonce starého druhu (32 hex v DB), vydané těsně před nasazením, projdou ještě jednou. Tu cestu jde po 13. 12. smazat.
- **Limit těla:** 16 KB na všech cestách, větší → 413 `request too large`, i bez hlavičky délky (test). Největší skutečné tělo, přihlášení, má ~1 KB.

### 9.4a Rezervace denního rozpočtu účtu (oprava díry v B2)

- **Díra:** cally se připisovaly až po doběhnutí recapu. Pět recapů jednoho účtu spuštěných naráz vidělo každý 0 utraceno, takže dohromady šlo až 5 000 callů. Test na starém kódu: se zbývajícími 100 cally spálil 200.
- **Oprava:** worker si v `owner_calls` rezervuje denní rozpočet atomicky v SQL (zámek řádku, nikdy přes 1 000 za den) a po skončení vrátí nevyužité.
- **Odchylka od zadání (uživatel ji 13. 12. schválil: „Nech po 100“):** nerezervuje celý zbytek dne najednou, ale **po dílech po 100 callech** a o další si řekne, až díl spotřebuje. Při rezervaci celého zbytku by druhý až pátý souběžný recap téhož účtu dostal 0 a selhal, i když běžný recap potřebuje ~24 callů (třeba když uživatel přidá peněženku, zatímco první recap ještě běží, nebo když se o půlnoci rozjede jeho pět čekajících recapů). Limit 1 000 platí stejně (test: 5 workerů naráz = přesně 1 000, ani o jeden víc).
- Výpadek DB recap nezastaví: platí strop recapu a cally se připíší na konci (testy pro výpadek na startu, uprostřed, při vracení i při připisování).
- Simulace: 5 000 / 5 000 stejných příběhů, max 123 callů. Dotazy do DB na recap zůstávají 3 (kontrola na startu, rezervace, vrácení); 4 doplňující rezervace na 5 000 recapů.

### 9.4b Helius (bod 4)

- Timeout 3 s byl na **každý dotaz** zvlášť a kontrola dělá aspoň dva za sebou (víc, když má peněženka přes 100 Token-2022 tokenů): přihlášení mohlo čekat 6 s i víc. Teď 3 s na **celou kontrolu**; po nich platí „bez SGT“ pro ten pokus a recap se zeptá znovu.
- Selhání (Helius vrátí chybu, 429, nebo neodpoví): přihlášení projde bez příznaku, recap se zeptá znovu, při dalším selhání platí limit 1 pro ten pokus (testy).
- Adresa Heliusu nese API klíč. Síťová chyba nebo timeout uzlu teď nenese svůj vlastní text (pečeť texty chyb loguje), jen metodu a stav (test s klíčem v adrese).
- Komentáře a build notes: uzel je Helius (privacy stránka), veřejný uzel jen záloha při prázdné proměnné.

### 9.5 Rizika B

- **B2:** `owner_calls` ukládá přihlášenou peněženku + den + počet (3 dny). Privacy stránka by ji měla jmenovat stejně jako značky.
- **B2:** opraveno rezervací (§9.4a). Zbývá: rezervace, kterou kvůli výpadku DB nejde vrátit, propadne účtu na ten den (nejvýš 100 callů na worker). Stopka tím drží o kousek dřív, nikdy později.
- **B3:** kontrola jde přes Helius. Když Helius odpoví chybou, 429 nebo do 3 s vůbec, majitel SGT dostane pro ten pokus limit 1 a při dalším recapu se kontrola zopakuje. Adresa Heliusu nese API klíč, proto žádná chyba ani log adresu uzlu nejmenuje (test).
- **B3:** SGT se nedá vyzkoušet v emulátoru; ověřeno testy s byty mintu postavenými podle rozložení Token-2022 a s falešným uzlem. Na živém uzlu jsem nic nevolal.
- **B5:** „nový účet“ je odhad (DB nevede seznam účtů). Účet, jehož starší recapy už `daily_cleanup` smazal, se počítá jako nový.
