# GriddyGo: zprovoznění

## 1. Server (Supabase)

Supabase má bezplatný tarif, který na testování a první hráče stačí.

1. Na [supabase.com](https://supabase.com) si založ účet a nový projekt (region nejlépe **Central EU (Frankfurt)**).
2. **Databáze:** v projektu otevři **SQL Editor**, vlož celý obsah `supabase/migrations/20261209000000_griddygo_init.sql` a spusť ho (Run).
   Druhá možnost je Supabase CLI:
   ```bash
   npx supabase login
   npx supabase link --project-ref <id-projektu>
   npx supabase db push
   ```
3. **Anonymní přihlášení:** Authentication → Sign In / Providers → zapni **Allow anonymous sign-ins**.
   Hráč tak může hrát hned, bez registrace. Doporučuji zapnout i **CAPTCHA** (Authentication → Attack Protection), aby si nikdo nevyráběl tisíce účtů.
4. **Realtime:** Realtime → Settings. Hra posílá změny gridů přes **veřejné** broadcast kanály `region:*`, takže volba „Allow public access“ musí zůstat zapnutá (nesmí být nastaveno jen „private channels only“).
   Kdyby realtime nefungoval, hra se každých 15 s obnoví sama, jen pomaleji.
5. **Klíče:** Project Settings → API. Zkopíruj **Project URL** a **publishable key** (u starších projektů „anon public“ klíč).
   Tenhle klíč je veřejný a patří do aplikace. **Nikdy** do aplikace nedávej `service_role` / secret klíč.

## 2. Aplikace

```bash
cd app
cp .env.example .env
# do .env doplň EXPO_PUBLIC_SUPABASE_URL a EXPO_PUBLIC_SUPABASE_KEY
npm install
```

Bez `.env` aplikace běží v **offline demu** s boty. Hodí se na ladění grafiky a ovládání.

### Web (nejrychlejší vyzkoušení)

```bash
npm run web
```

V prohlížeči zvol **Zkusit simulaci**. Postavička pak chodí tam, kam klepneš do mapy.

### Telefon

Mapa (MapLibre) je nativní modul, takže **Expo Go nestačí**. Potřebuješ vlastní „development build“, což je jednorázová instalace a pak se kód načítá živě.

**Varianta A: přes EAS (cloud, nepotřebuješ Android Studio ani Mac)**

```bash
npm install -g eas-cli
eas login
eas init                 # propojí projekt s tvým Expo účtem
eas build --profile development --platform android
```

Profily buildů jsou v `app/eas.json`: `development` (vývojový), `preview` (testovací APK pro kamarády) a `production` (pro obchody).
Soubor `.env` se do cloudového buildu **nenahrává**. Pro `preview` a `production` nastav proměnné v EAS:

```bash
eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://….supabase.co --environment preview --environment production --visibility plaintext
eas env:create --name EXPO_PUBLIC_SUPABASE_KEY --value sb_publishable_… --environment preview --environment production --visibility plaintext
```

Hotový `.apk` si stáhneš do telefonu a nainstaluješ. Pak na počítači spustíš `npx expo start` a v aplikaci naskenuješ QR kód.
Pro iPhone je potřeba placený Apple Developer účet (99 USD/rok) a `eas build --profile development --platform ios`.

**Varianta B: lokálně**

```bash
npx expo run:android   # potřebuje Android Studio (SDK) a telefon přes USB nebo emulátor
npx expo run:ios       # potřebuje Mac s Xcode
```

Složky `android/` a `ios/` se generují automaticky (`npx expo prebuild`) a do gitu nepatří.

### Testování venku

- Na Androidu jde pro testy zapnout **simulaci chůze** v profilu (jen v offline demu).
  Online server falešnou polohu odmítne, a to je správně.
- Úsporný režim (profil) vypne 3D budovy a náklon mapy. Hodí se pro starší telefony.

## 3. Kontroly kódu

```bash
cd app
npm run typecheck
npm run lint
npm test              # herní logika
npm run test:server   # SQL server proti dočasnému PostgreSQL 16 (Linux; potřebuje balíček postgresql-16)
```

`test:server` spustí vlastní dočasnou databázi na portu 54329, nahraje do ní migraci a po testech ji smaže.
Do Supabase se nepřipojuje.

## 4. Změny serveru

- Každá změna databáze = **nový soubor** v `supabase/migrations/` (`YYYYMMDDHHMMSS_popis.sql`). Starou migraci po nasazení neupravuj.
- Změna balancu: uprav `gg_config()` (novou migrací přes `create or replace function`) a stejně i `app/src/core/balance.ts`.
