// Identity screens: a product's logo (produits <productId>:brand) and the company's logo (moi brand): draw it yourself
// from simple choices, or give the redesign to a designer of the team.
import { useRef, useState } from 'react';
import type { Brand, LogoFont, LogoMark as Mark, LogoShape, LogoSpec } from '../../../engine/core/identityTypes';
import type { GameState, Id, Product } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import {
  BRAND_COLORS, brandOf, conversionFor, designers, homeMadeScore, LOGO_FONTS, LOGO_MARKS, LOGO_SHAPES, MARK_COLORS, projectWorker,
  redesignCost, scoreLabel, talentHint, targetName,
} from '../../../engine/systems/identity/brand';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, confirmDialog, Field, Popover, toast } from '../../kit';
import { Alert, Confirm, Header, Screen, Section, useCommand } from '../common/ui';
import { CompanyLogo, LogoMark, ProductLogo, WordMark } from './Logo';
import { FONT_FAMILY } from './logoGeo';
import './brand.css';

const SHAPE_LABEL: Record<LogoShape, string> = {
  circle: 'Rond', squircle: 'Carré doux', square: 'Carré', hexagon: 'Hexagone', diamond: 'Losange', shield: 'Écusson', blob: 'Galet', none: 'Sans fond',
};
const MARK_LABEL: Record<Mark, string> = {
  initial: 'Lettres', spark: 'Étincelle', wave: 'Vagues', bolt: 'Éclair', leaf: 'Feuille', orbit: 'Orbite', grid: 'Damier', arrow: 'Flèche', drop: 'Goutte', peak: 'Sommets', ring: 'Anneau', dots: 'Points',
};
const FONT_LABEL: Record<LogoFont, string> = { sans: 'Moderne', serif: 'Classique', mono: 'Technique', rounded: 'Arrondie', heavy: 'Massive' };

function byLine(b: Brand): string {
  if (b.by === 'designer') return `Signée ${b.designer ?? 'par un designer'}`;
  if (b.by === 'player') return 'Faite maison';
  return 'Identité de départ, faite à la va-vite';
}

function tone(score: number): 'ok' | 'warn' | undefined {
  return score >= 70 ? 'ok' : score < 40 ? 'warn' : undefined;
}

function signedPct(v: number): string {
  const n = Math.round(v * 1000) / 10;
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('fr-FR')} %`;
}

/** what an identity does, in one line */
function effectText(target: Id, score: number): string {
  if (target === 'company') return 'Une identité de société réussie donne un peu de notoriété à tous tes produits et de réputation, une ratée en coûte.';
  return `Inscriptions ${signedPct(conversionFor(score) - 1)} par rapport à une identité de départ.`;
}

/** card of the « Moi » screen: the company's logo, with a link to its screen */
export function CompanyBrandCard({ g }: { g: GameState }) {
  const b = brandOf(g, 'company')!;
  return (
    <Section title="Identité de la société" right={scoreLabel(b.score)}>
      <div className="k-row">
        <CompanyLogo g={g} size={56} />
        <div className="pn-grow pn-col">
          <span className="pn-title">{g.company.name}</span>
          <span className="k-muted">{b.project ? 'Refonte en cours' : byLine(b)}</span>
        </div>
      </div>
      <Btn onClick={() => store.open('moi', 'brand')}>Personnaliser le logo</Btn>
    </Section>
  );
}

/** four ready-made variants of a logo (another symbol, shape and colour), to change it in one touch */
export function logoChoices(spec: LogoSpec): LogoSpec[] {
  const at = <T,>(list: T[], v: T, k: number) => list[(Math.max(0, list.indexOf(v)) + k) % list.length];
  const strong = BRAND_COLORS.slice(0, 10);
  const shapes = LOGO_SHAPES.filter((x) => x !== 'none');
  return [1, 2, 3, 4].map((k) => ({ ...spec, mark: at(LOGO_MARKS, spec.mark, k * 2 + 1), shape: at(shapes, spec.shape === 'none' ? 'circle' : spec.shape, k), bg: at(strong, spec.bg, k * 3), fg: '#ffffff' }));
}

/** applies a logo at once, with « Annuler »; asks first when it would replace a designer's better identity */
async function applyLogo(g: GameState, target: Id, logo: LogoSpec): Promise<void> {
  const b = brandOf(g, target)!;
  if (b.project) return toast('Une refonte est en cours : arrête-la d’abord.', 'bad');
  const designed = b.by === 'designer' && b.score > homeMadeScore(g);
  if (designed) {
    const yes = await confirmDialog({ title: 'Remplacer le logo du designer ?', body: `Fait maison, il serait moins réussi (${homeMadeScore(g)} sur 100 au lieu de ${Math.round(b.score)}).`, ok: 'Remplacer' });
    if (!yes) return;
  }
  const before = b.logo;
  const r = store.dispatch({ type: 'brand/set', target, logo });
  if (!r.ok) return toast(r.reason, 'bad');
  toast('Nouveau logo en place.', 'ok', designed ? undefined : () => store.dispatch({ type: 'brand/set', target, logo: before }));
}

/** the row of variants: one touch changes the logo */
function LogoChoices({ g, target, size = 40, onDone }: { g: GameState; target: Id; size?: number; onDone?: () => void }) {
  const b = brandOf(g, target)!;
  return (
    <div className="br-quick" role="group" aria-label="Autres logos possibles">
      {logoChoices(b.logo).map((spec, i) => (
        <button
          key={i}
          className="br-quick-pick"
          aria-label={`Prendre le logo ${i + 1}`}
          disabled={!!b.project}
          onClick={() => {
            onDone?.();
            void applyLogo(g, target, spec);
          }}
        >
          <LogoMark spec={spec} size={size} />
        </button>
      ))}
    </div>
  );
}

/** the logo at the top of a product sheet: touching it offers four other logos and the editor */
export function LogoButton({ g, product: p }: { g: GameState; product: Product }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} className="br-logo-btn" onClick={() => setOpen(!open)} aria-label={`Changer le logo de ${p.name}`} aria-expanded={open}>
        <ProductLogo g={g} p={p} size={44} />
      </button>
      {open && (
        <Popover anchor={ref.current} onClose={() => setOpen(false)} label={`Logo de ${p.name}`} width={300}>
          <div className="pn-col" style={{ gap: 10, padding: 6 }}>
            <span className="k-kicker">Un autre logo, d’un geste</span>
            <LogoChoices g={g} target={p.id} size={48} onDone={() => setOpen(false)} />
            <Btn kind="plain" onClick={() => { setOpen(false); store.open('produits', `${p.id}:brand`); }}>Dessiner ou confier à un designer</Btn>
          </div>
        </Popover>
      )}
    </>
  );
}

/** card of a product sheet: its identity, other logos in one touch, the editor */
export function ProductBrandCard({ g, product: p }: { g: GameState; product: Product }) {
  const b = brandOf(g, p.id)!;
  return (
    <Section title="Logo" right={<Chip tone={tone(b.score)}>{scoreLabel(b.score)}</Chip>}>
      <div className="k-row">
        <ProductLogo g={g} p={p} size={48} />
        <div className="pn-grow pn-col">
          <span className="pn-text">{b.project ? `Refonte en cours par ${b.project.name ?? 'un designer'}` : byLine(b)}</span>
          <span className="k-muted">{effectText(p.id, b.score)}</span>
        </div>
      </div>
      {!b.project && <LogoChoices g={g} target={p.id} />}
      <Btn kind="plain" onClick={() => store.open('produits', `${p.id}:brand`)}>Dessiner ou confier à un designer</Btn>
    </Section>
  );
}

export function CompanyBrandScreen({ g }: { g: GameState }) {
  return <BrandEditor g={g} target="company" onBack={() => store.open('moi', null)} />;
}

export function ProductBrandScreen({ g, product }: { g: GameState; product: Product }) {
  return <BrandEditor g={g} target={product.id} onBack={() => store.open('produits', product.id)} />;
}

function BrandEditor({ g, target, onBack }: { g: GameState; target: Id; onBack: () => void }) {
  const brand = brandOf(g, target)!;
  const name = targetName(g, target);
  const [draft, setDraft] = useState<LogoSpec>(brand.logo);
  const { run, error } = useCommand();
  const set = (patch: Partial<LogoSpec>) => setDraft((d) => ({ ...d, ...patch }));
  const changed = JSON.stringify(draft) !== JSON.stringify(brand.logo);
  const home = homeMadeScore(g);
  const loses = brand.by === 'designer' && brand.score > home;
  return (
    <Screen>
      <Header title={target === 'company' ? 'Identité de la société' : `Identité ${/^[aeiouyàâéèêëîïôöûü]/i.test(name) ? 'd’' : 'de '}${name}`} sub={name} onBack={onBack} />
      <Section title="Aperçu">
        <div className="br-preview">
          <LogoMark spec={draft} size={96} label={`Logo de ${name}`} />
          <div className="br-sizes">
            <LogoMark spec={draft} size={48} />
            <LogoMark spec={draft} size={32} />
            <LogoMark spec={draft} size={22} />
          </div>
        </div>
        <WordMark spec={draft} name={name} size={34} />
      </Section>

      <Section title="Identité actuelle" right={<Chip tone={tone(brand.score)}>{scoreLabel(brand.score)}</Chip>}>
        <div className="k-row">
          <LogoMark spec={brand.logo} size={44} />
          <div className="pn-grow pn-col">
            <span className="pn-text">{byLine(brand)} · qualité {Math.round(brand.score)} sur 100</span>
            <span className="k-muted">{effectText(target, brand.score)}</span>
          </div>
        </div>
      </Section>

      <DesignerCard g={g} target={target} brand={brand} />

      <Section title="Dessiner toi-même">
        <span className="k-muted">Gratuit et immédiat. Sa qualité dépend de ton talent en design : un designer fait en général mieux.</span>
        <span className="br-label">Forme</span>
        <div className="br-grid" role="radiogroup" aria-label="Forme">
          {LOGO_SHAPES.map((x) => (
            <button key={x} className={`br-pick ${draft.shape === x ? 'on' : ''}`} role="radio" aria-checked={draft.shape === x} onClick={() => set({ shape: x })}>
              <LogoMark spec={{ ...draft, shape: x }} size={38} />
              <span>{SHAPE_LABEL[x]}</span>
            </button>
          ))}
        </div>
        <span className="br-label">Symbole</span>
        <div className="br-grid" role="radiogroup" aria-label="Symbole">
          {LOGO_MARKS.map((x) => (
            <button key={x} className={`br-pick ${draft.mark === x ? 'on' : ''}`} role="radio" aria-checked={draft.mark === x} onClick={() => set({ mark: x })}>
              <LogoMark spec={{ ...draft, mark: x }} size={38} />
              <span>{MARK_LABEL[x]}</span>
            </button>
          ))}
        </div>
        <span className="br-label">Couleur de marque</span>
        <Swatches colors={BRAND_COLORS} value={draft.bg} onChange={(bg) => set({ bg, fg: bg.toLowerCase() === draft.fg.toLowerCase() ? (draft.fg === '#ffffff' ? '#2c2236' : '#ffffff') : draft.fg })} label="Couleur de marque" />
        <span className="br-label">Couleur du symbole</span>
        <Swatches colors={MARK_COLORS} value={draft.fg} disabled={draft.bg} onChange={(fg) => set({ fg })} label="Couleur du symbole" />
        <span className="br-label">Typographie</span>
        <div className="br-grid fonts" role="radiogroup" aria-label="Typographie">
          {LOGO_FONTS.map((x) => (
            <button key={x} className={`br-pick ${draft.font === x ? 'on' : ''}`} role="radio" aria-checked={draft.font === x} onClick={() => set({ font: x })}>
              <b style={{ fontFamily: FONT_FAMILY[x].family, fontWeight: FONT_FAMILY[x].weight, fontSize: 22 }}>{draft.text || 'Aa'}</b>
              <span>{FONT_LABEL[x]}</span>
            </button>
          ))}
        </div>
        <Field label="Lettres (une ou deux)" value={draft.text} maxLength={2} onChange={(v) => set({ text: v.toUpperCase() })} />
      </Section>

      <Section title="Garder ce logo">
        <span className="pn-text">
          Fait maison, sa qualité serait de {home} sur 100 ({scoreLabel(home).toLowerCase()}). {effectText(target, home)}
        </span>
        {loses && <Alert>Il remplacera l’identité signée {brand.designer ?? 'par ton designer'}, de meilleure qualité ({Math.round(brand.score)} sur 100).</Alert>}
        {brand.project && <Alert tone="info">Une refonte est en cours : arrête-la pour dessiner le logo toi-même.</Alert>}
        {error && <Alert>{error}</Alert>}
        <div className="pn-btns">
          <Btn disabled={!changed} onClick={() => setDraft(brand.logo)}>Annuler</Btn>
          <Btn kind="primary" disabled={!changed || !!brand.project} onClick={() => run({ type: 'brand/set', target, logo: draft })}>
            Garder ce logo
          </Btn>
        </div>
      </Section>
    </Screen>
  );
}

function Swatches({ colors, value, onChange, label, disabled }: { colors: string[]; value: string; onChange: (c: string) => void; label: string; disabled?: string }) {
  return (
    <div className="br-swatches" role="radiogroup" aria-label={label}>
      {colors.map((c) => {
        const on = c.toLowerCase() === value.toLowerCase();
        const off = !!disabled && c.toLowerCase() === disabled.toLowerCase();
        return <button key={c} className={`br-swatch ${on ? 'on' : ''}`} style={{ background: c }} role="radio" aria-checked={on} aria-label={c} disabled={off} onClick={() => onChange(c)} />;
      })}
    </div>
  );
}

function DesignerCard({ g, target, brand }: { g: GameState; target: Id; brand: Brand }) {
  const { run, error } = useCommand();
  const [stop, setStop] = useState(false);
  const project = brand.project;
  const cost = redesignCost(g, target);
  const team = designers(g);
  if (project) {
    const worker = projectWorker(g, target);
    const pct = Math.min(100, (project.done / Math.max(1, project.work)) * 100);
    return (
      <Section title="Refonte par un designer" right={`${Math.round(pct)} %`}>
        <span className="pn-text">{worker ? `${worker.name} travaille sur la nouvelle identité.` : `${project.name ?? 'Le designer'} ne travaille plus dessus : confie-la à un designer pour qu’il reprenne là où elle en est.`}</span>
        <Bar pct={pct} />
        <span className="k-muted">Production payée : {formatMoney(project.budget)}. À la fin, le nouveau logo remplace l’actuel ; tu pourras encore le retoucher (il devient alors fait maison).</span>
        {!worker && team.map((d) => (
          <Btn key={d.id} onClick={() => run({ type: 'brand/redesign', target, personId: d.id })}>Confier à {d.name}</Btn>
        ))}
        {error && <Alert>{error}</Alert>}
        {stop ? (
          <Confirm question={`Arrêter la refonte ? Les ${formatMoney(project.budget)} de production sont perdus.`} confirm="Arrêter" onConfirm={() => run({ type: 'brand/cancel', target })} onCancel={() => setStop(false)} />
        ) : (
          <Btn kind="danger" onClick={() => setStop(true)}>Arrêter la refonte</Btn>
        )}
      </Section>
    );
  }
  return (
    <Section title="Confier une refonte à un designer" right={formatMoney(cost.budget)}>
      <span className="k-muted">
        Ton designer imagine une nouvelle identité ({formatMoney(cost.budget)} de production). Réussie, elle attire l’attention et fait grimper les inscriptions ; ratée, elle fait parler pour de mauvaises raisons et coûte de la notoriété jusqu’à la prochaine.
      </span>
      {team.length === 0 ? (
        <>
          <span className="pn-text">Tu n’as pas de designer dans l’équipe.</span>
          <Btn onClick={() => store.open('equipe', 'hire:designer')}>Recruter un designer</Btn>
        </>
      ) : (
        team.map((d) => {
          const hint = talentHint(d);
          const days = Math.max(1, Math.ceil(cost.work / Math.max(0.5, (d.skills.design / 5) * 9 * 0.85)));
          const busy = d.task?.kind === 'brand';
          return (
            <div key={d.id} className="br-designer">
              <div className="pn-grow pn-col">
                <span className="pn-title">{d.name}</span>
                <span className="k-muted">Design {d.skills.design} sur 10 · environ {days} jour{days > 1 ? 's' : ''} de travail</span>
                <span className={hint.tone === 'warn' ? 'pn-warn' : hint.tone === 'ok' ? 'pn-ok' : 'k-muted'}>{hint.text}</span>
              </div>
              <Btn kind="primary" disabled={busy} onClick={() => run({ type: 'brand/redesign', target, personId: d.id })}>{busy ? 'Déjà sur une refonte' : 'Confier'}</Btn>
            </div>
          );
        })
      )}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}
