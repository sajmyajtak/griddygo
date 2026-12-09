import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useGame } from '@/state/game';
import { shade } from './theme';
import { useNow } from './useNow';

const SIZE = 84;
const RING_R = 30;
const CIRC = 2 * Math.PI * RING_R;

/** Průběh obsazování 0..1 (aktualizuje se ~20× za sekundu jen během obsazování). */
export function useCaptureProgress(): number | null {
  const capture = useGame((s) => s.capture);
  const now = useNow(50, capture !== null && capture.phase !== 'starting');
  if (!capture) return null;
  if (capture.phase === 'starting') return 0;
  const v = (now - capture.startedAt) / (capture.requiredSec * 1000);
  return Math.max(0, Math.min(1, v));
}

export function PlayerAvatar({ color, heading }: { color: string; heading: number | null }) {
  const [pulse] = useState(() => new Animated.Value(0));
  const progress = useCaptureProgress();

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const capturing = progress !== null;

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View
        style={[
          styles.pulse,
          {
            borderColor: color,
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.5] }) }],
          },
        ]}
      />
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        {capturing ? (
          <>
            <Circle cx={SIZE / 2} cy={SIZE / 2} r={RING_R} stroke="rgba(255,255,255,0.18)" strokeWidth={6} fill="none" />
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RING_R}
              stroke={progress! >= 1 ? '#ffffff' : color}
              strokeWidth={6}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${CIRC} ${CIRC}`}
              strokeDashoffset={CIRC * (1 - (progress ?? 0))}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          </>
        ) : null}
        {heading !== null ? (
          <Path
            d={`M${SIZE / 2} ${SIZE / 2 - 25} l7 10 h-14 z`}
            fill="#ffffff"
            opacity={0.95}
            transform={`rotate(${heading} ${SIZE / 2} ${SIZE / 2})`}
          />
        ) : null}
      </Svg>
      <View style={[styles.orbShadow, { backgroundColor: color }]} />
      <View style={[styles.orb, { backgroundColor: color, borderColor: '#ffffff' }]}>
        <View style={[styles.orbInner, { backgroundColor: shade(color, 0.35) }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  pulse: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
  },
  orbShadow: { position: 'absolute', width: 30, height: 30, borderRadius: 15, opacity: 0.35, transform: [{ scale: 1.5 }] },
  orb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbInner: { width: 8, height: 8, borderRadius: 4, marginTop: -3, marginLeft: -3, opacity: 0.9 },
});
