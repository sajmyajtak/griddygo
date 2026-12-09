import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CloseIcon } from './icons';
import { colors, radius } from './theme';

/** Spodní panel přes mapu (mapa pod ním zůstává naživu). */
export function Sheet({
  visible,
  onClose,
  children,
  accent,
  scroll = true,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  accent?: string;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.spring(anim, {
      toValue: visible ? 1 : 0,
      useNativeDriver: true,
      damping: 22,
      stiffness: 240,
      mass: 0.8,
    }).start();
  }, [visible, anim]);

  return (
    <View pointerEvents={visible ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.backdrop, { opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="close" />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          {
            paddingBottom: Math.max(insets.bottom, 16),
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [700, 0] }) }],
          },
        ]}
      >
        {accent ? <View style={[styles.accent, { backgroundColor: accent }]} /> : null}
        <View style={styles.grabber} />
        <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="close">
          <CloseIcon size={16} color={colors.textDim} />
        </Pressable>
        {scroll ? (
          <ScrollView style={{ maxHeight: 620 }} contentContainerStyle={{ padding: 20, paddingTop: 8 }} bounces={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={{ padding: 20, paddingTop: 8 }}>{children}</View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(3, 6, 16, 0.55)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxWidth: 560,
    alignSelf: 'center',
    width: '100%',
    backgroundColor: colors.panelSolid,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.panelBorder,
    overflow: 'hidden',
  },
  accent: { position: 'absolute', top: 0, left: 0, right: 0, height: 3, opacity: 0.9 },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
    marginTop: 10,
    marginBottom: 6,
  },
  close: {
    position: 'absolute',
    top: 12,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.panelHighlight,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
});
