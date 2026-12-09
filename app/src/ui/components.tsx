import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { haptic } from './haptics';
import { colors, font, radius, shade, shadow } from './theme';

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.panel, shadow, style]}>{children}</View>;
}

export function T({
  children,
  style,
  dim,
  mute,
  size,
  weight,
  numberOfLines,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  dim?: boolean;
  mute?: boolean;
  size?: number;
  weight?: TextStyle['fontWeight'];
  numberOfLines?: number;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        styles.text,
        dim && { color: colors.textDim },
        mute && { color: colors.textMute },
        size ? { fontSize: size } : null,
        weight ? { fontWeight: weight } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

type Variant = 'primary' | 'gold' | 'ghost' | 'danger';

const GRADIENTS: Record<Exclude<Variant, 'ghost'>, [string, string]> = {
  primary: ['#22d3ee', '#6366f1'],
  gold: ['#fde047', '#f59e0b'],
  danger: ['#fb7185', '#e11d48'],
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  busy,
  small,
  style,
  sublabel,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: ReactNode;
  disabled?: boolean;
  busy?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  sublabel?: ReactNode;
}) {
  const content = (
    <View style={[styles.btnInner, small && styles.btnSmall]}>
      {busy ? <ActivityIndicator color={variant === 'gold' ? '#1f1300' : '#fff'} /> : icon}
      <View style={{ alignItems: 'center' }}>
        <Text
          style={[
            styles.btnText,
            small && { fontSize: 14 },
            variant === 'gold' && { color: '#2a1600' },
            variant === 'ghost' && { color: colors.text },
          ]}
        >
          {label}
        </Text>
        {sublabel ? <View style={{ marginTop: 1 }}>{sublabel}</View> : null}
      </View>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled || busy}
      onPress={() => {
        haptic.tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.btn,
        { opacity: disabled ? 0.45 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        style,
      ]}
    >
      {variant === 'ghost' ? (
        <View style={[styles.btnGhost, small && { borderRadius: radius.md }]}>{content}</View>
      ) : (
        <LinearGradient
          colors={GRADIENTS[variant]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.btnGrad, small && { borderRadius: radius.md }]}
        >
          {content}
        </LinearGradient>
      )}
    </Pressable>
  );
}

export function IconButton({
  children,
  onPress,
  label,
  active,
  size = 52,
  style,
}: {
  children: ReactNode;
  onPress: () => void;
  label: string;
  active?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.iconBtn,
        shadow,
        { width: size, height: size, borderRadius: size / 2 },
        active && { backgroundColor: shade(colors.accent, -0.45), borderColor: colors.accent },
        pressed && { transform: [{ scale: 0.94 }] },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

export function Stat({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <View style={styles.stat}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {icon}
        <Text style={styles.statValue}>{value}</Text>
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.panelBorder, marginVertical: 14 }} />;
}

export function Stepper({
  value,
  min,
  max,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const btn = (delta: number, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tap();
        onChange(Math.min(max, Math.max(min, value + delta)));
      }}
      style={({ pressed }) => [styles.stepBtn, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.stepBtnText}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={styles.stepper}>
      {btn(-5, '−5')}
      {btn(-1, '−')}
      <Text style={styles.stepValue}>{value}</Text>
      {btn(1, '+')}
      {btn(5, '+5')}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.panel,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  text: {
    color: colors.text,
    fontSize: 15,
    fontFamily: font.family,
  },
  btn: { borderRadius: radius.lg },
  btnGrad: { borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 18 },
  btnGhost: {
    borderRadius: radius.lg,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    backgroundColor: colors.panelHighlight,
  },
  btnSmall: { minHeight: 0 },
  btnInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.2, fontFamily: font.family },
  iconBtn: {
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { color: colors.text, fontSize: 18, fontWeight: '800', fontFamily: font.family },
  statLabel: { color: colors.textDim, fontSize: 12, fontFamily: font.family },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.panelHighlight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  stepBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  stepBtnText: { color: colors.textDim, fontSize: 16, fontWeight: '700', fontFamily: font.family },
  stepValue: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    minWidth: 40,
    textAlign: 'center',
    fontFamily: font.family,
  },
});
