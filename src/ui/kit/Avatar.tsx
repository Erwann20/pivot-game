// Flat portrait of a figurine (head and shoulders) drawn from its Look, for lists, cards and the founder creation.
// The 3D figurine lives in src/scene; this one is cheap enough for any list.
import type { Look } from '../../engine/core/types';

/** the same colour, lighter (amount > 0) or darker (amount < 0), amount in -1..1 */
export function shade(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = amount >= 0 ? c + (255 - c) * amount : c * (1 + amount);
    return Math.round(Math.max(0, Math.min(255, v)));
  });
  return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
}

interface AvatarProps {
  look: Look;
  size?: number;
  /** background colour of the rounded square; none = transparent */
  bg?: string;
  /** corner radius as a share of the size (0.33 = the tiles of the kit, 0.5 = circle) */
  round?: number;
  label?: string;
}

export function Avatar({ look, size = 46, bg, round = 0.33, label }: AvatarProps) {
  const { skin, hair, hairKind, outfit, top } = look;
  const skinDark = shade(skin, -0.12);
  const hairDark = shade(hair, -0.18);
  const topDark = shade(top, -0.16);
  const topLight = shade(top, 0.22);
  const id = `av-${Math.abs(hash(JSON.stringify(look)))}-${size}`;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="k-avatar" style={{ borderRadius: size * round }}>
      <defs>
        <clipPath id={id}>
          <rect width="120" height="120" rx={120 * round} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        {bg && <rect width="120" height="120" fill={bg} />}
        {/* long hair falls behind the shoulders */}
        {hairKind === 'long' && <path d="M30 50 C30 24 90 24 90 50 L94 96 C80 102 40 102 26 96 Z" fill={hairDark} />}
        {/* body and outfit */}
        <path d="M14 124 C14 98 32 86 60 86 C88 86 106 98 106 124 Z" fill={top} />
        {outfit === 'hoodie' && (
          <>
            <path d="M36 92 C40 80 80 80 84 92 C76 98 44 98 36 92 Z" fill={topDark} />
            <path d="M53 96 L52 112 M67 96 L68 112" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
            <path d="M40 116 H80" stroke={topDark} strokeWidth="5" strokeLinecap="round" />
          </>
        )}
        {outfit === 'tee' && <path d="M46 88 C50 98 70 98 74 88" fill="none" stroke={topLight} strokeWidth="5" strokeLinecap="round" />}
        {outfit === 'shirt' && (
          <>
            <path d="M47 86 L60 99 L50 104 L42 90 Z M73 86 L60 99 L70 104 L78 90 Z" fill={topLight} />
            <circle cx="60" cy="106" r="2" fill="#ffffff" />
            <circle cx="60" cy="115" r="2" fill="#ffffff" />
          </>
        )}
        {/* neck and head */}
        <rect x="51" y="70" width="18" height="20" rx="8" fill={skinDark} />
        <circle cx="31" cy="56" r="6" fill={skin} />
        <circle cx="89" cy="56" r="6" fill={skin} />
        <ellipse cx="60" cy="52" rx="29" ry="28" fill={skin} />
        {/* face */}
        <ellipse cx="42.5" cy="63" rx="5.5" ry="3.4" fill="#ff9fa8" opacity="0.75" />
        <ellipse cx="77.5" cy="63" rx="5.5" ry="3.4" fill="#ff9fa8" opacity="0.75" />
        <ellipse cx="49" cy="55" rx="3.3" ry="4.4" fill="#2c2236" />
        <ellipse cx="71" cy="55" rx="3.3" ry="4.4" fill="#2c2236" />
        <circle cx="48" cy="53.3" r="1.1" fill="#ffffff" />
        <circle cx="70" cy="53.3" r="1.1" fill="#ffffff" />
        {hairKind === 'beard' ? (
          <path d="M33 56 C33 84 87 84 87 56 C84 66 76 70 60 70 C44 70 36 66 33 56 Z" fill={hair} />
        ) : null}
        <path d={hairKind === 'beard' ? 'M53 72 Q60 76 67 72' : 'M53 67 Q60 73 67 67'} fill="none" stroke={hairKind === 'beard' ? '#f3c9b0' : '#8a4a4a'} strokeWidth="2.6" strokeLinecap="round" />
        {/* hair on top */}
        {hairKind === 'bun' && <circle cx="60" cy="19" r="11" fill={hair} />}
        <path
          d={
            hairKind === 'long'
              ? 'M30 52 C28 26 44 19 60 19 C78 19 93 28 90 52 C84 40 74 33 60 34 C48 35 38 40 30 52 Z'
              : hairKind === 'beard'
                ? 'M32 46 C33 28 46 22 60 22 C76 22 88 30 88 46 C80 38 70 35 60 35 C49 35 40 38 32 46 Z'
                : 'M31 50 C29 28 44 21 60 21 C77 21 92 29 89 50 C86 43 82 38 76 36 C66 42 48 41 40 37 C36 40 33 44 31 50 Z'
          }
          fill={hair}
        />
        {look.glasses && (
          <g fill="none" stroke="#20222e" strokeWidth="2.6">
            <circle cx="49" cy="55" r="8" />
            <circle cx="71" cy="55" r="8" />
            <path d="M57 55 H63" />
          </g>
        )}
      </g>
    </svg>
  );
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h;
}
