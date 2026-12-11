// The ranking of the tech fortunes: fictional entrepreneurs whose fortune follows the waves of the era (the 2000 bubble,
// social networks, mobile, cloud, AI). The player's fortune is placed among them: climbing it is the goal of the game.
// The biggest of them run the giants that make buyout offers and defend their markets.
import type { Curve, GameData, GameState } from '../../core/types';
import { curveAt, yearOf } from '../../core/util';
import { fortune } from '../finance/selectors';

export interface RivalDef {
  id: string;
  name: string;
  company: string;
  /** what the company does, in a few words */
  trade: string;
  country: string;
  /** fortune by year, millions of euros (0 = not rich yet) */
  curve: Curve;
  /** the company buys others and defends its markets (giant) */
  giant?: boolean;
}

export const RIVALS: RivalDef[] = [
  { id: 'hallberg', name: 'Victor Hallberg', company: 'Orbis', trade: 'logiciels', country: 'États-Unis', giant: true, curve: [[2000, 52000], [2000.3, 60000], [2002.5, 36000], [2008, 48000], [2009, 39000], [2015, 72000], [2020, 105000], [2026, 135000]] },
  { id: 'kessler', name: 'Ada Kessler', company: 'Nexalis', trade: 'moteur de recherche', country: 'États-Unis', giant: true, curve: [[2000, 0], [2001, 30], [2003, 900], [2004.6, 9000], [2008, 21000], [2009, 16000], [2015, 48000], [2020, 90000], [2026, 118000]] },
  { id: 'albrecht', name: 'Clara Albrecht', company: 'Socialis', trade: 'réseau social', country: 'États-Unis', giant: true, curve: [[2000, 0], [2004.2, 0], [2005, 40], [2007, 1500], [2009, 4000], [2012.4, 18000], [2018, 60000], [2022, 45000], [2026, 150000]] },
  { id: 'tanabe', name: 'Hiroshi Tanabe', company: 'Kobalt Systems', trade: 'matériel', country: 'Japon', giant: true, curve: [[2000, 17000], [2003, 10500], [2008, 15000], [2009, 11000], [2020, 21000], [2026, 23000]] },
  { id: 'haoran', name: 'Lin Haoran', company: 'Dragonfly', trade: 'commerce en ligne', country: 'Chine', giant: true, curve: [[2000, 0], [2001, 15], [2005, 1800], [2010, 14000], [2015, 34000], [2020, 52000], [2023, 30000], [2026, 38000]] },
  { id: 'varma', name: 'Sunita Varma', company: 'Altamira', trade: 'télécoms et mobile', country: 'Inde', giant: true, curve: [[2000, 2800], [2002, 1900], [2008, 8500], [2015, 24000], [2026, 39000]] },
  { id: 'verhoeven', name: 'Thomas Verhoeven', company: 'Datavault', trade: 'cloud', country: 'Pays-Bas', giant: true, curve: [[2000, 60], [2006, 300], [2009, 1500], [2014, 6000], [2020, 17000], [2026, 29000]] },
  { id: 'marchetti', name: 'Leon Marchetti', company: 'Helion Media', trade: 'portail web', country: 'États-Unis', curve: [[2000, 26000], [2000.3, 31000], [2001, 7000], [2003, 1600], [2010, 2400], [2026, 2900]] },
  { id: 'hadad', name: 'Noor Hadad', company: 'Synapse', trade: 'intelligence artificielle', country: 'Émirats arabes unis', curve: [[2000, 0], [2014, 0], [2016, 60], [2020, 1800], [2023, 24000], [2026, 68000]] },
  { id: 'mensah', name: 'Ama Mensah', company: 'Payline', trade: 'paiement', country: 'Royaume-Uni', curve: [[2000, 12], [2005, 280], [2012, 2900], [2020, 14500], [2026, 21000]] },
  { id: 'ortega', name: 'Rafael Ortega', company: 'Cinéflux', trade: 'vidéo à la demande', country: 'Espagne', curve: [[2000, 5], [2007, 350], [2014, 3800], [2020, 11500], [2026, 9500]] },
  { id: 'sandstrom', name: 'Elio Sandström', company: 'Quantix', trade: 'logiciel d’entreprise', country: 'Suède', curve: [[2000, 1100], [2002, 700], [2010, 2900], [2020, 7600], [2026, 8800]] },
  { id: 'fontaine', name: 'Lucie Fontaine', company: 'Studio Pixelle', trade: 'jeux vidéo', country: 'Canada', curve: [[2000, 12], [2008, 380], [2016, 2900], [2026, 4800]] },
  { id: 'barakat', name: 'Inès Barakat', company: 'Voyagia', trade: 'voyage en ligne', country: 'France', curve: [[2000, 110], [2001.5, 60], [2006, 850], [2015, 2800], [2020.3, 1700], [2026, 4300]] },
  { id: 'brekke', name: 'Jonas Brekke', company: 'Fjordnet', trade: 'messagerie', country: 'Norvège', curve: [[2000, 180], [2005, 1300], [2012, 5600], [2020, 8700], [2026, 9200]] },
  { id: 'dumoulin', name: 'Pierre-Alain Dumoulin', company: 'Médiaplex', trade: 'portail web', country: 'France', curve: [[2000, 2300], [2000.3, 2600], [2001.5, 550], [2005, 850], [2015, 1150], [2026, 1350]] },
  { id: 'delorme', name: 'Marc Delorme', company: 'Annoncia', trade: 'petites annonces', country: 'France', curve: [[2000, 30], [2006, 550], [2012, 1900], [2026, 2400]] },
  { id: 'lenoir', name: 'Gaspard Lenoir', company: 'Webcity', trade: 'hébergement web', country: 'Belgique', curve: [[2000, 7], [2005, 85], [2012, 330], [2020, 880], [2026, 1000]] },
  { id: 'legall', name: 'Yannick Le Gall', company: 'Armorweb', trade: 'agence web', country: 'France', curve: [[2000, 2], [2004, 6], [2010, 24], [2020, 58], [2026, 70]] },
  { id: 'russo', name: 'Sofia Moretti-Lund', company: 'Clicmarché', trade: 'comparateur de prix', country: 'Suisse', curve: [[2000, 4], [2003, 18], [2010, 140], [2020, 420], [2026, 520]] },
];

/** a rival's fortune on a day, € */
export function rivalFortune(r: RivalDef, day: number): number {
  return Math.max(0, curveAt(r.curve, yearOf(day))) * 1e6;
}

export interface RankRow {
  id: string;
  name: string;
  company: string;
  trade: string;
  country: string;
  fortune: number;
  player: boolean;
  rank: number;
}

/** the ranking today: rivals already rich (at least 1 M€) and the player, richest first */
export function ranking(s: GameState, data: GameData, playerFortune = fortune(s, data)): RankRow[] {
  const day = s.clock.day;
  const rows: RankRow[] = RIVALS.map((r) => ({ id: r.id, name: r.name, company: r.company, trade: r.trade, country: r.country, fortune: rivalFortune(r, day), player: false, rank: 0 })).filter((r) => r.fortune >= 1e6);
  rows.push({ id: 'player', name: s.founder.name, company: s.company.name, trade: 'ta société', country: data.countries.find((c) => c.id === s.country)?.name ?? '', fortune: Math.max(0, playerFortune), player: true, rank: 0 });
  rows.sort((a, b) => b.fortune - a.fortune || (a.player ? -1 : 1));
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}

export function playerRank(s: GameState, data: GameData, playerFortune?: number): number {
  return ranking(s, data, playerFortune).find((r) => r.player)!.rank;
}

/** the rival just above the player (the next one to pass), or null when first */
export function nextRival(s: GameState, data: GameData): RankRow | null {
  const rows = ranking(s, data);
  const i = rows.findIndex((r) => r.player);
  return i > 0 ? rows[i - 1] : null;
}

/** the giants that exist today (rich enough to buy companies), biggest first */
export function giants(s: GameState): RivalDef[] {
  return RIVALS.filter((r) => r.giant && rivalFortune(r, s.clock.day) >= 3e9).sort((a, b) => rivalFortune(b, s.clock.day) - rivalFortune(a, s.clock.day));
}
