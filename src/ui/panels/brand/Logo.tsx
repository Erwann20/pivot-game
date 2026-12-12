// Logos in the interface: a pure SVG drawing of a LogoSpec, and the logos of a product or of the company (their
// stored brand, or the one generated from their name).
import type { LogoSpec } from '../../../engine/core/identityTypes';
import type { GameState, Product } from '../../../engine/core/types';
import { brandOf } from '../../../engine/systems/identity/brand';
import { FONT_FAMILY, letterSize, MARK_PARTS, markColor, markScale, SHAPE_PATH } from './logoGeo';

export function LogoMark({ spec, size = 40, label }: { spec: LogoSpec; size?: number; label?: string }) {
  const color = markColor(spec);
  const f = FONT_FAMILY[spec.font];
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ flex: 'none', display: 'block' }}>
      {spec.shape !== 'none' && <path d={SHAPE_PATH[spec.shape]} fill={spec.bg} />}
      {spec.mark === 'initial' ? (
        <text x="50" y="53" textAnchor="middle" dominantBaseline="central" fill={color} fontFamily={f.family} fontWeight={f.weight} fontSize={letterSize(spec)}>
          {spec.text}
        </text>
      ) : (
        <g transform={`translate(50 50) scale(${markScale(spec.shape)}) translate(-50 -50)`}>
          {MARK_PARTS[spec.mark].map((p, i) =>
            p.stroke ? <path key={i} d={p.d} fill="none" stroke={color} strokeWidth={p.stroke} strokeLinecap="round" strokeLinejoin="round" /> : <path key={i} d={p.d} fill={color} />,
          )}
        </g>
      )}
    </svg>
  );
}

export function ProductLogo({ g, p, size = 40 }: { g: GameState; p: Product; size?: number }) {
  const b = brandOf(g, p.id);
  return b ? <span style={{ opacity: p.stage === 'closed' ? 0.55 : 1, display: 'inline-flex' }}><LogoMark spec={b.logo} size={size} label={`Logo de ${p.name}`} /></span> : null;
}

export function CompanyLogo({ g, size = 40 }: { g: GameState; size?: number }) {
  const b = brandOf(g, 'company')!;
  return <LogoMark spec={b.logo} size={size} label={`Logo de ${g.company.name}`} />;
}

/** a word mark: the logo and the name in its lettering */
export function WordMark({ spec, name, size = 32 }: { spec: LogoSpec; name: string; size?: number }) {
  const f = FONT_FAMILY[spec.font];
  return (
    <span className="br-word" style={{ gap: size * 0.3 }}>
      <LogoMark spec={spec} size={size} />
      <span style={{ fontFamily: f.family, fontWeight: f.weight, fontSize: size * 0.56, color: spec.shape === 'none' ? spec.bg : 'var(--ink, #2c2236)' }}>{name}</span>
    </span>
  );
}
