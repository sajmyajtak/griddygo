# GriddyGo: herní design

Všechna čísla jsou na dvou místech a musí se shodovat:

- `app/src/core/balance.ts` (klient a offline demo)
- funkce `gg_config()` v `supabase/migrations/20261209000000_griddygo_init.sql` (server, ten rozhoduje)

Klient si při přihlášení stáhne konfiguraci ze serveru, takže balanc online hry se dá měnit jen na serveru, bez nové verze aplikace.
Test serveru „config matches DEFAULT_BALANCE“ hlídá, že se obě místa neliší.

## Grid

- Svět je rozdělený na čtverce podle dlaždic mapy (Web Mercator) na **zoomu 18**.
  V Česku má grid zhruba **98 × 98 m**, takže ho projdeš asi za minutu.
  Velikost je kompromis: menší grid by kvůli nepřesnosti GPS (±10–20 m) „blikal“, větší by se obsazoval moc snadno.
- Každý grid má jednoznačné číslo `id = x * 262144 + y`, které počítá telefon i server stejně.
- Realtime aktualizace chodí po **regionech** (16 × 16 gridů, zhruba 1,6 km). Telefon poslouchá jen regiony, které má na obrazovce.

## Obsazování

1. Vstoupíš do gridu, který není tvůj. Na okraji je tolerance 8 m.
2. Telefon pošle serveru polohu a server spustí odpočet.
3. Musíš v gridu **vydržet** celý čas. Když odejdeš, obsazování se zruší.
4. Po uplynutí času server znovu zkontroluje polohu a grid převede na tebe.

| Situace | Čas |
| --- | --- |
| Šedý (volný) grid | **5 s** |
| Cizí grid | `(15 + 15·(level−1) + 4·posádka·síla_obránce) / síla_útočníka` s, minimálně 8 s, maximálně 10 min |

Síla armády je `1 + 0,15·(úroveň−1)`, tedy úroveň 1 = ×1,00 a úroveň 10 = ×2,35.

Příklady (obě armády na úrovni 1, pokud není uvedeno jinak):

| Cizí grid | Čas obsazení |
| --- | --- |
| level 1, bez posádky | 15 s |
| level 2, 5 vojáků | 50 s |
| level 3, 10 vojáků | 85 s |
| level 5, 40 vojáků, obránce armáda 5 | 331 s (útočník s armádou 5: 207 s) |
| level 5, 60 vojáků, obránce armáda 10 | 10 min (strop; útočník s armádou 10: 272 s) |

Když obránce během útoku pošle do gridu posily, čas se útočníkovi na konci přepočítá.

Po převzetí:

- grid klesne o **1 level** (minimálně na 1),
- posádka obránce **padne** (posádka = 0),
- nový majitel má na grid **10 min ochranu**, takže ho nikdo nemůže hned vzít zpátky,
- původní majitel dostane upozornění „přišel jsi o grid“. Upozornění „někdo útočí“ chodí nejvýš jednou za 5 minut.

## Ekonomika

**Příjem z gridu** podle levelu:

| Level | Coinů za hodinu | Cena upgradu na tento level | Max. posádka |
| --- | --- | --- | --- |
| 1 | 1 | – | 20 |
| 2 | 2 | 10 | 30 |
| 3 | 3 | 25 | 40 |
| 4 | 5 | 60 | 50 |
| 5 | 8 | 150 | 60 |

- Příjem padá do **pokladny**, ze které ho vybereš klepnutím. Pokladna se plní nejvýš **24 hodin**, aby se vyplatilo hru otevírat.
- Při ztrátě gridu se ti příjem z něj do té chvíle započítá.
- Upgrade gridu jde odkudkoli. Stačí, že je grid tvůj.

**Armáda** (úrovně 1–10). Ceny upgradů: 30, 60, 120, 200, 320, 500, 750, 1100, 1600 coinů.
Silnější armáda obsazuje cizí gridy rychleji a tvoje posádky lépe brání.

**Vojáci:**

- nový hráč začíná s **10 coiny a 5 vojáky**,
- voják se dá koupit za **3 coiny**,
- **poslat posádku** do vlastního gridu jde i na dálku,
- **stáhnout vojáky** z gridu jde jen na místě, tedy když v gridu stojíš.

## Bedny

- Každých **30 minut** se na mapě objeví nové bedny, zhruba v **7 %** gridů, na náhodném místě uvnitř gridu.
- Rozmístění se počítá deterministicky ze souřadnic a času, takže všichni hráči vidí stejné bedny a server je nemusí ukládat.
- Sebrat bednu jde do vzdálenosti **40 m**. Každý hráč může stejnou bednu sebrat jednou.

| Bedna | Šance | Obsah |
| --- | --- | --- |
| Běžná | 70 % | 2–4 vojáci |
| Vzácná | 25 % | 6–10 vojáků |
| Epická | 5 % | 15 vojáků + 20 coinů |

## Ochrana proti podvádění

Rozhoduje vždy server. Telefon jen posílá polohu.

- **Falešné GPS:** Android hlásí „mock location“ a server takovou polohu odmítne.
- **Přesnost:** poloha s nepřesností nad **50 m** se ignoruje.
- **Teleporty:** pohyb rychlejší než **9 m/s** (asi 32 km/h, s rezervou 60 m na skoky GPS) zamkne obsazování. Zámek trvá tak dlouho, jak dlouho by tu vzdálenost šel chodec (5 s až 10 min). Jízda autem ani „přeskakování“ po mapě tedy nefunguje.
- **Čas obsazení** měří server a na konci znovu ověří polohu.
- **Souběh:** když dva hráči dokončí obsazení stejného gridu najednou, vyhraje první. Druhý dostane „grid mezitím obsadil někdo jiný“.
- Tabulky jsou pro klienta zamčené (RLS). Všechno jde přes serverové funkce `gg_*`.

Co server **neumí** poznat: hráče, který na iPhonu použije upravený (jailbreak) telefon nebo GPS spoofer přes počítač.
Řešení je až v pokročilých metodách (Play Integrity / App Attest, statistika pohybu). Viz [ROADMAP.md](ROADMAP.md).

## Nápady k vyladění

- Velikost gridu (zoom 18) lze změnit, ale jen před spuštěním: změna by rozbila existující gridy.
- Pokud se bude hrát hlavně na vesnici, kde je málo hráčů, může dávat smysl víc beden nebo pasivní příjem i za neobsazené území kolem.
- Sezóny: jednou za čas reset mapy s odměnami pro nejlepší.
