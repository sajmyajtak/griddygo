# GriddyGo: cesta do obchodů a co dál

## A. Nutné před vydáním

### Účty a poplatky
- [ ] **Apple Developer Program**: 99 USD/rok. Bez něj nejde ani testovat na iPhonu přes TestFlight.
- [ ] **Google Play Console**: 25 USD jednorázově. Nový osobní účet musí před vydáním projít **uzavřeným testováním**: aspoň 12 testerů po dobu 14 dní (podmínky Googlu ověř při zakládání, mění se).
- [ ] **Expo účet** (zdarma) pro EAS buildy. Bezplatný tarif má omezený počet cloudových buildů za měsíc.
- [ ] **Supabase**: bezplatný projekt se po týdnu bez provozu uspí. Pro ostrý provoz počítej s tarifem Pro (25 USD/měsíc).

### Identita aplikace
- [ ] Definitivní **bundle ID / package name**. Teď je tam zástupné `com.griddygo.app` (v `app/app.json`). Po vydání ho nejde změnit.
- [ ] Ověřit, že název „GriddyGo“ není ochranná známka někoho jiného.
- [ ] Ikona a splash jsou vygenerované (mřížka 3×3 se šipkou). Případně je nahradit profesionální grafikou.

### Povinné náležitosti obchodů
- [ ] **Zásady ochrany soukromí** na veřejné URL. Text je v aplikaci (`app/src/app/privacy.tsx`), ale chybí provozovatel a kontakt (místa `[DOPLNIT]`).
- [ ] **Google Data safety** a **Apple App Privacy**: aplikace zpracovává přesnou polohu (funkce hry), identifikátor účtu a přezdívku. Nic neprodává, nic nesdílí s reklamou.
- [ ] **Smazání účtu**: v aplikaci hotové (Profil → Smazat účet). Google navíc chce webový odkaz, kde jde o smazání požádat.
- [ ] Věkové hodnocení (dotazník v obou obchodech). Hra nemá násilí ani chat, vyjde nízký věk.
- [ ] Screenshoty pro obchody (6,7" a 6,5" iPhone, Android telefon) a popis v češtině i angličtině.
- [ ] Bezpečnostní upozornění „dávej pozor na okolí“ je v onboardingu. Apple a Google to u GPS her rádi vidí.

### Technika
- [ ] **Push notifikace** („útočí na tvůj grid“, „pokladna je plná“) přes `expo-notifications` a databázový trigger nebo Edge Function. Teď se upozornění ukážou jen při otevřené aplikaci.
- [ ] **Přihlášení přes Apple / Google**, aby hráč o postup nepřišel při smazání aplikace nebo výměně telefonu. Supabase umí anonymní účet „povýšit“ (`linkIdentity`). Pozor: když nabídneš Google přihlášení na iOS, Apple vyžaduje i Sign in with Apple.
- [ ] **Mapové podklady**: OpenFreeMap je zdarma a bez klíče, ale bez záruky dostupnosti. Pro ostrý provoz zvážit vlastní hosting (Protomaps / PMTiles na Cloudflare R2, řádově jednotky USD měsíčně) nebo placený MapTiler. Atribuce OpenStreetMap musí zůstat vidět (je tam ikonka „i“).
- [ ] **Bedny na bezpečných místech**: teď padají na náhodné místo v gridu, tedy i do řeky, na dálnici nebo na soukromý pozemek. Vylepšení: posouvat je na chodníky a do parků podle dat OpenStreetMap.
- [ ] Sledování pádů (Sentry) a základní analytika.

## B. Silnější ochrana proti podvádění
- [ ] **Play Integrity API** (Android) a **App Attest** (iOS): server ověří, že mluví s pravou aplikací na pravém telefonu.
- [ ] Na iOS rozpoznat simulovanou polohu (`CLLocationSourceInformation.isSimulatedBySoftware`, iOS 15+). Vyžaduje malý nativní modul.
- [ ] Statistika pohybu: podezřele dokonalé trasy, obsazování v noci ve velkém a podobně. Ruční banování přes tabulku `players`.

## C. Nápady na hratelnost
- **Týmy / klany**: společné území, barva klanu, týmový žebříček.
- **Bonus za souvislé území**: sousedící gridy vydělávají víc. To motivuje bránit celek, ne ostrůvky.
- **Denní úkoly**: „obsaď 3 nové gridy“, „seber 2 bedny“, s odměnou v coinech.
- **Sezóny**: měsíční reset mapy, odměny a odznaky pro nejlepší.
- **Památky**: speciální gridy (náměstí, rozhledny) s vyšším příjmem nebo vzácnými bednami.
- **Zvuky a jemné animace** při obsazení a sebrání bedny.
- **Přátelé** a „útočné výpravy“ ve dvou (rychlejší obsazení, když stojí v gridu víc hráčů týmu).

## D. Monetizace (doporučení: ne pay-to-win)
- Kosmetika: barvy a vzory území, avatary, efekty obsazení.
- Volitelná reklama za odměnu (např. zdvojení obsahu bedny).
- Sezónní „pass“ s kosmetickými odměnami.
- Nákupy v aplikaci přes RevenueCat (jednoduché pro iOS i Android zároveň).
