import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { armyMultiplier, armyUpgradeCost, maxArmyLevel } from '@/core';
import { t, useLang } from '@/i18n';
import { useGame } from '@/state/game';
import { Button, Divider, Stat, Stepper, T } from '../components';
import { ArrowUpIcon, BoltIcon, CoinIcon, SoldierIcon, SwordIcon } from '../icons';
import { Sheet } from '../Sheet';
import { colors, font, radius } from '../theme';

export function ArmySheet() {
  useLang();
  const open = useGame((s) => s.sheet === 'army');
  const openSheet = useGame((s) => s.openSheet);
  return (
    <Sheet visible={open} onClose={() => openSheet(null)} accent="#fda4af">
      <ArmyContent />
    </Sheet>
  );
}

function ArmyContent() {
  const me = useGame((s) => s.me);
  const balance = useGame((s) => s.balance);
  const cells = useGame((s) => s.cells);
  const { upgradeArmy, buySoldiers } = useGame.getState();
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState<string | null>(null);
  if (!me) return null;

  const level = me.armyLevel;
  const cost = armyUpgradeCost(balance, level);
  const deployed = Object.values(cells)
    .filter((c) => c.ownerId === me.id)
    .reduce((s, c) => s + c.garrison, 0);
  const price = balance.soldierPrice * count;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    await fn();
    setBusy(null);
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <SwordIcon size={26} />
        <T size={24} weight="900">
          {t('army.title')}
        </T>
        <View style={styles.lvl}>
          <Text style={styles.lvlText}>{t('army.level', { n: level })}</Text>
        </View>
      </View>

      <View style={styles.levels}>
        {Array.from({ length: maxArmyLevel(balance) }, (_, i) => (
          <View key={i} style={[styles.pip, i < level && styles.pipOn]} />
        ))}
      </View>

      <View style={styles.power}>
        <BoltIcon size={18} />
        <T weight="800">{t('army.power', { p: armyMultiplier(balance, level).toFixed(2) })}</T>
      </View>
      <T dim size={13} style={{ marginTop: 6, lineHeight: 19 }}>
        {t('army.powerHint')}
      </T>

      <View style={{ marginTop: 14 }}>
        {cost === null ? (
          <T dim weight="700" style={{ textAlign: 'center' }}>
            {t('army.maxed')}
          </T>
        ) : (
          <Button
            variant="gold"
            label={t('army.upgrade')}
            icon={<ArrowUpIcon color="#2a1600" />}
            disabled={me.coins < cost}
            busy={busy === 'up'}
            onPress={() => run('up', upgradeArmy)}
            sublabel={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <CoinIcon size={13} />
                <Text style={styles.costText}>
                  {cost} · ×{armyMultiplier(balance, level + 1).toFixed(2)}
                </Text>
              </View>
            }
          />
        )}
      </View>

      <Divider />

      <View style={styles.stats}>
        <Stat label={t('army.reserve')} icon={<SoldierIcon size={16} />} value={me.soldiers} />
        <Stat label={t('army.deployed')} icon={<SoldierIcon size={16} color="#67e8f9" />} value={deployed} />
      </View>

      <T weight="800" style={{ marginTop: 16 }}>
        {t('army.buy')}
      </T>
      <T dim size={13} style={{ marginTop: 2, marginBottom: 10 }}>
        {t('army.priceEach', { n: balance.soldierPrice })}
      </T>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Stepper value={count} min={1} max={100} onChange={setCount} />
        <Button
          small
          label={`${price}`}
          icon={<CoinIcon size={18} />}
          disabled={me.coins < price}
          busy={busy === 'buy'}
          onPress={() => run('buy', () => buySoldiers(count))}
          style={{ flex: 1 }}
        />
      </View>

      <Divider />
      <T weight="800">{t('army.howTitle')}</T>
      <T dim size={13} style={{ marginTop: 4, lineHeight: 19 }}>
        {t('army.how')}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  lvl: {
    marginLeft: 'auto',
    backgroundColor: 'rgba(253, 164, 175, 0.15)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  lvlText: { color: '#fda4af', fontWeight: '900', fontFamily: font.family },
  levels: { flexDirection: 'row', gap: 5, marginTop: 16 },
  pip: { flex: 1, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)' },
  pipOn: { backgroundColor: '#fda4af' },
  power: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  costText: { color: '#2a1600', fontWeight: '700', fontSize: 12, fontFamily: font.family },
  stats: { flexDirection: 'row', backgroundColor: colors.panelHighlight, borderRadius: radius.md, paddingVertical: 12 },
});
