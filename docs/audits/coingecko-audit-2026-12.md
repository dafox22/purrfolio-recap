# Audit napojení na Coingecko (13. 12. 2026)

Rozsah: E1–E9 podle zadání `docs/prompts/coingecko-audit.md`, kód na `main` @ `37509fd`. Nic se neopravovalo, necommitovalo ani nedeployovalo. Do Supabase se nečetlo ani nezapisovalo, ve skriptech byl jen `MemoryStore` a `MemoryJobStore`.

## 1. Shrnutí

- **Nálezy:** 0 kritických, 2 vysoké, 2 střední, 5 nízkých, 5 info. K tomu 4 produktové otázky. (M1 snížen ze střední na nízkou 13. 12. po kontrole, viz tabulka.)
- **Opraveno 13. 12. (necommitováno, nenasazeno):** H2, L4, I4. Viz §7.
- **Nejhorší nález (H1):** „Longest hold“ ukazuje jako stále držený token, který peněženka už prodala po kouscích pod $5, protože filtr prachu zahodí i prodeje. Na reálné peněžence vyšlo: COINx „held, 324 dní“, ale z řádků API zbývá 0,3 % maxima. Totéž platí pro AAPLx a SPYx. Ovlivňuje to i typy Diamond Paw a Zoomies.
- **Druhý nejhorší (H2):** když selže načtení prvních cen, kategorií a holders nebo nálady (429, 5xx, timeout), chyba se spolkne, recap se uloží jako hotový a do 31. 12. se znovu nepočítá. U crypto age se pak vrátí přesně chyba s $PENGU (datum podle top poolu).
- **Bot cap stojí 85–94 callů** na peněženku, ne 40–50, jak píše `docs/research/wallet-trades.md`. Ve vzorku 3 náhodných obchodníků s $JUP byli 2 boti. Znovu se platí jen pro jinou sadu peněženek nebo po smazání bot jobu (po 2 dnech), ne při každém otevření (M1, opraveno 13. 12.).
- **Ověřeno jako správné:** okna E1 a jejich hrany, stránkování, E2 (jeden top pool, `total_reserve_in_usd` jako součet přes pooly, neznámé adresy se tiše vynechají), E3 (všechna 4 ID kategorií existují, běžné LST a stablecoiny v nich jsou), E4–E7 na 12–16 tokenech, E8, E9 (`days=349` API přijme, i když dokumentace uvádí výčet).
- **Falešný poplach:** adresa USDC v zadání má překlep (`EPjFWJd5…`, správně `EPjFWdd5…`). Se správnou adresou API USDC zná jako `usd-coin` a kód ho počítá jako stablecoin.
- **Spotřeba:** 344 callů podle počítadla skriptů (limit 400). `GET /key` ukázal 1 948 → 2 284 callů za měsíc, tedy +336 za dobu auditu. Rozdíl 8 jsou nejspíš 404 a samotné `/key`. Z toho 179 callů padlo na dva boty.

## 2. Nálezy

Závažnost: **kritická** = uživatel vidí nepravdu nebo recap padá; **vysoká** = nepravda v části případů nebo riziko pro kredity; **střední**; **nízká**; **info**.

| ID | Závažnost | Endpoint / obrazovka | Co je špatně | Důkaz | Dopad na uživatele | Návrh opravy | Cena v callech | Co vyčistit v cache |
|---|---|---|---|---|---|---|---|---|
| H1 | vysoká (návrh v §8, čeká na rozhodnutí) | E1 → `decisions.ts` → Hold (4), karta (Diamond Paw, Zoomies) | Pozice tokenu se počítá jen z rozhodnutí. Rozhodnutí pod $5 (`DUST_USD`) jsou vyřazená dřív, takže prodeje po kouscích pod $5 pozici nesnižují. Token pak vypadá jako „still held“. | Peněženka `4Ccu…bpbo` (2 914 řádků, 1 074 tx, z toho 1 009 tx pod $5; sedí to s `volume_in_usd`, filtr počítá správně). Ze všech řádků zbývá z maxima: COINx 0,003, AAPLx 0,000, SPYx 0,017. Z rozhodnutí: COINx 0,092, AAPLx 1,000, SPYx 0,042. Hranice „prodáno“ je 0,02 (`story.ts:184`, `holdSpans` `story.ts:427`). `buildStory` vrátil `hold: {symbol: "COINx", days: 324, held: true}`. | Obrazovka 4 tvrdí „ten, kterého ses nepustil, 324 dní“ o tokenu, který je prodaný. Týká se peněženek, které prodávají po malých částech, a nákupů nad $5 s prodeji pod $5. Na kartě to může zvednout Diamond Paw a zkreslit Zoomies. | Pozice počítat z čistých toků všech řádků (před filtrem prachu), filtr prachu nechat jen pro počítání obchodů. V `WalletYear` uložit vedle `decisions` kompaktní toky tokenů (`[time, token, delta]` jen pro tokeny typu token, nebo jen časy, kdy pozice klesla pod 2 %). Test: nákup za $12, pak tři prodeje po $4 → hold skončil. | 0 navíc | `wallet:2026:*` drží jen rozhodnutí po filtru, takže už přečtené peněženky toky nemají. Buď je smazat (každá se přečte znovu, 12+ callů), nebo ponechat starý výpočet pro uložené peněženky. Pak zvednout `STORY_VERSION`. |
| H2 | vysoká (**opraveno 13. 12.**, §7) | `recap-jobs.ts` `taste()`, `firstPrices()`, `moods()` → DNA (6), Early (7), Mood (2b), Crypto age (5) | Všechny tři části spolknou libovolnou chybu (`catch { return {} / new Map() }`, `recap-jobs.ts:340`, `358`, `369`), včetně 429 nebo 5xx po 5 pokusech, timeoutu a `CallCapError`. Příběh se uloží jako `ready` s aktuální `STORY_VERSION` a `start()` ho do 31. 12. vrací znovu bez přepočtu (`recap-jobs.ts:124-126`, `findFresh(…, 0)`). | Kód plus test „without the mood chart the recap is still ready“ (`test/recap-jobs.test.ts:339`). Naživo se to nestalo, žádný call neselhal. Bez prvních cen `launchOf` spadne zpět na `poolCreatedAt`: PENGU, BONK, RAY, JTO, W a WETH mají dnes top pool z 1. 5. 2026 (živá odpověď E2). | Při výpadku nebo 429 v pár sekundách skládání příběhu chybí uživateli do konce roku DNA, Early nebo nálada, nebo vidí znovu „tvůj vkus je z 2026“ (chyba s $PENGU). Počet takových recapů se dá zjistit jen z logů Vercelu (řádky „first prices were not loaded“, „token categories and holders were not loaded“, „market mood was not loaded“). | Rozlišit „nemám data“ od „nepodařilo se“. Při chybě uložit příběh s příznakem `partial` (nebo `version` −1), aby `start()` při dalším otevření přepočítal jen příběh; peněženky jsou v cache, takže to stojí jen chybějící cally. `CallCapError` nechat jako záměrné vynechání. Test: `firstPrices` vrátí 500 → druhé otevření recapu přepočítá věk. | ~0; při opakování jen chybějící cally | Dotčené joby: podle logů je smazat, nebo zvednout `STORY_VERSION` (přepočítá všechny příběhy, peněženky se nečtou znovu). |
| M1 | nízká (kredity; původně střední, opraveno 13. 12.) | E1 `trades.ts` bot pravidla | Pravidlo `MAX_ROWS_PER_YEAR = 25 000` potřebuje nejméně 84 stránek po 300. Starší okna běží paralelně a `stop` se kontroluje jen mezi stránkami. Verdikt bot se do sdílené cache peněženek neukládá („A wallet that trades like a bot is not kept“). **Oprava původního tvrzení:** opakovaná platba nenastává při každém otevření. `start()` najde uložený job se statusem `bot` (`findFresh` vyřazuje jen `failed`) a vrátí ho bez callu. Znovu se platí jen když stejnou bot peněženku obsahuje **jiná sada** peněženek (jiný klíč jobu), nebo když `daily_cleanup` bot job po 2 dnech smaže (nemá příběh, `schema.sql` `j.status <> 'ready'`). | Živě: `GW4A…rsMC` stál 85 callů, `4CRq…PELA` 94 callů, oba `BotCapError`. Na serveru je `maxConcurrent` 8 (ve skriptu 3), takže to bude spíš víc. `wallet-trades.md` uvádí ~40–50. | Jedno rozpoznání bota stojí ~90 callů místo ~40–50. Znovu jen pro jinou sadu peněženek nebo po 2 dnech. | Uložit verdikt `wallet:2026:{addr} = {bot: true}` do konce roku (**počká na větu na privacy stránce**, Foxy 13. 12.). Volitelně odhadnout roční počet řádků dřív: když nejnovější okno má víc než N stránek, nečíst ostatní okna. Do té doby opravit ~40–50 v `wallet-trades.md` na ~85–95. | −85 na každé další rozpoznání téže peněženky | nic |
| M2 | střední | E2 + E3 → `kindFinder` → rozhodnutí, Standing (8), Age (5), DNA (6), Top (3) | LST bez `coingecko_coin_id` se bere jako „token“: SOL → LST je pak „buy“ a LST se objeví ve Still standing, Crypto age a DNA „other“. | Peněženka #0: compassSOL (`coinId: null`, onchain tag „Someones Thing“, pool 2024-04-22) mezi 12 picky ve Standing a mezi 15 tokeny v Age. Listované LST (mSOL, jitoSOL, bSOL, INF…) fungují: v `liquid-staked-sol` jich je 30. | Staking do malých LST (Sanctum) se počítá jako nákup tokenu, posouvá věk a DNA, kartu „tokens“ i Survivor. | Doplnit rozpoznání podle ceny: token bez coin id, jehož `price_usd` je 0,95–1,6× cena SOL a symbol končí na `SOL`, je „sol“. Případně statický seznam Sanctum LST mintů. Produktové rozhodnutí, jak přísné to má být. | 0 | `wallet:2026:*` drží `type` rozhodnutí, ten se nezmění bez nového čtení peněženky. Části příběhu, které volají `kindOf` (top, age, standing, DNA), opraví zvednutí `STORY_VERSION`. |
| M3 | střední | E1 `include_anomalous` | API ve výchozím stavu vrací jen neanomální obchody (dokumentace: `include_anomalous` default false). Kód parametr neposílá, takže `Trade.anomalous` a `Decision.anomalous` jsou vždy false a logika „anomální obchod se nepočítá jako prach“ (`decisions.ts:107`) je mrtvá. | Živě, stejný den stejné peněženky: bez parametru 234 řádků, s `include_anomalous=true` 241 řádků, z toho 7 označených. | Asi 3 % skutečných swapů peněženky chybí: počty obchodů, první obchod, holdy. Dopad je obvykle malý. | Rozhodnout: buď posílat `include_anomalous=true` (kód s příznakem počítá), nebo mrtvou logiku smazat a v komentáři uvést, že anomální obchody API vynechá. | 0 | Bez nového čtení peněženek se nic nezmění. |
| L1 | nízká | Hold, Early, Standing a cache do konce roku | „Today“ v obrazovkách znamená den prvního čtení: holders z `info:` do konce roku, „still trades“ z faktů v den sestavení příběhu, recap a peněženka zmrazené do 31. 12. Poslední bod čáry Early má ale datum `now` sestavení příběhu (`story-early.ts:75`). | Kód, build notes §23. | Při přepočtu (nová `STORY_VERSION`) bude čára končit dnešním datem s počtem holderů z prvního čtení, i když může být týdny starý. Hold „still held, today“ se v prosinci nezmění. | Poslední bod čáry datovat časem čtení info (uložit `readAt` do `TokenInfo`), nebo přidat drobný text „as of …“. | 0 | `info:*` drží počty bez data; potřebuje nový klíč nebo smazání. |
| L2 | nízká | E8 `Market.load()`, E9 `moods()` | `solYear` volá `get()` bez counteru, takže call není v `JOB_MAX_CALLS` ani v denních počtech (`usage`). U `moods` se call přičte jen prvnímu jobu, ostatní čekají na stejný promise. | `market.ts:115`, `market.ts:127`. | Denní stopka je o pár callů nepřesná. Zanedbatelné: 1 call za 12 h. | Předat counter nebo přičítat do usage zvlášť. Nebo jen zdokumentovat. | 0 | nic |
| L3 | nízká | E1 `yearWindows` vs. časová zóna telefonu | Okna jsou v UTC. Pro zóny UTC+ se nikdy nepřečtou první hodiny 1. 1. místního času (31. 12. 2025 UTC). Pro zóny UTC− se nepřečte večer 31. 12. 2026 místního času (už 2027 UTC). | `trades.ts:52-61`; příběh místní rok filtruje správně (`story.ts` `localTime(...).year !== input.year`). | První obchod nebo aktivita na samých okrajích roku chybí. V prosinci 2026 se to netýká (peněženky jsou zmrazené dřív). | Okna začít 31. 12. 12:00 UTC předchozího roku a končit 1. 1. 14:00 UTC následujícího. Příběh místní rok stejně filtruje. | +0–1 call na peněženku | `wallet:2026:*` čtené v lednu 2027. Teď nic. |
| L4 | nízká (**opraveno 13. 12.**, §7) | E4–E7 `TokenInfos.ask()` | 400 se bere stejně jako 404, tedy jako „prázdná odpověď“, a ukládá do konce roku. Kdyby Coingecko změnil parametry (např. zakázal `interval=daily`), uložilo by se `{at: null}` nebo `[]` pro všechny coiny až do 31. 12. | `token-info.ts:102`. Dnes všechny parametry fungují (živě 16× `market_chart`, 12× `/coins/{id}`, 4× `holders_chart`, 12× `info`). | Teď žádný. | 400 neukládat (vrátit `null` bez zápisu do cache), nebo ukládat jen 404. | 0 | nic |
| I1 | info | E2 | V reálné odpovědi `tokens/multi` chybí `last_trade_timestamp`, přestože je v dokumentaci i v `PROGRESS.md`. `launchpad_details` u žádného z 26 tokenů nebylo. `DnaTokenInput.fromPumpFunLaunchpad` se nikde neplní. | Klíče atributů z živé odpovědi: `address,name,symbol,decimals,image_url,coingecko_coin_id,total_supply,normalized_total_supply,price_usd,fdv_usd,total_reserve_in_usd,volume_usd,market_cap_usd`. | žádný | Opravit poznámku v `PROGRESS.md`; mrtvé pole smazat nebo naplnit. | 0 | nic |
| I2 | info | E2 → Standing | 25 z 390 tokenů peněženky #0 (6 %) má likviditu ≥ $1 000 a nulový objem za 24 h, takže „Gone“. Tohle je otevřená otázka č. 10 ve „Waiting on Foxy“. | Živá data, peněženka #0. | viz otázka | viz §5 | 0 | `token:*` (12 h, samo vyprší) |
| I3 | info | E2 | Podvodné tokeny se symbolem `SOL` (bez coin id, např. `7uDR…Eray`, likvidita ~$10k) se berou jako token a zobrazí se jako „$SOL“ v Top, Standing a Age. | Peněženka #0. | Vzácné a matoucí. | V `rankTokens`, `age` a `standing` nevypisovat token bez coin id se symbolem SOL/USDC/USDT, nebo ho označit. | 0 | nic |
| I4 | info (**opraveno 13. 12.**, §7) | E1 hrany oken | `from` i `to` jsou na úrovni sekund **inkluzivní**. Dřívější zjištění „to je exkluzivní“ platí pro data ve tvaru dne. Obchod přesně na hraně oken přijde dvakrát a deduplikace podle `id` ho správně spojí (`trades.ts:113-119`). Nic se neztrácí. | Živě: řádek v čase t vrátil dotaz `from=t` i dotaz `to=t`. | žádný | Opravit komentář v `trades.ts:4` a fake v `test/recap-jobs.test.ts:95` (`< to` → `<= to`), přidat test „řádek na hraně oken se počítá jednou“. | 0 | nic |
| I5 | info | E9 | Dokumentace uvádí `days` jen jako výčet (1, 7, 14, 30, 90, 180, 365, max). API ale přijme i 349. Dnešní den v datech není, poslední bod je včerejšek (dostupný od ~03:00 UTC). | Živě: `days=349` → 200, 349 řádků; `days=365` → 365; `days=max` → 851 od 14. 8. 2024. | žádný | Pro jistotu posílat `days=365` (do 31. 12. stačí) a v lednu `max`. | 0 | nic |

## 3. Předpoklady v kódu

| Endpoint | Předpoklad | Zdroj v kódu | Stav |
|---|---|---|---|
| E1 | okno max. 30 dní, `from` a `to` spolu | ověření 9. 12. | ověřeno (dokumentace) |
| E1 | `to` je exkluzivní | ověření 9. 12. (na úrovni dne) | **vyvráceno** pro sekundy (I4), bez dopadu |
| E1 | řádky od nejnovějších, `meta.next_cursor` | ověření 9. 12. | ověřeno živě |
| E1 | `tx_from_address` je u vlastních obchodů peněženka | ověření 9. 12. | ověřeno (2 914/2 914); DCA a limit ordery **neověřeno** |
| E1 | `is_anomalous` přijde u anomálních řádků | nic | **vyvráceno**: bez `include_anomalous` nepřijdou vůbec (M3) |
| E1 | víc řádků se stejným `tx_hash` = jeden swap s routou | ověření 9. 12. | ověřeno (1–6 řádků na tx) |
| E1 | 25 000 řádků za rok ≈ levný bot cap | nic | **vyvráceno** (M1) |
| E2 | `top_pools` dává všechny pooly | původní kód | **vyvráceno** 13. 12., opraveno v `37509fd` (jeden pool, potvrzeno na 26 tokenech) |
| E2 | `total_reserve_in_usd` je přes všechny pooly | `tokens.ts:34` | ověřeno (dokumentace) |
| E2 | neznámá adresa v batchi nic nerozbije | `tokens.ts:102` | ověřeno: 200, adresa jen chybí |
| E2 | adresa se vrací ve stejném zápisu | `byAddress` | ověřeno; zápis malými písmeny API nezná a vynechá |
| E2 | `missing.png` znamená bez loga | `tokens.ts:157` | neověřeno (ve vzorku 25/390 bez https loga) |
| E3 | ID kategorií existují | nic | ověřeno (`/coins/categories/list`) |
| E3 | seznam stablecoinů se vejde do 10 stránek | `tokens.ts:119` | ověřeno: 416 stablecoinů, 30 SOL, 5 callů |
| E3 | běžné LST a stablecoiny jsou v seznamech | nic | ověřeno pro listované; neplatí pro nelistované LST (M2) |
| E4 | `holders.count` je k dispozici | „beta“ | ověřeno pro 27/27 tokenů vzorku |
| E4 | neznámý token = 404 → prázdné | `token-info.ts:102` | ověřeno |
| E5 | `categories` je pole řetězců | dokumentace | ověřeno |
| E6 | týdenní body, ISO čas, od ~10/2024 | PROGRESS | ověřeno (rozestupy 7 dní, vzestupně, JUP od 2024-10-07) |
| E7 | `days=max&interval=daily` funguje a první bod = start | 13. 12. | ověřeno na 16 coinech včetně BTC (2013-04-28) |
| E7 | neznámý coin = 404 → `null` | kód | ověřeno |
| E8 | rozsah ~1 rok = denní body | PROGRESS | ověřeno (dokumentace + 12 měsíců čáry) |
| E9 | časy v ms, 00:00 UTC, vzestupně | kód | ověřeno |
| E9 | koše 0–30 / 31–45 / 46–55 / 56–70 / 71–100 | dokumentace | ověřeno (dokumentace, 0 neshod s `moodOf` na 365 dnech; hrany 30/31 viděny, 45/55/70 v datech nebyly) |
| E9 | `days=N` pokryje 1. 1. | `market.ts:135` | ověřeno (346 dní 2026, 1. 1.–12. 12.) |

## 4. Rozdíly fake vs. realita (`backend/test`)

| Test | Rozdíl | Test, který by to chytil |
|---|---|---|
| `recap-jobs.test.ts:95` (fake wallet trades) | `to` je ve fake exkluzivní, v reálu inkluzivní. Fake nezná `include_anomalous` a vždy vrací `is_anomalous: false`. | „řádek na hraně oken se počítá jednou“; „fake bez `include_anomalous=true` vynechá anomální řádky“ (rozhodne M3). |
| `story.test.ts:196-222` (hold) | Fake obchody jsou všechny nad $5, prodej po kouscích pod $5 v testech není. | H1: nákup $12, tři prodeje po $4 → `held: false`. |
| `recap-jobs.test.ts:339` | Test hlídá, že výpadek nálady recap nezastaví, ale ne to, že se neúplný příběh drží do konce roku. | H2: výpadek `firstPrices` → druhé `start()` přepočítá příběh. |
| `recap-jobs.test.ts:221` (bot 25 000 řádků) | Hlídá verdikt, ne cenu a opakování. | M1: druhý `start()` s bot peněženkou nestojí žádný call. |
| `tokens.test.ts` | Tvar odpovídá realitě (1 top pool, `included`). Fake nemá LST bez coin id. | M2: token se symbolem `xSOL`, bez coin id, s cenou ≈ SOL. |
| `token-info.test.ts:18` | Holders chart fake je sestupně, reál vzestupně. Kód řadí, takže v pořádku. Reál má navíc `distribution_percentage` a `last_updated`. | — |
| `market.test.ts` | Tvar F&G sedí. | — |

Návrh fixtures pro `backend/test/fixtures/` (jen po vašem souhlasu, bez adres peněženek): zkrácená odpověď `tokens/multi` pro PENGU a JUP (top pool z 1. 5. 2026 vs. 2024), `holders_chart` pro SKR (5 bodů), `fear_and_greed_chart` (5 řádků kolem hran 30/31), `market_chart` PENGU (první 3 body). Surové odpovědi jsou ve scratchpadu session, ne v repu.

## 5. Otevřené produktové otázky

1. **Launch cross-chain a bridged tokenů.** RENDER (2020) a HNT (2020) jsou datované první cenou na jiném řetězci, GEOD první cenou na Polygonu (2023). Bridged WETH (Wormhole) má rok 2022, tedy start bridge, ne 2015 jako ETH. A xStocks mají 2025, tedy start tokenizace. Je „launch“ start tokenu na Solaně, nebo start aktiva? Kód dnes bere nejdřívější cenu daného coin id.
2. **„Gone“ při likviditě bez objemu** (I2, otevřená otázka č. 10): 6 % tokenů vzorku.
3. **Zmrazení do konce roku** (L1, build notes §23): recap otevřený 13. 12. neukáže obchody 13.–31. 12. a hodnoty „today“ jsou z prvního čtení. Má se to někde říct uživateli?
4. **Nelistované LST** (M2): mají se počítat jako SOL (staking), nebo jako tokeny?

## 6. Co jsem neověřil a proč

- **DCA a limit ordery** (`tx_from_address` ≠ peněženka, `PLAN_GAP_SECONDS`): ve vzorku žádná taková peněženka (0 z 2 914 řádků). Pořád otevřený bod č. 2 ve „Waiting on Foxy“.
- **Chování při 429, `retry-after` a nad měsíční kredity**: nevyvolával jsem, protože rate limit sdílíme s produkcí. Kód je přečtený (`coingecko.ts:91-99`: 429 a 5xx se opakují 5×, `retry-after` max. 30 s, 4xx se neopakuje). Dokumentace `retry-after` nezmiňuje.
- **`SupabaseStore` a uložené hodnoty v produkci**: zakázáno. Ze SQL (`cache_set` a `cache_get`, `schema.sql:66-82`) plyne, že JSON `null` by se vrátil jako „mám“. Kód ale `null` nikdy neukládá (`{at: null}`, `[]`), takže to v pořádku je.
- **DNA, Early a Card na peněžence s mnoha tokeny pod limitem rozpočtu**: peněženka #0 má 390 tokenů, ale jen 15 v rozhodnutích. Celý příběh prošel (55 callů), ruční kontrola: první obchod (COINx, 23. 1. 12:48 Praha, extreme fear 28) ✓, crypto age (průměr 2024,2 → 2024, nejstarší WETH 2022, nejmladší SKR 2026) ✓, Early (COINx, nejbližší týdenní snímek 26. 1. = 1 536 → „1 500“, dnes 14 991 → 9×) ✓, DNA (infra 37, rwa 8, defi 6, other 9 z 60 → 85 % ≥ 70 %) ✓, Standing 12/12 ✓, Hold ✗ (H1). Druhá peněženka s recapem nebyla, protože obě další ze vzorku byli boti.
- **Hrany nálady 45/55/70**: v datech roku nebyly. Kód každopádně bere slovo z API (`toMoods`), `moodOf` jen jako zálohu.
- **Mobil** (loga, attribution, čára SOL): jen čtení kódu. Loga se načítají z `coin-images.coingecko.com`, což je ve vzorku 365/390 tokenů.
- **Chování 1. 1. 2027 naživo**: jen podle kódu. Cache `wallet:2026`, `info:` a další vyprší 1. 1., joby se pak znovu použijí jen 12 h (`recap-jobs.ts:124`), takže v lednu se recapy počítají znovu za celý rok (L3 se tím týká jen ledna). `moods` a `sol` se dotazují s `RECAP_YEAR = 2026`, to je správně.

## 7. Opraveno 13. 12. (H2, L4, I4)

Necommitováno, nenasazeno, bez živých callů. `STORY_VERSION` zůstává 15.

**H2: neúplný příběh se nedrží do konce roku**
- `Story.partial?: true` (`story.ts`). Nastaví se, když `firstPrices()`, `taste()` nebo `moods()` v `recap-jobs.ts` skončí chybou, která není `CallCapError`: 429 nebo 5xx po 5 pokusech, síťová chyba, 400, chyba cache. „Nemám data“ (404 → prázdná odpověď) chybou není. `CallCapError` zůstává záměrné vynechání: příběh je celý, bez `partial`, a v logu je řádek „… were left out at the ceiling of calls“.
- `start()` najde `ready` job s `story.partial` a stejnou `STORY_VERSION` a **znovu otevře týž job** (`JobStore.reopen`): status `queued`, `done`, `rows` a `claims` na 0. Nový job nevzniká, `admit` se neptá a `created_at` se nemění. Do limitu 5 nových recapů denně se to proto nepočítá. Úprava `admit` nebyla potřeba.
- Peněženky a token facts přijdou z cache, zaplatí se jen to, co minule selhalo (v testu přesně 1 call).
- `reopen` je podmíněný (`status = 'ready'`, v Supabase jako součást `update … where`), takže ze dvou souběžných otevření ho překlopí jen jedno.
- Selže-li i nový pokus, job se vrátí na `ready` se starým příběhem a zkusí se při dalším otevření. Nespadne do `failed`, takže uživatel o recap nepřijde.
- **Strop přepočtů (doplněno 13. 12.):** `MAX_PARTIAL_TRIES = 3`. Počítadlo `story.partialTries` je uložené v příběhu (`jsonb`, bez změny schématu). Zvýší se při každém přepočtu, který skončí znovu neúplný, i při přepočtu, který úplně selže. Při 3 už `start()` job znovu neotevře a vrátí příběh tak, jak je: bez načítání a bez callu. Když přepočet uspěje, počítadlo zmizí spolu s příznakem `partial`. Když u jednoho coinu Coingecko vrací chybu trvale, stojí to nejvýš 3 přepočty po jednom callu (s opakováními 5 požadavků).
- Druhé sestavení se nepočítá jako další recap v `usage.recaps`. Log: `recap ready partial: …` a `recap ready again: …`.
- Bez změny schématu, `story` je `jsonb`. Aplikace pole `partial` nečte.
- **Ranní úklid (doplněno 13. 12.):** job je během přepočtu `queued`. Původní `daily_cleanup` mazal každý job starší než 2 dny se statusem jiným než `ready`, takže kdyby worker umřel, uživatel by dostal nový recap přes `admit`. Pravidlo je teď `or (j.status <> 'ready' and j.story is null)`: job s příběhem se do konce roku nemaže, i když zrovna není `ready`. Ověřeno lokálně v PGlite na celém `schema.sql` (11 druhů jobů, před i po 31. 12., práva funkce). Jediný rozdíl proti původnímu pravidlu jsou joby s příběhem, které nejsou `ready`.
- **Co tahle oprava nespraví:** příběhy uložené před nasazením, kterým tiše chyběla část. Příznak `partial` nemají. Najít je jde jen v logu Vercelu (řádky „… were not loaded“), opravit smazáním jobu nebo zvednutím `STORY_VERSION`.

**L4:** `TokenInfos.ask()` bere jako prázdnou odpověď jen 404. Ověřeno živě: neznámý token `/info` i neznámý coin `/market_chart` vrací 404. Odpověď 400 se vyhodí jako chyba a do cache se nic nezapíše. Příběh je pak `partial` a příště se zeptá znovu.

**I4:** komentář v `trades.ts` popisuje, že `from` i `to` jsou inkluzivní na sekundu. Fake v `test/recap-jobs.test.ts` filtruje `<= to`. Nový test ověřuje, že řádek přesně na hraně dvou oken přijde dvakrát a počítá se jednou.

**Testy:** 129 prochází (121 + 8 nových). Nové testy:
- neúplný příběh se přepočítá na stejném jobu, 1 call, PENGU 2024, `admit` jen jednou;
- selhání při přepočtu ponechá původní příběh;
- trvalá chyba ceny: 3 přepočty, další otevření bez callu;
- přepočet, který úplně selže, se počítá jako pokus;
- dvě souběžná otevření udělají jeden přepočet;
- strop callů není partial;
- 400 se neukládá;
- řádek na hraně oken.

`tsc --noEmit -p backend` čistý.

## 8. Návrh k H1 (nic není implementováno)

**Cíl:** pozice tokenu počítat ze všech obchodů, prodeje pod $5 tedy zahrnout. Počty (aktivita, top tokeny, první obchod, DNA, karta, „Not much data“) nechat bez obchodů pod $5 jako dnes.

**`decisions.ts`:** `toDecisions` drobná rozhodnutí nezahodí, jen je označí. `Decision` dostane `dust?: true` (pod `DUST_USD`, ne anomální, posouzené až po sloučení plánu, jak je to dnes). Poslední řádek `toDecisions` se změní z `filter(...)` na `map(d => d.usd < DUST_USD && !d.anomalous ? { ...d, dust: true } : d)`.

**`WalletYear` (`recap-jobs.ts`):**
```ts
interface WalletYear {
  rows: number
  // Všechna rozhodnutí roku, drobná s `dust: true`. Chybí-li `version`, je to starý tvar bez drobných.
  decisions: Decision[]
  version?: 2
}
```
`keepWallet` ukládá `version: 2`. `keptWallet` u záznamu bez `version: 2` volí jednu ze dvou možností (rozhodnete vy):
- (a) peněženku přečte znovu (cena níže),
- (b) použije ho jako dnes, takže H1 platí jen pro nově čtené peněženky.

**`recap-jobs.ts` a `story.ts`:**
- `summary`, `MIN_TRADES`, `countDays`, `traded` (tokeny pro facts, info a první ceny) berou jen rozhodnutí bez `dust`, takže se nezaplatí žádný call navíc za tokeny, které se obchodovaly jen drobně.
- `buildStory` dostane obě množiny. Všechny obrazovky dostanou `counted = decisions.filter(d => !d.dust)`, jen `holdSpans` dostane všechna.
- `holdSpans` otevírá pozici jen nákupem bez `dust` (tokeny jen z drobných obchodů tak hold nezaloží, a není tedy potřeba jejich ticker), ale **drobné nákupy a prodeje upravují už otevřené pozice**.
- Test: nákup za $12, tři prodeje po $4 → `held: false`, span končí třetím prodejem.

**Velikost v cache:** peněženka #0 by měla ~1 066 rozhodnutí místo 57 (1 009 drobných tx). Pro běžnou peněženku je rozdíl malý. U peněženek blízko bot limitu (~25 000 řádků) až několik MB na položku (Supabase free 500 MB, build notes §23). Úspornější varianta: drobná rozhodnutí ukládat jen pro tokeny, které mají aspoň jedno rozhodnutí bez `dust`, protože jiná hold nezmění.

**Cena znovu přečíst uložené peněženky (varianta a):**
- Za peněženku: počet 30denních oken (v prosinci 12) + další stránky (`ceil(řádky okna / 300) − 1` za okno) + token facts, které nejsou v 12h cache (`ceil(nové tokeny / 50)`) + případně `kinds` (5 callů jednou za den pro všechny).
- Naměřeno: peněženka se 2 914 řádky stála 18 callů za obchody + 8 za facts (390 tokenů). Tichá peněženka stojí 12. Průměr 17 recapů z 10. 12. byl 23 callů za celý recap.
- Odhad: **~13–25 callů na peněženku**, celkem `počet klíčů wallet:2026:* × ~20`. Počet klíčů se zjistí v Supabase dotazem `select count(*) from cache where key like 'wallet:2026:%' and expires_at > now();`. Ten jsem nespouštěl (Supabase je mimo audit).
- Při 1 000 uložených peněženkách je to ~20 000 callů, tedy 4 % měsíčního plánu. Platí se postupně, při dalším otevření recapu. Hotové recapy se ale neotevřou znovu, dokud se nezvedne `STORY_VERSION`, ta je pak nutná. Peněženky by se pak četly při otevření každého recapu, který je obsahuje.
