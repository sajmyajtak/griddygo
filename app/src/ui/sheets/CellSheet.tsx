import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  captureSeconds,
  cellCenter,
  cellUpgradeCost,
  cellXY,
  distanceM,
  incomeForLevel,
  isInCell,
  maxGarrison,
} from '@/core';
import { formatDistance, formatDuration, t, useLang } from '@/i18n';
import { useGame } from '@/state/game';
import { useLocation } from '@/state/location';
import { useSettings } from '@/state/settings';
import { Button, Divider, Stat, Stepper, T } from '../components';
import { ArrowUpIcon, ClockIcon, CoinIcon, ShieldIcon, SoldierIcon, WalkIcon } from '../icons';
import { Sheet } from '../Sheet';
import { colors, font, radius, withAlpha } from '../theme';
import { useNow } from '../useNow';

export function CellSheet() {
  useLang();
  const selected = useGame((s) => s.selected);
  const select = useGame((s) => s.select);
  // poslední vybrané pole drží obsah panelu i během zavírací animace
  const [lastId, setLastId] = useState<number | null>(selected);
  if (selected !== null && selected !== lastId) setLastId(selected);
  const id = selected ?? lastId;
  return (
    <Sheet visible={selected !== null} onClose={() => select(null)} accent={useAccent(id)}>
      {id !== null ? <CellContent id={id} /> : null}
    </Sheet>
  );
}

function useAccent(id: number | null) {
  const cell = useGame((s) => (id !== null ? s.cells[id] : undefined));
  return cell?.ownerColor ?? colors.neutral;
}

function CellContent({ id }: { id: number }) {
  const cell = useGame((s) => s.cells[id]);
  const me = useGame((s) => s.me);
  const balance = useGame((s) => s.balance);
  const fix = useLocation((s) => s.fix);
  const source = useLocation((s) => s.source);
  const setSimTarget = useLocation((s) => s.setSimTarget);
  const simulate = useSettings((s) => s.simulate);
  const { upgradeCell, deploy, withdraw, select } = useGame.getState();
  const [count, setCount] = useState(5);
  const [busy, setBusy] = useState<string | null>(null);
  const now = useNow(1000);

  const { x, y } = cellXY(id);
  const [clng, clat] = cellCenter(x, y);
  const here = fix ? isInCell(fix.lng, fix.lat, x, y) : false;
  const dist = fix ? distanceM(fix.lng, fix.lat, clng, clat) : null;
  const mine = !!(cell && me && cell.ownerId === me.id);
  const shieldLeft = cell?.shieldUntil ? (Date.parse(cell.shieldUntil) - now) / 1000 : 0;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    await fn();
    setBusy(null);
  };

  const where = (
    <View style={styles.whereRow}>
      <Text style={styles.where}>{here ? t('cell.here') : dist !== null ? t('cell.distance', { d: formatDistance(dist) }) : ''}</Text>
      {shieldLeft > 0 ? (
        <View style={styles.shieldPill}>
          <ShieldIcon size={13} />
          <Text style={styles.shieldText}>{t('cell.shield', { time: formatDuration(shieldLeft) })}</Text>
        </View>
      ) : null}
    </View>
  );

  const walkButton =
    simulate && source === 'sim' && !here ? (
      <Button
        variant="ghost"
        label={t('cell.walkHere')}
        icon={<WalkIcon size={18} color={colors.accent} />}
        onPress={() => {
          setSimTarget([clng, clat]);
          select(null);
        }}
        style={{ marginTop: 14 }}
      />
    ) : null;

  // ---- volný grid
  if (!cell) {
    return (
      <View>
        <T size={22} weight="900">
          {t('cell.neutralTitle')}
        </T>
        {where}
        <T dim style={{ marginTop: 10, lineHeight: 21 }}>
          {t('cell.neutralBody', { s: balance.neutralCaptureSec })}
        </T>
        {walkButton}
      </View>
    );
  }

  const owner = mine ? t('cell.yours') : t('cell.enemy', { name: cell.ownerName });
  const maxG = maxGarrison(balance, cell.level);
  const takeover = captureSeconds(balance, cell, me?.armyLevel ?? 1);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={[styles.swatch, { backgroundColor: cell.ownerColor }]} />
        <T size={22} weight="900" style={{ flexShrink: 1 }} numberOfLines={1}>
          {owner}
        </T>
        <View style={[styles.levelPill, { borderColor: withAlpha(cell.ownerColor, 0.7) }]}>
          <Text style={[styles.levelText, { color: cell.ownerColor }]}>{t('cell.level', { n: cell.level })}</Text>
        </View>
      </View>
      {where}

      <View style={styles.stats}>
        <Stat
          label={t('cell.income')}
          icon={<CoinIcon size={16} />}
          value={t('common.perHour', { n: incomeForLevel(balance, cell.level) })}
        />
        <Stat
          label={t('cell.garrison')}
          icon={<SoldierIcon size={16} />}
          value={t('cell.garrisonOf', { n: cell.garrison, max: maxG })}
        />
        <Stat label={t('cell.takeover')} icon={<ClockIcon size={15} color={colors.textDim} />} value={formatDuration(takeover)} />
      </View>

      {mine ? (
        <>
          <Divider />
          <UpgradeRow
            level={cell.level}
            coins={me?.coins ?? 0}
            busy={busy === 'up'}
            onPress={() => run('up', () => upgradeCell(id))}
          />
          <Divider />
          <T weight="800">{t('cell.garrison')}</T>
          <T dim size={13} style={{ marginTop: 4, marginBottom: 10 }}>
            {t('cell.deployHint')}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Stepper value={count} min={1} max={50} onChange={setCount} />
            <Button
              small
              label={t('cell.deploy')}
              icon={<SoldierIcon size={16} color="#fff" />}
              disabled={(me?.soldiers ?? 0) < count || cell.garrison + count > maxG}
              busy={busy === 'dep'}
              onPress={() => run('dep', () => deploy(id, count))}
              style={{ flexGrow: 1 }}
            />
            <Button
              small
              variant="ghost"
              label={t('cell.withdraw')}
              disabled={!here || cell.garrison < count}
              busy={busy === 'wd'}
              onPress={() => run('wd', () => withdraw(id, count, useLocation.getState().fix))}
              style={{ flexGrow: 1 }}
            />
          </View>
          {!here ? (
            <T mute size={12} style={{ marginTop: 8 }}>
              {t('cell.withdrawHint')}
            </T>
          ) : null}
        </>
      ) : (
        <T dim style={{ marginTop: 14, lineHeight: 21 }}>
          {t('cell.attackTime', { s: takeover })}
        </T>
      )}
      {walkButton}
    </View>
  );
}

function UpgradeRow({ level, coins, busy, onPress }: { level: number; coins: number; busy: boolean; onPress: () => void }) {
  const balance = useGame((s) => s.balance);
  const cost = cellUpgradeCost(balance, level);
  if (cost === null) {
    return (
      <T dim weight="700" style={{ textAlign: 'center' }}>
        {t('cell.maxLevel')}
      </T>
    );
  }
  return (
    <Button
      variant="gold"
      label={t('cell.upgrade', { n: level + 1 })}
      icon={<ArrowUpIcon color="#2a1600" />}
      disabled={coins < cost}
      busy={busy}
      onPress={onPress}
      sublabel={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <CoinIcon size={13} />
          <Text style={{ color: '#2a1600', fontWeight: '700', fontSize: 12, fontFamily: font.family }}>
            {cost} · {t('common.perHour', { n: incomeForLevel(balance, level + 1) })}
          </Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  whereRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4, flexWrap: 'wrap' },
  where: { color: colors.textDim, fontSize: 13, fontFamily: font.family },
  shieldPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(147, 197, 253, 0.12)',
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  shieldText: { color: '#bfdbfe', fontSize: 12, fontWeight: '700', fontFamily: font.family },
  swatch: { width: 14, height: 14, borderRadius: 4 },
  levelPill: { marginLeft: 'auto', borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  levelText: { fontWeight: '900', fontSize: 13, fontFamily: font.family },
  stats: {
    flexDirection: 'row',
    marginTop: 18,
    backgroundColor: colors.panelHighlight,
    borderRadius: radius.md,
    paddingVertical: 12,
  },
});
