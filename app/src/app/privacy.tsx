import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getLang, useLang } from '@/i18n';
import { CloseIcon } from '@/ui/icons';
import { colors, font } from '@/ui/theme';

/**
 * Zásady ochrany soukromí (potřeba pro App Store i Google Play).
 * Je to výchozí návrh – před vydáním doplň provozovatele a kontakt.
 */
const TEXT = {
  cs: {
    title: 'Ochrana soukromí',
    body: [
      ['Kdo jsme', 'GriddyGo je hra provozovaná [DOPLNIT: jméno / firma, IČO, adresa]. Kontakt: [DOPLNIT e-mail].'],
      [
        'Jaké údaje zpracováváme',
        'Polohu zařízení – jen když je hra otevřená (na pozadí ji nesbíráme). Polohu posíláme na server pouze při herních akcích (obsazení gridu, sebrání bedny, stažení vojáků), aby šlo ověřit, že jsi opravdu na místě. Ukládáme jen poslední známou polohu kvůli ochraně proti podvádění.',
      ],
      [
        'Herní účet',
        'Hra pro tebe vytvoří anonymní účet. Ukládáme přezdívku, barvu území, obsazené gridy, coiny, vojáky a herní události. Ostatní hráči vidí tvou přezdívku, barvu a gridy.',
      ],
      ['K čemu údaje používáme', 'Výhradně k provozu hry a ochraně proti podvádění. Údaje neprodáváme a nepoužíváme k reklamě.'],
      [
        'Kde jsou uložené',
        'Na serverech poskytovatele Supabase (EU region). Mapové podklady stahuje aplikace z OpenFreeMap (data © přispěvatelé OpenStreetMap) – tyto servery vidí tvou IP adresu a oblast mapy, kterou si prohlížíš.',
      ],
      ['Smazání', 'Účet a všechna data smažeš v aplikaci: Profil → Smazat účet. Data se smažou okamžitě a nevratně.'],
      ['Děti', 'Hra není určena dětem mladším 13 let.'],
    ],
  },
  en: {
    title: 'Privacy policy',
    body: [
      ['Who we are', 'GriddyGo is a game operated by [FILL IN: name / company, address]. Contact: [FILL IN e-mail].'],
      [
        'What data we process',
        'Your device location – only while the game is open (never in the background). Location is sent to our server only for game actions (capturing a grid, opening a crate, withdrawing soldiers) to verify you are really there. We keep only your last known location for anti-cheat purposes.',
      ],
      [
        'Game account',
        'The game creates an anonymous account for you. We store your nickname, territory colour, captured grids, coins, soldiers and game events. Other players can see your nickname, colour and grids.',
      ],
      ['How we use it', 'Only to run the game and prevent cheating. We do not sell your data or use it for advertising.'],
      [
        'Where it is stored',
        'On Supabase servers (EU region). Map tiles are downloaded from OpenFreeMap (data © OpenStreetMap contributors) – those servers see your IP address and the map area you view.',
      ],
      ['Deletion', 'Delete your account and all data in the app: Profile → Delete account. Deletion is immediate and permanent.'],
      ['Children', 'The game is not intended for children under 13.'],
    ],
  },
};

export default function Privacy() {
  useLang();
  const insets = useSafeAreaInsets();
  const doc = TEXT[getLang()];
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{doc.title}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="close"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.close}
        >
          <CloseIcon color={colors.textDim} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, maxWidth: 720, alignSelf: 'center' }}>
        {doc.body.map(([h, p]) => (
          <View key={h} style={{ marginBottom: 18 }}>
            <Text style={styles.h}>{h}</Text>
            <Text style={styles.p}>{p}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingBottom: 8 },
  title: { color: colors.text, fontSize: 26, fontWeight: '900', fontFamily: font.family },
  close: { padding: 8 },
  h: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 6, fontFamily: font.family },
  p: { color: colors.textDim, fontSize: 15, lineHeight: 22, fontFamily: font.family },
});
