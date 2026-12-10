// New game in 4 steps: founder (names and look), skills (15 points), country and region, difficulty and money.
import { useMemo, useState } from 'react';
import type { CountryDef, Difficulty, Look, RegionDef, Skill, SkillMap } from '../../engine/core/types';
import { SKILLS } from '../../engine/core/types';
import { curveAt, formatMoney, inCountry } from '../../engine/core/util';
import { DATA } from '../../engine/data';
import { store } from '../../game/store';
import { Avatar, Card, Chip, Field, Icon, SKILL_COLOR, SKILL_ICON, SKILL_LABEL, Stepper, Switch } from '../kit';
import { StartPage } from './StartScreens';

const POINTS = 15;
const MAX_SKILL = 10;

const SKINS: [string, string][] = [['#f9dcc4', 'Très clair'], ['#f6cfae', 'Clair'], ['#e3b08a', 'Doré'], ['#c48a5c', 'Mat'], ['#9a6440', 'Brun'], ['#6b4128', 'Foncé']];
const HAIRS: [string, string][] = [['#231a17', 'Noir'], ['#5a3a22', 'Châtain'], ['#9a6233', 'Noisette'], ['#e0b84f', 'Blond'], ['#c8472b', 'Roux'], ['#9b96a6', 'Gris']];
const TOPS: [string, string][] = [['#3f6fe0', 'Bleu'], ['#2fa67f', 'Vert'], ['#e8872e', 'Orange'], ['#f2a7c0', 'Rose'], ['#6247d9', 'Violet'], ['#3d3a4a', 'Anthracite']];
const SHOES = ['#e8667a', '#ffcf4a', '#3f6fe0', '#8e7be8', '#f4f1ea'];
const PANTS = ['#3b4566', '#4a3f6b', '#3d3a4a', '#33405e'];
const HAIR_KINDS: [Look['hairKind'], string][] = [['short', 'Court'], ['long', 'Long'], ['bun', 'Chignon'], ['beard', 'Barbe']];
const OUTFITS: [Look['outfit'], string][] = [['hoodie', 'Sweat'], ['tee', 'T-shirt'], ['shirt', 'Chemise']];
const COMPANY_NAMES = ['Kelvia', 'Troczone', 'Netalis', 'Brindille', 'Pixelune', 'Ondine', 'Vectis', 'Zéphyrin', 'Callisto', 'Mirabelle'];

const STEPS = [
  { label: 'Fondateur', title: 'Ton fondateur', next: 'Continuer : compétences' },
  { label: 'Compétences', title: 'Tes compétences', next: 'Continuer : pays et région' },
  { label: 'Lieu', title: 'Où tu t’installes', next: 'Continuer : difficulté' },
  { label: 'Difficulté', title: 'Difficulté', next: 'Commencer en janvier 2000' },
];

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

function randomLook(): Look {
  return {
    skin: pick(SKINS)[0],
    hair: pick(HAIRS)[0],
    hairKind: pick(HAIR_KINDS)[0],
    outfit: pick(OUTFITS)[0],
    top: pick(TOPS)[0],
    pants: pick(PANTS),
    shoes: pick(SHOES),
    glasses: Math.random() < 0.25,
  };
}

const nameOf = <T extends string>(list: [T, string][], v: T) => list.find((x) => x[0] === v)?.[1] ?? '';

/** what a level means, per skill (0-2, 3-4, 5-6, 7-8, 9-10) */
const SKILL_TEXT: Record<Skill, string[]> = {
  dev: [
    'Tu ne codes presque pas : il te faudra vite un développeur.',
    'Tu sais bricoler un site, lentement. Ton premier produit prendra du temps.',
    'Tu codes correctement : ton premier produit peut sortir en deux ou trois mois, sans développeur.',
    'Tu codes vite et proprement : peu de bugs, des produits qui sortent tôt.',
    'Tu avances comme deux développeurs, et presque sans bugs.',
  ],
  design: [
    'Tes produits seront austères. Un designer fera une vraie différence.',
    'Tes produits seront utilisables mais peu soignés. Un designer fera vite la différence.',
    'Tes produits sont clairs et agréables : les utilisateurs restent.',
    'Tu soignes chaque écran : tes produits plaisent dès le lancement.',
    'Ton sens du design fait parler de tes produits.',
  ],
  sales: [
    'Vendre n’est pas ton fort : chaque utilisateur te coûtera cher.',
    'Tu sais présenter ton produit, sans plus : la publicité fera le reste.',
    'Tu attires tes premiers utilisateurs sans grosse dépense et tu négocies correctement.',
    'Tu convaincs clients, banquiers et investisseurs.',
    'Les investisseurs t’écoutent et les clients te suivent.',
  ],
  management: [
    'Encadrer te prendra beaucoup de temps dès la deuxième embauche.',
    'Au-delà de trois personnes, encadrer l’équipe te prendra beaucoup de temps.',
    'Tu tiens une petite équipe motivée sans y passer tes journées.',
    'Ton équipe est soudée et productive : le moral tient mieux.',
    'Tu sais faire grandir une équipe : tes recrues progressent et restent.',
  ],
};

export default function NewGame({ onBack }: { onBack: () => void }) {
  const [step, setStep] = useState(0);
  const [founderName, setFounderName] = useState(() => `${pick(DATA.names.first)} ${pick(DATA.names.last)}`);
  const [companyName, setCompanyName] = useState(() => pick(COMPANY_NAMES));
  const [look, setLook] = useState<Look>(() => ({ ...randomLook(), skin: SKINS[1][0], hairKind: 'short', outfit: 'hoodie', top: TOPS[0][0], hair: HAIRS[1][0], glasses: false }));
  const [skills, setSkills] = useState<SkillMap>({ dev: 6, design: 3, sales: 4, management: 2 });
  const [countryId, setCountryId] = useState(DATA.countries[0].id);
  const country = DATA.countries.find((c) => c.id === countryId) ?? DATA.countries[0];
  const [regionId, setRegionId] = useState(() => country.regions.find((r) => r.id === 'ara')?.id ?? country.regions[0].id);
  const region = country.regions.find((r) => r.id === regionId) ?? country.regions[0];
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [investment, setInvestment] = useState(Math.min(25000, country.savings));

  const used = SKILLS.reduce((a, k) => a + skills[k], 0);
  const left = POINTS - used;
  const namesOk = founderName.trim().length > 0 && companyName.trim().length > 0;
  const canGo = step === 0 ? namesOk : step === 1 ? left === 0 : true;

  const chooseCountry = (c: CountryDef) => {
    setCountryId(c.id);
    setRegionId(c.regions[0].id);
    setInvestment(Math.round((c.savings * 0.625) / 500) * 500);
  };

  const go = () => {
    if (!canGo) return;
    if (step < 3) {
      setStep(step + 1);
      document.querySelector('.s-scroll')?.scrollTo({ top: 0 });
      return;
    }
    store.newGame({ founderName: founderName.trim(), companyName: companyName.trim(), look, skills, country: country.id, region: region.id, difficulty, investment });
  };

  const hint = step === 0 && !namesOk ? 'Donne un nom à ton fondateur et à ta société.' : step === 1 && left !== 0 ? (left > 0 ? `Place encore ${left} point${left > 1 ? 's' : ''}.` : `Retire ${-left} point${-left > 1 ? 's' : ''}.`) : step === 3 ? 'La difficulté ne pourra plus changer en cours de partie.' : null;

  return (
    <StartPage
      title={STEPS[step].title}
      subtitle={`Nouvelle partie · étape ${step + 1} sur 4`}
      onBack={() => (step === 0 ? onBack() : setStep(step - 1))}
      footer={
        <>
          <button className="k-btn primary s-big" onClick={go} disabled={!canGo}>
            {STEPS[step].next}
            <Icon name="next" size={22} stroke={2.6} />
          </button>
          {hint && <p className="s-hint">{hint}</p>}
        </>
      }
    >
      <ol className="s-steps" aria-label="Étapes">
        {STEPS.map((s, i) => (
          <li key={s.label} className={i < step ? 'done' : i === step ? 'on' : ''}>
            <button onClick={() => i < step && setStep(i)} disabled={i > step} aria-current={i === step ? 'step' : undefined}>
              <i />
              <span>{s.label}</span>
            </button>
          </li>
        ))}
      </ol>
      {step === 0 && <FounderStep look={look} setLook={setLook} founderName={founderName} setFounderName={setFounderName} companyName={companyName} setCompanyName={setCompanyName} />}
      {step === 1 && <SkillsStep skills={skills} setSkills={setSkills} left={left} />}
      {step === 2 && <PlaceStep country={country} region={region} onCountry={chooseCountry} onRegion={(r) => setRegionId(r.id)} />}
      {step === 3 && (
        <DifficultyStep
          difficulty={difficulty}
          setDifficulty={setDifficulty}
          investment={investment}
          setInvestment={setInvestment}
          country={country}
          region={region}
          founderName={founderName.trim()}
          companyName={companyName.trim()}
          look={look}
          skills={skills}
        />
      )}
    </StartPage>
  );
}

// ——— step 1: founder ———

function Swatches({ label, list, value, onChange }: { label: string; list: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="s-option">
      <div className="k-between"><b>{label}</b><span className="k-muted">{list.find((x) => x[0] === value)?.[1]}</span></div>
      <div className="s-swatches" role="radiogroup" aria-label={label}>
        {list.map(([c, n]) => (
          <button key={c} role="radio" aria-checked={c === value} aria-label={n} className={c === value ? 'on' : ''} onClick={() => onChange(c)}>
            <i style={{ background: c }} />
          </button>
        ))}
      </div>
    </div>
  );
}

function FounderStep(p: { look: Look; setLook: (l: Look) => void; founderName: string; setFounderName: (v: string) => void; companyName: string; setCompanyName: (v: string) => void }) {
  const { look, setLook } = p;
  const set = (patch: Partial<Look>) => setLook({ ...look, ...patch });
  return (
    <>
      <div className="s-preview">
        <Avatar look={look} size={176} round={0.5} bg="#fffbf5" label={`Portrait de ${p.founderName || 'ton fondateur'}`} />
        <button className="k-btn plain s-random" onClick={() => setLook(randomLook())}><Icon name="dice" size={20} />Au hasard</button>
      </div>
      <Card>
        <div className="s-fields">
          <Field label="Ton nom" value={p.founderName} onChange={p.setFounderName} maxLength={28} />
          <Field label="Nom de ta société" value={p.companyName} onChange={p.setCompanyName} maxLength={24} />
        </div>
      </Card>
      <Card>
        <span className="k-kicker">Apparence</span>
        <Swatches label="Teint" list={SKINS} value={look.skin} onChange={(v) => set({ skin: v })} />
        <div className="s-option">
          <div className="k-between"><b>Coiffure</b><span className="k-muted">{nameOf(HAIR_KINDS, look.hairKind)}</span></div>
          <div className="s-looks" role="radiogroup" aria-label="Coiffure">
            {HAIR_KINDS.map(([k, n]) => (
              <button key={k} role="radio" aria-checked={look.hairKind === k} aria-label={n} className={look.hairKind === k ? 'on' : ''} onClick={() => set({ hairKind: k })}>
                <Avatar look={{ ...look, hairKind: k, glasses: false }} size={48} round={0.5} />
              </button>
            ))}
          </div>
        </div>
        <Swatches label="Couleur des cheveux" list={HAIRS} value={look.hair} onChange={(v) => set({ hair: v })} />
        <div className="s-option">
          <div className="k-between"><b>Tenue</b><span className="k-muted">{nameOf(OUTFITS, look.outfit)}</span></div>
          <div className="s-looks" role="radiogroup" aria-label="Tenue">
            {OUTFITS.map(([k, n]) => (
              <button key={k} role="radio" aria-checked={look.outfit === k} aria-label={n} className={look.outfit === k ? 'on' : ''} onClick={() => set({ outfit: k })}>
                <Avatar look={{ ...look, outfit: k }} size={48} round={0.5} />
                <span>{n}</span>
              </button>
            ))}
          </div>
        </div>
        <Swatches label="Couleur du haut" list={TOPS} value={look.top} onChange={(v) => set({ top: v })} />
        <Switch label="Lunettes" on={!!look.glasses} onChange={(v) => set({ glasses: v })} />
      </Card>
    </>
  );
}

// ——— step 2: skills ———

function SkillsStep({ skills, setSkills, left }: { skills: SkillMap; setSkills: (s: SkillMap) => void; left: number }) {
  return (
    <>
      <Card>
        <div className="k-between">
          <span className="k-kicker">Points restants</span>
          {left === 0 ? <Chip tone="ok">Tout est placé</Chip> : <Chip tone="warn">{left > 0 ? `Encore ${left}` : `${-left} de trop`}</Chip>}
        </div>
        <p className="s-points"><b>{left}</b> sur {POINTS}</p>
        <p className="k-muted s-text">Répartis {POINTS} points entre tes quatre compétences. Elles progresseront ensuite avec la pratique.</p>
      </Card>
      {SKILLS.map((k) => {
        const v = skills[k];
        return (
          <Card key={k}>
            <div className="k-row">
              <span className="s-skillicon" style={{ background: SKILL_COLOR[k] }} aria-hidden="true"><Icon name={SKILL_ICON[k]} size={24} /></span>
              <b className="s-skillname">{SKILL_LABEL[k]}</b>
              <Stepper label={SKILL_LABEL[k]} value={v} min={0} max={Math.min(MAX_SKILL, v + Math.max(0, left))} onChange={(n) => setSkills({ ...skills, [k]: n })} />
            </div>
            <div className="s-segbar" aria-hidden="true">
              {Array.from({ length: MAX_SKILL }, (_, i) => <i key={i} className={i < v ? 'on' : ''} />)}
            </div>
            <p className="k-muted s-text">{SKILL_TEXT[k][v <= 2 ? 0 : v <= 4 ? 1 : v <= 6 ? 2 : v <= 8 ? 3 : 4]}</p>
          </Card>
        );
      })}
    </>
  );
}

// ——— step 3: place ———

function level(v: number, steps: number[]): number {
  let n = 1;
  for (const s of steps) if (v > s) n++;
  return Math.min(5, n);
}

function Meter({ n, tone }: { n: number; tone: 'ok' | 'warn' | 'accent' }) {
  return (
    <span className={`s-meter ${tone}`} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}
    </span>
  );
}

function regionFacts(country: CountryDef, region: RegionDef) {
  const dev = DATA.roles.find((r) => r.id === 'developer')?.salary.junior ?? 1900;
  const garage = DATA.offices.find((o) => o.id === 'garage')?.rent ?? 450;
  const salary = Math.round((dev * country.salaryIndex * region.costIndex) / 50) * 50;
  const rent = Math.round((garage * country.rentIndex * region.costIndex) / 10) * 10;
  const users = curveAt(country.internetUsers, 2000);
  const cost = country.salaryIndex * region.costIndex;
  const costLvl = level(cost, [0.85, 1.05, 1.2, 1.4]);
  const costWord = ['Très bas', 'Bas', 'Moyens', 'Élevés', 'Très élevés'][costLvl - 1];
  const rentLvl = level(country.rentIndex * region.costIndex, [0.85, 1.05, 1.2, 1.4]);
  const rentWord = ['Très bas', 'Bas', 'Moyens', 'Élevés', 'Très élevés'][rentLvl - 1];
  const marketLvl = level(users, [3, 6, 12, 25]);
  const marketWord = ['Petite', 'Modeste', 'Moyenne', 'Grande', 'Immense'][marketLvl - 1];
  const invLvl = level(region.investors, [0.2, 0.4, 0.6, 0.8]);
  const invWord = ['Très rares', 'Rares', 'Quelques-uns', 'Nombreux', 'Partout'][invLvl - 1];
  return { salary, rent, users, costLvl, costWord, rentLvl, rentWord, marketLvl, marketWord, invLvl, invWord };
}

function PlaceStep({ country, region, onCountry, onRegion }: { country: CountryDef; region: RegionDef; onCountry: (c: CountryDef) => void; onRegion: (r: RegionDef) => void }) {
  const f = regionFacts(country, region);
  const best = [...country.regions].sort((a, b) => b.investors - a.investors)[0];
  const [continent, setContinent] = useState(country.continent ?? 'Europe');
  const shown = DATA.countries.filter((c) => (c.continent ?? 'Europe') === continent);
  return (
    <>
      <Card>
        <div className="k-between">
          <span className="k-kicker">Pays</span>
          <span className="k-muted">{DATA.countries.length} pays</span>
        </div>
        <div className="s-continents" role="tablist" aria-label="Continent">
          {CONTINENTS.filter((k) => DATA.countries.some((c) => (c.continent ?? 'Europe') === k)).map((k) => (
            <button key={k} role="tab" aria-selected={k === continent} className={k === continent ? 'on' : ''} onClick={() => setContinent(k)}>
              {k}
            </button>
          ))}
        </div>
        <div className="s-countries" role="radiogroup" aria-label="Pays">
          {shown.map((c) => (
            <button key={c.id} role="radio" aria-checked={c.id === country.id} className={c.id === country.id ? 'on' : ''} onClick={() => onCountry(c)}>
              <i style={{ background: COUNTRY_COLORS[c.code] ?? FALLBACK_COLORS[DATA.countries.indexOf(c) % FALLBACK_COLORS.length] }}>{c.code}</i>
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      </Card>
      <Card>
        <div className="k-between">
          <span className="k-kicker">Région</span>
          <span className="k-muted">{country.regions.length} régions</span>
        </div>
        <div className="s-regions" role="radiogroup" aria-label="Région">
          {country.regions.map((r) => (
            <button key={r.id} role="radio" aria-checked={r.id === region.id} className={r.id === region.id ? 'on' : ''} onClick={() => onRegion(r)}>
              <b>{r.name}</b>
              {r.id === region.id && <Icon name="check" size={20} />}
            </button>
          ))}
        </div>
      </Card>
      <Card>
        <div className="k-between">
          <span className="k-kicker">Ce que ça change</span>
          <b className="s-small">{region.name}, {country.name}</b>
        </div>
        <Fact title="Salaires" text={`Un développeur débutant : ${formatMoney(f.salary)} par mois`} word={f.costWord} n={f.costLvl} tone={f.costLvl >= 4 ? 'warn' : f.costLvl <= 2 ? 'ok' : 'accent'} />
        <Fact title="Loyers" text={`Un garage pour ${formatMoney(f.rent)} par mois`} word={f.rentWord} n={f.rentLvl} tone={f.rentLvl >= 4 ? 'warn' : f.rentLvl <= 2 ? 'ok' : 'accent'} />
        <Fact title="Taille du marché" text={`${f.users.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} millions d’internautes ${inCountry(country)}`} word={f.marketWord} n={f.marketLvl} tone="accent" />
        <Fact title="Investisseurs" text={f.invLvl >= 4 ? 'Les business angels sont à ta porte' : f.invLvl >= 3 ? 'Quelques business angels dans la région' : 'Peu de business angels près de chez toi'} word={f.invWord} n={f.invLvl} tone={f.invLvl <= 2 ? 'warn' : f.invLvl >= 4 ? 'ok' : 'accent'} />
        {best && best.id !== region.id && (
          <p className="s-note">En {best.name}, les investisseurs sont plus nombreux, mais salaires et loyers y sont souvent plus hauts.</p>
        )}
      </Card>
    </>
  );
}

const CONTINENTS: NonNullable<CountryDef['continent']>[] = ['Europe', 'Amériques', 'Afrique', 'Asie', 'Moyen-Orient', 'Océanie'];
/** dark enough for white text (contrast 4.5:1) */
const FALLBACK_COLORS = ['#3f5fd0', '#8a6a12', '#b03a2e', '#a5326a', '#2a6e8f', '#0f6e5c', '#6247d9', '#9c4609', '#4a5a1f', '#7a3fa0'];
const COUNTRY_COLORS: Record<string, string> = { FR: '#3f5fd0', BE: '#8a6a12', CH: '#c0392b', CA: '#b2386a', US: '#2a6e8f', DE: '#3d3a4a', UK: '#2f5aa8', GB: '#2f5aa8', ES: '#c0702a', IT: '#2fa67f' };

function Fact({ title, text, word, n, tone }: { title: string; text: string; word: string; n: number; tone: 'ok' | 'warn' | 'accent' }) {
  return (
    <div className="s-fact">
      <div>
        <b>{title}</b>
        <span>{text}</span>
      </div>
      <div className="s-fact-level">
        <em className={tone}>{word}</em>
        <Meter n={n} tone={tone} />
      </div>
    </div>
  );
}

// ——— step 4: difficulty ———

function DifficultyStep(p: {
  difficulty: Difficulty;
  setDifficulty: (d: Difficulty) => void;
  investment: number;
  setInvestment: (v: number) => void;
  country: CountryDef;
  region: RegionDef;
  founderName: string;
  companyName: string;
  look: Look;
  skills: SkillMap;
}) {
  const savings = p.country.savings;
  const rent = useMemo(() => regionFacts(p.country, p.region).rent, [p.country, p.region]);
  const kept = savings - p.investment;
  return (
    <>
      <div className="s-radios" role="radiogroup" aria-label="Difficulté">
        <button role="radio" aria-checked={p.difficulty === 'normal'} className={`s-radio ${p.difficulty === 'normal' ? 'on' : ''}`} onClick={() => p.setDifficulty('normal')}>
          <i aria-hidden="true" />
          <span>
            <span className="k-row s-radio-title"><b>Normal</b><Chip tone="ok">Conseillé pour commencer</Chip></span>
            <span className="s-radio-text">Si ta société fait faillite, elle est liquidée. Tu gardes ton patrimoine personnel, tu perds en réputation et tu peux en relancer une.</span>
          </span>
        </button>
        <button role="radio" aria-checked={p.difficulty === 'hard'} className={`s-radio ${p.difficulty === 'hard' ? 'on' : ''}`} onClick={() => p.setDifficulty('hard')}>
          <i aria-hidden="true" />
          <span>
            <span className="k-row s-radio-title"><b>Difficile</b></span>
            <span className="s-radio-text">La faillite de ta société termine la partie.</span>
          </span>
        </button>
      </div>
      <Card>
        <div className="k-between">
          <span className="k-kicker">Apport de départ</span>
          <b className="s-money">{formatMoney(p.investment)}</b>
        </div>
        <input
          className="s-range"
          type="range"
          min={0}
          max={savings}
          step={1000}
          value={p.investment}
          onChange={(e) => p.setInvestment(Number(e.target.value))}
          aria-label="Argent versé à ta société"
          aria-valuetext={formatMoney(p.investment)}
          style={{ '--pct': `${(p.investment / savings) * 100}%` } as React.CSSProperties}
        />
        <p className="k-muted s-text">
          Tes économies : {formatMoney(savings)}. Tu verses {formatMoney(p.investment)} à {p.companyName || 'ta société'}, tu gardes {formatMoney(kept)} pour toi.
        </p>
      </Card>
      <Card>
        <span className="k-kicker">Ton départ</span>
        <div className="k-row">
          <Avatar look={p.look} size={72} bg="#fff3e6" />
          <div className="s-who">
            <b>{p.founderName}</b>
            <span className="k-muted">Fondateur, 100 % du capital</span>
          </div>
        </div>
        <div className="s-recap-skills">
          {SKILLS.map((k) => (
            <span key={k}>{SKILL_LABEL[k]}<b>{p.skills[k]}</b></span>
          ))}
        </div>
        <dl className="s-recap">
          <div><dt>Société</dt><dd>{p.companyName}</dd></div>
          <div><dt>Lieu</dt><dd>{p.region.name}, {p.country.name}</dd></div>
          <div><dt>Premier local</dt><dd>Un garage, {formatMoney(rent)} par mois</dd></div>
          <div><dt>Début</dt><dd>Lundi 3 janvier 2000</dd></div>
          <div><dt>Difficulté</dt><dd>{p.difficulty === 'hard' ? 'Difficile' : 'Normal'}</dd></div>
        </dl>
      </Card>
    </>
  );
}
