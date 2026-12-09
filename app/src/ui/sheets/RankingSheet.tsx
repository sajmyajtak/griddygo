import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { LeaderboardRow } from '@/core';
import { t, useLang } from '@/i18n';
import { useGame } from '@/state/game';
import { T } from '../components';
import { GridIcon, TrophyIcon } from '../icons';
import { Sheet } from '../Sheet';
import { colors, font, radius, withAlpha } from '../theme';

const MEDALS = ['#fbbf24', '#cbd5e1', '#d97706'];

export function RankingSheet() {
  useLang();
  const open = useGame((s) => s.sheet === 'ranking');
  const openSheet = useGame((s) => s.openSheet);
  const load = useGame((s) => s.loadRanking);
  useEffect(() => {
    if (open) load();
  }, [open, load]);
  return (
    <Sheet visible={open} onClose={() => openSheet(null)} accent={colors.gold}>
      <RankingContent />
    </Sheet>
  );
}

function RankingContent() {
  const ranking = useGame((s) => s.ranking);
  const myId = useGame((s) => s.me?.id);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <TrophyIcon size={26} />
        <T size={24} weight="900">
          {t('ranking.title')}
        </T>
      </View>
      {!ranking ? (
        <ActivityIndicator color={colors.accent} style={{ marginVertical: 30 }} />
      ) : ranking.rows.length === 0 ? (
        <T dim style={{ textAlign: 'center', marginVertical: 24 }}>
          {t('ranking.empty')}
        </T>
      ) : (
        <View style={{ gap: 6 }}>
          {ranking.rows.slice(0, 30).map((r) => (
            <Row key={r.id} r={r} mine={r.id === myId} />
          ))}
          {ranking.me && !ranking.rows.slice(0, 30).some((r) => r.id === myId) ? (
            <>
              <Text style={{ color: colors.textMute, textAlign: 'center' }}>···</Text>
              <Row r={ranking.me} mine />
            </>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Row({ r, mine }: { r: LeaderboardRow; mine: boolean }) {
  const medal = MEDALS[r.rank - 1];
  return (
    <View style={[styles.row, mine && { borderColor: withAlpha(r.color, 0.8), backgroundColor: withAlpha(r.color, 0.1) }]}>
      <View style={[styles.rank, medal ? { backgroundColor: medal } : null]}>
        <Text style={[styles.rankText, medal ? { color: '#1a1200' } : null]}>{r.rank}</Text>
      </View>
      <View style={[styles.dot, { backgroundColor: r.color }]} />
      <Text style={styles.name} numberOfLines={1}>
        {r.nickname}
        {mine ? <Text style={{ color: colors.textDim }}> · {t('ranking.you')}</Text> : null}
      </Text>
      <GridIcon size={15} color={r.color} />
      <Text style={styles.count}>{r.cellsCount}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.panelHighlight,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  rankText: { color: colors.text, fontWeight: '900', fontSize: 13, fontFamily: font.family },
  dot: { width: 10, height: 10, borderRadius: 3 },
  name: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '700', fontFamily: font.family },
  count: { color: colors.text, fontSize: 15, fontWeight: '900', minWidth: 28, textAlign: 'right', fontFamily: font.family },
});
