import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

interface P {
  size?: number;
  color?: string;
}

export function CoinIcon({ size = 20 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <LinearGradient id="cg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#fde68a" />
          <Stop offset="0.55" stopColor="#fbbf24" />
          <Stop offset="1" stopColor="#d97706" />
        </LinearGradient>
      </Defs>
      <Circle cx="12" cy="12" r="10.5" fill="url(#cg)" />
      <Circle cx="12" cy="12" r="7.3" fill="none" stroke="#b45309" strokeOpacity={0.55} strokeWidth="1.4" />
      <Path d="M8.6 8.6h6.8v6.8H8.6z" fill="none" stroke="#92400e" strokeWidth="1.6" strokeLinejoin="round" />
      <Path d="M12 8.6v6.8M8.6 12h6.8" stroke="#92400e" strokeWidth="1.2" />
    </Svg>
  );
}

export function SoldierIcon({ size = 20, color = '#a5b4fc' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 14.5C4 9 7.6 5 12 5s8 4 8 9.5z" fill={color} />
      <Path d="M2.5 14.5h19a1 1 0 0 1 0 2h-19a1 1 0 0 1 0-2z" fill={color} opacity={0.85} />
      <Path d="M8 18.2c.8 1.3 2.2 2 4 2s3.2-.7 4-2" stroke={color} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <Path d="M9 9.5c.9-1.3 1.9-2 3-2" stroke="#fff" strokeOpacity={0.45} strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export function GridIcon({ size = 20, color = '#22d3ee' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="3" y="3" width="8" height="8" rx="2" fill={color} />
      <Rect x="13" y="3" width="8" height="8" rx="2" fill={color} opacity={0.45} />
      <Rect x="3" y="13" width="8" height="8" rx="2" fill={color} opacity={0.45} />
      <Rect x="13" y="13" width="8" height="8" rx="2" fill={color} opacity={0.8} />
    </Svg>
  );
}

export function CrateIcon({ size = 20, color = '#fbbf24' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M3 8l9-4 9 4v9l-9 4-9-4z" fill={color} opacity={0.9} />
      <Path d="M3 8l9 4 9-4M12 12v9" stroke="#1f1300" strokeOpacity={0.45} strokeWidth="1.4" fill="none" />
      <Path d="M7.5 6l9 4" stroke="#fff" strokeOpacity={0.5} strokeWidth="1.6" />
    </Svg>
  );
}

export function ChestIcon({ size = 20 }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M3 10a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v1H3z" fill="#f59e0b" />
      <Rect x="3" y="11" width="18" height="9" rx="2" fill="#b45309" />
      <Rect x="10" y="9.5" width="4" height="5" rx="1" fill="#fde68a" />
      <Path d="M3 11h18" stroke="#fde68a" strokeOpacity={0.7} strokeWidth="1.2" />
    </Svg>
  );
}

export function ShieldIcon({ size = 20, color = '#93c5fd' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2.5l8 3v6c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10v-6z" fill={color} />
      <Path d="M12 5.2v14" stroke="#fff" strokeOpacity={0.35} strokeWidth="1.6" />
    </Svg>
  );
}

export function SwordIcon({ size = 20, color = '#fda4af' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M20 3l-1 4.5L9.5 17 7 14.5 16.5 5z" fill={color} />
      <Path d="M5.5 13.5l5 5M4 20l3.2-3.2" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </Svg>
  );
}

export function TrophyIcon({ size = 20, color = '#fbbf24' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7 4h10v5a5 5 0 0 1-10 0z" fill={color} />
      <Path d="M7 6H4.5a2.5 2.5 0 0 0 2.5 4M17 6h2.5A2.5 2.5 0 0 1 17 10" stroke={color} strokeWidth="1.8" fill="none" />
      <Path d="M12 14v3M8.5 20h7l-1-3h-5z" fill={color} stroke={color} strokeWidth="1.4" strokeLinejoin="round" />
    </Svg>
  );
}

export function UserIcon({ size = 20, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="12" cy="8" r="4" fill={color} />
      <Path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z" fill={color} />
    </Svg>
  );
}

export function LocateIcon({ size = 22, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="12" cy="12" r="6.5" stroke={color} strokeWidth="2" fill="none" />
      <Circle cx="12" cy="12" r="2.6" fill={color} />
      <Path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

export function WalkIcon({ size = 22, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="13.5" cy="4" r="2.2" fill={color} />
      <Path
        d="M10 21l2-6 2.5 2.5V21M8 11.5l2.5-3.5h3l2 3 3 1M12.5 8l-1.5 6.5"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

export function BoltIcon({ size = 20, color = '#facc15' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M13.5 2L4 13.5h6.5L9.5 22 20 9.5h-6.5z" fill={color} />
    </Svg>
  );
}

export function CloseIcon({ size = 18, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M6 6l12 12M18 6L6 18" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
    </Svg>
  );
}

export function PlusIcon({ size = 16, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
    </Svg>
  );
}

export function MinusIcon({ size = 16, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M5 12h14" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
    </Svg>
  );
}

export function ArrowUpIcon({ size = 16, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 19V5M6 11l6-6 6 6" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function ClockIcon({ size = 16, color = '#fff' }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth="2" fill="none" />
      <Path d="M12 7v5l3 2" stroke={color} strokeWidth="2" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/** Logo hry: 3×3 grid s jedním svítícím polem a šipkou "go". */
export function Logo({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#22d3ee" />
          <Stop offset="1" stopColor="#a78bfa" />
        </LinearGradient>
      </Defs>
      <Rect x="2" y="2" width="60" height="60" rx="16" fill="#0d1430" />
      <G opacity={0.9}>
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => (
            <Rect
              key={`${r}${c}`}
              x={10 + c * 15}
              y={10 + r * 15}
              width="13"
              height="13"
              rx="3.5"
              fill={r === 1 && c === 1 ? 'url(#lg)' : '#1c2754'}
              stroke={r === 1 && c === 1 ? '#fff' : 'none'}
              strokeOpacity={0.5}
            />
          )),
        )}
      </G>
      <Path d="M30 34.5l4.5-4.5-4.5-4.5" stroke="#0d1430" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
