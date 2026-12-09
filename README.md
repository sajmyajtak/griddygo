# GriddyGo

GPS hra pro iOS a Android: chodíš s mobilem po skutečném městě a obsazuješ **gridy**, čtverce zhruba 100 × 100 m na stylizované noční mapě.
Do volného (šedého) gridu vstoupíš, vydržíš v něm 5 sekund a je tvůj. Každý tvůj grid ti každou hodinu vydělává coiny.
Za coiny gridy vylepšuješ a posiluješ armádu. Vojáky sbíráš z beden na mapě a rozmisťuješ je do gridů jako posádky.
Ostatní hráči ti pak gridy berou hůř.

<p>
  <img src="docs/img/welcome.jpg" width="190" alt="Úvodní obrazovka">
  <img src="docs/img/map.jpg" width="190" alt="Mapa s obsazenými gridy">
  <img src="docs/img/army.jpg" width="190" alt="Armáda">
  <img src="docs/img/ranking.jpg" width="190" alt="Žebříček">
</p>

> Screenshoty jsou z webové verze v **offline demu**: místo serveru hraješ proti čtyřem botům a chůzi simuluješ klepnutím do mapy.
> Mobilní aplikace má stejný vzhled.

## Co je hotové

- **Mobilní aplikace** (Expo / React Native, TypeScript) pro iOS a Android. Běží i v prohlížeči jako demo.
  - Vektorová mapa (MapLibre + OpenFreeMap) s vlastním tmavým stylem, nízkými 3D budovami a neonovými barvami území. Vše se vykresluje na GPU, takže se nic neseká. Pro slabší telefony je tu úsporný režim (ploché budovy, bez náklonu).
  - Obsazování s kruhovým ukazatelem průběhu, pokladna s příjmem, upgrady gridů i armády, nákup a rozmisťování vojáků, bedny (běžná, vzácná, epická), žebříček, profil s barvou území, čeština a angličtina.
  - Simulace chůze pro testování u počítače a offline demo s boty, takže se dá hrát i bez serveru.
- **Server** (Supabase / PostgreSQL). Všechna pravidla hlídá server, ne telefon, takže podvádění je těžké:
  - poloha s kontrolou přesnosti, rychlosti (teleporty) a falešného GPS (mock location na Androidu),
  - časy obsazení se počítají na serveru, ochrana proti souběhu dvou hráčů na stejném gridu,
  - realtime: změny gridů v okolí se ostatním hráčům ukážou okamžitě,
  - anonymní účet hned po spuštění, bez registrace.
- **Testy**: 22 testů herní logiky a 24 testů serveru proti skutečnému PostgreSQL.

## Struktura

```
app/                  mobilní aplikace (Expo)
  src/app/            obrazovky (Expo Router)
  src/core/           herní pravidla, grid, bedny (sdílené s testy, bez závislostí)
  src/api/            napojení na server (Supabase) + offline demo s boty
  src/state/          stav hry, poloha, nastavení (zustand)
  src/map/            mapa: styl, herní vrstvy, nativní a webová verze
  src/ui/             HUD, panely, ikony, onboarding
  src/i18n/           čeština a angličtina
  tests/server/       testy serveru
supabase/migrations/  databáze a serverová logika (jedna SQL migrace)
scripts/              pomocné skripty (testy serveru)
docs/                 dokumentace
```

## Rychlý start

```bash
cd app
npm install
npm run web        # demo v prohlížeči (offline, s boty)
```

Pro telefon je potřeba **development build**, protože mapa je nativní modul a v Expo Go nepoběží:

```bash
cd app
npx expo run:android   # nebo: npx expo run:ios (jen na Macu)
```

Nebo přes EAS bez Android Studia a Xcode: `npx eas build --profile development`. Návod je v [docs/SETUP.md](docs/SETUP.md).

Bez proměnných `EXPO_PUBLIC_SUPABASE_URL` a `EXPO_PUBLIC_SUPABASE_KEY` aplikace běží v offline demu.
S nimi se připojí na tvůj Supabase server.

## Kontroly

```bash
cd app
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm test              # herní logika
npm run test:server   # server: spustí dočasný PostgreSQL 16 a otestuje SQL (Linux)
```

## Dokumentace

- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md): pravidla a herní balanc (čísla, vzorce)
- [docs/SETUP.md](docs/SETUP.md): Supabase, spuštění na telefonu, buildy
- [docs/ROADMAP.md](docs/ROADMAP.md): co chybí do vydání na App Store a Google Play a co dál
