// A game state filled by hand (22 May 2000) to look at the panels and test them while the engine systems are stubs.
import type { Competitor, GameState, Look, MonthSnapshot, Person, Product } from '../../../engine/core/types';
import { dateToDay } from '../../../engine/core/util';
import { newGame, type NewGameSetup } from '../../../engine/game';

const look = (top: string, hair = '#3B2A20', hairKind: Look['hairKind'] = 'short'): Look => ({ skin: '#E9B48A', hair, hairKind, outfit: 'tee', top, pants: '#3B3F5C', shoes: '#F4F1EA' });

export const DEMO_SETUP: NewGameSetup = {
  founderName: 'Camille Martin',
  companyName: 'Kelvia',
  look: look('#3F6FE0'),
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal',
  investment: 25000,
  seed: 7,
};

/** a new game, nothing done yet (for the empty states) */
export function emptyGame(): GameState {
  return newGame(DEMO_SETUP);
}

export function demoGame(): GameState {
  const s = newGame(DEMO_SETUP);
  const today = dateToDay(2000, 5, 22);
  s.clock = { day: today, hour: 14 };
  s.seq = 100;

  const founder = s.people[0];
  Object.assign(founder, {
    tech: { php4: 6, mysql: 5 },
    traits: ['curious'],
    energy: 58,
    morale: 80,
    task: { kind: 'feature', productId: 'p1', featureId: 'accounts' },
  } satisfies Partial<Person>);

  s.people.push(
    {
      id: 'e1',
      name: 'Léa Marchand',
      role: 'developer',
      seniority: 'confirmed',
      founder: false,
      look: look('#2FA67F', '#B4462B', 'long'),
      skills: { dev: 7, design: 5, sales: 2, management: 3 },
      tech: { php4: 5, mysql: 4, perl: 3 },
      traits: ['careful'],
      salary: 2500,
      energy: 76,
      morale: 88,
      task: { kind: 'feature', productId: 'p2', featureId: 'search' },
      desk: 1,
      hiredDay: dateToDay(2000, 3, 1),
    },
    {
      id: 'e2',
      name: 'Karim Benali',
      role: 'developer',
      seniority: 'junior',
      founder: false,
      look: look('#E8872E', '#1E1A17', 'beard'),
      skills: { dev: 5, design: 2, sales: 3, management: 1 },
      tech: { php4: 3 },
      traits: ['fast', 'demanding'],
      salary: 1900,
      energy: 32,
      morale: 45,
      task: { kind: 'bugs', productId: 'p1' },
      desk: 2,
      hiredDay: dateToDay(2000, 4, 10),
      training: {},
    },
  );

  const troczone: Product = {
    id: 'p1',
    name: 'Troczone',
    typeId: 'classifieds',
    stage: 'live',
    createdDay: dateToDay(2000, 1, 4),
    launchDay: dateToDay(2000, 3, 15),
    stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' },
    features: [
      { id: 'listings', status: 'live', mode: 'careful', total: { dev: 160, design: 40 }, done: { dev: 160, design: 40 } },
      { id: 'search', status: 'live', mode: 'careful', total: { dev: 120, design: 30 }, done: { dev: 120, design: 30 } },
      { id: 'photos', status: 'live', mode: 'fast', total: { dev: 50, design: 20 }, done: { dev: 50, design: 20 } },
      { id: 'accounts', status: 'building', mode: 'careful', total: { dev: 90, design: 20 }, done: { dev: 60, design: 8 } },
      { id: 'messaging', status: 'planned', mode: 'careful', total: { dev: 130, design: 30 }, done: {} },
    ],
    quality: 72,
    bugs: 4,
    debt: 22,
    users: 12400,
    revenueModel: 'ads',
    price: 2,
    marketing: 500,
    servers: 1,
    load: 0.71,
    monthRevenue: 2150,
    history: [
      { month: 2, users: 1800, revenue: 260, quality: 68 },
      { month: 3, users: 11480, revenue: 2950, quality: 72 },
    ],
  };

  const debarras: Product = {
    id: 'p2',
    name: 'Débarras',
    typeId: 'classifieds',
    stage: 'building',
    createdDay: dateToDay(2000, 4, 20),
    launchDay: null,
    stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' },
    features: [
      { id: 'listings', status: 'live', mode: 'fast', total: { dev: 115, design: 30 }, done: { dev: 115, design: 30 } },
      { id: 'search', status: 'building', mode: 'fast', total: { dev: 90, design: 22 }, done: { dev: 70, design: 10 } },
    ],
    quality: 55,
    bugs: 9,
    debt: 38,
    users: 0,
    revenueModel: 'options',
    price: 5,
    marketing: 0,
    servers: 1,
    load: 0,
    monthRevenue: 0,
    history: [],
  };
  s.products.push(troczone, debarras);

  const comp = (c: Partial<Competitor> & Pick<Competitor, 'id' | 'name' | 'color' | 'users'>): Competitor => ({
    typeId: 'classifieds',
    quality: 60,
    priceLevel: 0.5,
    marketing: 3000,
    cash: 200000,
    techId: 'php4',
    foundedDay: dateToDay(1998, 6, 1),
    alive: true,
    lastMove: null,
    ...c,
  });
  s.competitors.push(
    comp({ id: 'c1', name: 'Bazardo', color: '#E8872E', users: 64000, quality: 62, marketing: 8000, cash: 900000, lastMove: 'A baissé le prix de ses options de 10 %' }),
    comp({ id: 'c2', name: 'Annoncia', color: '#3F6FE0', users: 23000, quality: 55, priceLevel: 0.45, cash: 2250000, techId: 'perl', lastMove: 'A levé 2 M€ auprès de Sillon Capital' }),
    comp({ id: 'c3', name: 'Le Grenier', color: '#2FA67F', users: 9000, quality: 48, priceLevel: 0.3, marketing: 500, cash: 30000, foundedDay: dateToDay(2000, 5, 2), lastMove: 'Vient d’ouvrir, avec des annonces gratuites' }),
    comp({ id: 'c4', name: 'Vendtout', color: '#C2477A', users: 0, quality: 30, cash: 0, foundedDay: dateToDay(1999, 2, 1), alive: false, lastMove: 'A fermé après l’éclatement de la bulle' }),
  );

  s.candidates.push(
    {
      id: 'k1',
      name: 'Inès Morel',
      role: 'designer',
      seniority: 'confirmed',
      look: look('#D9608A', '#2B1D16', 'bun'),
      skills: { dev: 2, design: 7, sales: 4, management: 2 },
      shown: { dev: 3, design: 6, sales: 4, management: 2 },
      tech: {},
      traits: ['curious'],
      ask: 2100,
      availableDay: today + 7,
      expiresDay: today + 20,
      jobId: 'j1',
      interviewed: false,
      interviewDay: today,
    },
    {
      id: 'k2',
      name: 'Hugo Petit',
      role: 'developer',
      seniority: 'confirmed',
      look: look('#4A7A8C'),
      skills: { dev: 7, design: 2, sales: 2, management: 3 },
      shown: { dev: 7, design: 2, sales: 2, management: 3 },
      tech: { java: 6, mysql: 4 },
      traits: ['tireless'],
      ask: 2700,
      availableDay: today + 21,
      expiresDay: today + 30,
      jobId: 'j1',
      interviewed: true,
      interviewDay: null,
    },
    {
      id: 'k3',
      name: 'Sarah Nguyen',
      role: 'developer',
      seniority: 'junior',
      look: look('#7A4FD0', '#1E1A17', 'long'),
      skills: { dev: 5, design: 3, sales: 2, management: 1 },
      shown: { dev: 6, design: 3, sales: 2, management: 1 },
      tech: { php4: 2 },
      traits: [],
      ask: 1850,
      availableDay: today,
      expiresDay: today + 12,
      jobId: 'j1',
      interviewed: false,
      interviewDay: null,
    },
  );
  s.jobs.push({ id: 'j1', role: 'designer', seniority: 'confirmed', techId: null, salaryMax: 2400, channel: 'press', createdDay: today - 9, endsDay: today + 21 });

  const c = s.company;
  c.cash = 18400;
  c.months = [
    { month: 0, lines: { equity: 25000, rent: 450, servers: 40, other: 120 } },
    { month: 1, lines: { loanIn: 20000, rent: 450, servers: 2540, other: 90, interest: 0 } },
    { month: 2, lines: { revenue: 260, salaries: 2500, rent: 450, servers: 190, marketing: 300, interest: 115, loanRepay: 365, other: 60 } },
    { month: 3, lines: { revenue: 2950, salaries: 4400, rent: 450, servers: 190, marketing: 500, recruiting: 600, interest: 113, loanRepay: 367, other: 170 } },
  ];
  c.current = { month: 4, lines: { revenue: 2150, recruiting: 600 } };
  c.loans.push({ id: 'l1', lender: 'Banque du Confluent', principal: 20000, remaining: 19268, rate: 0.07, monthly: 480, startDay: dateToDay(2000, 2, 1), months: 48 });
  c.requests.push({ id: 'r1', kind: 'loan', amount: 15000, preMoney: null, startedDay: today - 6, readyDay: today + 12 });
  c.offers.push({ id: 'o1', investor: 'Rhône Angels', kind: 'angel', amount: 150000, preMoney: 500000, rate: null, months: null, conditions: ['Un siège d’observateur au conseil', 'Rapport financier chaque trimestre'], expiresDay: today + 20, status: 'pending' });

  s.founder.reputation = 34;
  const snap = (month: number, cash: number, users: number, revenue: number, costs: number, headcount: number): MonthSnapshot => ({ month, cash, fortune: s.founder.cash + cash, users, revenue, costs, headcount });
  s.history = [snap(0, 24390, 0, 0, 610, 1), snap(1, 41310, 0, 0, 3080, 1), snap(2, 30900, 1800, 260, 3615, 2), snap(3, 16850, 11480, 2950, 6423, 3)];

  const news = (id: string, day: number, tag: GameState['news'][number]['tag'], title: string, body: string, effect?: string) => ({ id, day, tag, title, body, effect });
  s.news = [
    news('w6', today - 1, 'competitor', 'Annoncia lève 2 millions', 'Le site de petites annonces boucle une levée auprès de Sillon Capital malgré la frilosité ambiante.', 'Annoncia double son budget marketing pendant six mois.'),
    news('w5', dateToDay(2000, 5, 2), 'competitor', 'Le Grenier ouvre ses portes', 'Un nouveau site d’annonces gratuites se lance depuis Nantes.'),
    news('w4', dateToDay(2000, 4, 14), 'economy', 'Le Nasdaq poursuit sa chute', 'Les valeurs technologiques ont perdu plus du tiers de leur valeur depuis mars.', 'Les investisseurs demandent plus de traction avant de signer.'),
    news('w3', dateToDay(2000, 3, 15), 'company', 'Troczone est en ligne', 'Ton site de petites annonces ouvre au public.'),
    news('w2', dateToDay(2000, 3, 10), 'economy', 'Éclatement de la bulle internet', 'Après des mois d’euphorie, les valeurs internet s’effondrent en bourse.', 'Les levées de fonds deviennent nettement plus difficiles.'),
    news('w1', dateToDay(2000, 1, 20), 'tech', 'PHP 4 sort en version finale', 'Le langage des sites dynamiques gagne en vitesse et en solidité.', 'Les développeurs PHP sont plus productifs.'),
  ];
  return s;
}
