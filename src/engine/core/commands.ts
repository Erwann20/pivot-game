// Everything the player can do goes through a Command, applied by dispatch() in src/engine/game.ts.
// Each command family is handled by one system (see the router in game.ts).
import type { Ambition, CardKind, Domain, Heading, Id, InventionAngle, MonetizationState, Role, Seniority, Stance, Task, Team, TechCategory } from './types';
import type { DelegationMode, Reliability, SiteKind, UpgradeKind } from './infraTypes';
import type { WealthCommand } from './wealthTypes';
import type { BrandCommand, DecorCommand } from './identityTypes';

export type { WealthCommand } from './wealthTypes';
export type { BrandCommand, DecorCommand } from './identityTypes';

export type TeamCommand =
  | { type: 'team/assign'; personId: Id; task: Task | null }
  /** teamId: the named team the hire joins */
  | { type: 'team/postJob'; role: Role; seniority: Seniority; techId: Id | null; salaryMax: number; channel: Id; teamId?: Id }
  | { type: 'team/cancelJob'; jobId: Id }
  /** plans the interview (the candidate comes to the office) or reveals the skills right away */
  | { type: 'team/interview'; candidateId: Id }
  | { type: 'team/hire'; candidateId: Id; salary: number }
  | { type: 'team/reject'; candidateId: Id }
  | { type: 'team/setSalary'; personId: Id; salary: number }
  | { type: 'team/fire'; personId: Id }
  | { type: 'team/moveOffice'; officeId: Id }
  // organisation (team system, org.ts and heads.ts)
  /** makes a person a team lead (on) or takes it back (their people go to their own lead) */
  | { type: 'team/setLead'; personId: Id; on: boolean }
  /** puts a person under a lead (a team lead or the founder) */
  | { type: 'team/setReportsTo'; personId: Id; leadId: Id }
  /** spreads everyone among the leads with room (the founder last) */
  | { type: 'team/arrangeOrg' }
  /** names the head of a domain (null: the founder decides again) */
  | { type: 'team/setHead'; domain: Domain; personId: Id | null }
  /** the marketing head's monthly envelope for campaigns, € */
  | { type: 'team/setMarketingBudget'; amount: number }
  // teams and job titles (team system, org.ts and titles.ts)
  /** a job title (null: back to the role). CTO, CPO, CMO, directeur commercial name the head of the domain; « Head of… »,
   *  « Lead… », « Responsable… » make a team lead; anything else is only a title */
  | { type: 'team/setTitle'; personId: Id; title: string | null }
  /** answers the raise a person asked after a prestigious title */
  | { type: 'team/answerRaise'; personId: Id; accept: boolean }
  /** a named team (org.teams): its lead (made a team lead, null for none), its people, and the product it is dedicated
   *  to (its people go on that product's board) */
  | { type: 'team/createTeam'; name: string; leadId: Id | null; memberIds: Id[]; productId?: Id | null; parentId?: Id | null }
  /** `personId` leads the team (null: nobody); the team they led goes on without them */
  | { type: 'team/setTeamLead'; teamId: Id; personId: Id | null }
  /** a team goes inside another team (null: to the top) */
  | { type: 'team/moveTeam'; teamId: Id; parentId: Id | null }
  /** a clean org chart: every team removed, everyone straight under the founder */
  | { type: 'team/resetOrg' }
  /** puts the teams and everyone's team back as they were (« Annuler » of the org chart) */
  | { type: 'team/restoreOrg'; teams: Team[]; placement: { id: Id; teamId?: Id }[] }
  | { type: 'team/renameTeam'; teamId: Id; name: string }
  /** dedicates a team to a product (null: to none); its people without work on another product go on its board */
  | { type: 'team/setTeamProduct'; teamId: Id; productId: Id | null }
  /** a person joins a team (null: leaves their team); a lead who changes team no longer leads the one they had */
  | { type: 'team/joinTeam'; personId: Id; teamId: Id | null }
  /** the team `fromId` joins the team `intoId`; its lead steps down and joins too */
  | { type: 'team/mergeTeams'; fromId: Id; intoId: Id }
  /** the team is undone: its people and its sub-teams go to the team above */
  | { type: 'team/dissolveTeam'; teamId: Id }
  /** portfolio (products/portfolio.ts): spreads developers, designers, supports and marketers among the live
   *  products, by their course (invest, keep, harvest) and what they need */
  | { type: 'team/spread' };

export type ProductCommand =
  | { type: 'product/create'; name: string; typeId: Id; stack: Record<TechCategory, Id>; featureIds: Id[]; revenueModel: Id }
  | { type: 'product/addFeature'; productId: Id; featureId: Id; mode: 'careful' | 'fast' }
  | { type: 'product/removeFeature'; productId: Id; featureId: Id }
  | { type: 'product/launch'; productId: Id }
  | { type: 'product/setPrice'; productId: Id; price: number }
  | { type: 'product/setRevenueModel'; productId: Id; revenueModel: Id }
  | { type: 'product/setMarketing'; productId: Id; budget: number }
  | { type: 'product/addServer'; productId: Id }
  | { type: 'product/removeServer'; productId: Id }
  | { type: 'product/close'; productId: Id }
  // product board (products system, board.ts)
  /** puts a card at the end of « À faire »: a new feature, an improvement of a live feature, bug fixing, refactoring, performance */
  | { type: 'product/planCard'; productId: Id; kind: CardKind; featureId?: Id; mode?: 'careful' | 'fast' }
  /** moves an idea to the end of « À faire » */
  | { type: 'product/promoteIdea'; productId: Id; ideaId: Id; mode?: 'careful' | 'fast' }
  | { type: 'product/dismissIdea'; productId: Id; ideaId: Id }
  /** up / down one place, to the top, or back to the ideas */
  | { type: 'product/moveCard'; productId: Id; cardId: Id; to: 'up' | 'down' | 'top' | 'ideas' }
  | { type: 'product/removeCard'; productId: Id; cardId: Id }
  | { type: 'product/setCardMode'; productId: Id; cardId: Id; mode: 'careful' | 'fast' }
  /** puts a product manager (or nobody) at the head of the board */
  | { type: 'product/setManager'; productId: Id; personId: Id | null }
  | { type: 'product/setAutopilot'; productId: Id; on: boolean; heading?: Heading }
  // inventions (products system, invent.ts and innovations.ts)
  /** invents a feature of its own and puts its card at the end of « À faire » */
  | { type: 'product/invent'; productId: Id; name: string; angle: InventionAngle; ambition: Ambition; segments: Id[]; mode?: 'careful' | 'fast' }
  /** a breakthrough innovation: a research project when it is not in the world yet, else a feature to catch up */
  | { type: 'product/research'; productId: Id; innovationId: Id }
  /** files a patent on an innovation the player invented with this product (delays the copies) */
  | { type: 'product/patent'; productId: Id; innovationId: Id }
  // marketing campaigns (products system, campaigns.ts): needs someone from marketing in the team
  /** a campaign on a channel with a total budget over some days; marketing work prepares it, then it runs */
  | { type: 'product/launchCampaign'; productId: Id; channel: Id; budget: number; days: number }
  | { type: 'product/stopCampaign'; productId: Id; campaignId: Id }
  // sales pipeline (products system, deals.ts)
  /** lets a prospect go (it leaves the pipeline) */
  | { type: 'product/dropDeal'; productId: Id; dealId: Id }
  // ecosystem (platforms system): productId is the platform brick
  /** plugs a brick into one of the player's products (on), or unplugs it */
  | { type: 'product/link'; productId: Id; targetId: Id; on: boolean }
  /** cuts a competitor client's access to the brick, or gives it back */
  | { type: 'product/platformClient'; productId: Id; dealId: Id; action: 'cut' | 'restore' }
  // living features (products system, featureLife.ts); a live feature is retired with product/removeFeature
  /** puts a card « rebuild this feature » at the end of « À faire » (satisfaction up, its debt back to zero) */
  | { type: 'product/reworkFeature'; productId: Id; featureId: Id }
  // monetization (systems/monetization): the price itself stays product/setPrice
  /** changes some monetization settings of a product (ad formats, sales of the slots, targeting, tiers, options) */
  | { type: 'product/setMonetization'; productId: Id; settings: MonetizationSettings }
  // portfolio (products system, portfolio.ts)
  /** the product's course in the portfolio: invest, keep, harvest */
  | { type: 'product/setStance'; productId: Id; stance: Stance }
  // resale (products system, resale.ts)
  /** puts a live product up for sale: buyers make offers within two to six weeks */
  | { type: 'product/putOnSale'; productId: Id }
  /** takes the product off the market (the offers waiting are turned down) */
  | { type: 'product/stopSale'; productId: Id }
  /** accepts an offer (the product leaves with its users, the money comes into the company) or turns it down */
  | { type: 'product/answerSale'; productId: Id; offerId: Id; accept: boolean }
  /** closes the product and brings part of its users into another of the player's products */
  | { type: 'product/merge'; productId: Id; intoId: Id };

/** the settings of MonetizationState the player chooses (the cached fields are left out) */
export type MonetizationSettings = Partial<Omit<MonetizationState, 'mood'>>;

export type FinanceCommand =
  /** founder moves personal money into the company (amount > 0) */
  | { type: 'finance/invest'; amount: number }
  | { type: 'finance/requestLoan'; amount: number; months: number }
  | { type: 'finance/requestAngels'; amount: number; preMoney: number }
  | { type: 'finance/acceptOffer'; offerId: Id }
  | { type: 'finance/rejectOffer'; offerId: Id }
  | { type: 'finance/repayLoan'; loanId: Id }
  | { type: 'finance/setFounderSalary'; amount: number }
  /** after a bankruptcy (normal difficulty) or the sale of the company: a new company with part of the personal money */
  | { type: 'finance/restart'; companyName: string; investment: number };

export type WorldCommand =
  | { type: 'world/choose'; eventId: Id; choiceId: Id }
  | { type: 'world/readNotices'; ids?: Id[] }
  | { type: 'world/setAutoPause'; on: boolean };

/** infrastructure (systems/infra): sites, room equipment, machines, products on the machines */
export type InfraCommand =
  /** opens a hosting tier: dedicated servers contract, colocation contract, server room works, datacenter */
  | { type: 'infra/openSite'; kind: SiteKind }
  /** closes an empty site (its equipment is sold) */
  | { type: 'infra/closeSite'; siteId: Id }
  /** works: one more row and more electrical power (room, datacenter) */
  | { type: 'infra/expand'; siteId: Id }
  /** buys (or rents, colocation racks) a rack, an air conditioner or a UPS on a free cell */
  | { type: 'infra/place'; siteId: Id; x: number; y: number; model: Id }
  | { type: 'infra/moveCell'; siteId: Id; cellId: Id; x: number; y: number }
  /** sells (or gives back) an empty rack, an air conditioner or a UPS */
  | { type: 'infra/removeCell'; siteId: Id; cellId: Id }
  /** buys a machine into a rack (first one with room when rackId is absent), or rents it (dedicated) */
  | { type: 'infra/buy'; siteId: Id; model: Id; rackId?: Id; productId?: Id | null }
  /** sells a machine (or gives back a rented one) */
  | { type: 'infra/sell'; machineId: Id }
  /** sells a machine and buys the newest model of its role in its place */
  | { type: 'infra/replace'; machineId: Id }
  | { type: 'infra/upgrade'; machineId: Id; kind: UpgradeKind }
  /** a machine for one product only, or shared (null) */
  | { type: 'infra/assign'; machineId: Id; productId: Id | null }
  /** moves a product to a site, to the cloud ('cloud') or back to its hosting offer (null) */
  | { type: 'infra/host'; productId: Id; host: Id | null }
  /** delegation (steward.ts): who runs the infrastructure, how reliable, with what monthly envelope (null: the
   *  manager's estimate) */
  | { type: 'infra/delegate'; mode?: DelegationMode; reliability?: Reliability; budget?: number | null }
  /** answers a big spending the manager proposed (datacenter, cloud) */
  | { type: 'infra/proposal'; proposalId: Id; accept: boolean };

/** crises (systems/crises), routed with the world's prefix */
export type CrisisCommand =
  /** answers an open crisis */
  | { type: 'world/respond'; crisisId: Id; responseId: Id }
  /** closes the card of a grave crisis without answering: time goes on, the deadline still runs */
  | { type: 'world/crisisLater'; crisisId: Id };

/** ambition system (systems/ambition): decisions that commit the company for years. They use the finance/ prefix and
 *  are routed to the ambition system by game.ts. */
export type AmbitionCommand =
  /** asks the venture funds for a round (term sheets in 4 to 8 weeks) */
  | { type: 'finance/requestRound'; amount: number }
  | { type: 'finance/acceptSheet'; sheetId: Id }
  | { type: 'finance/rejectSheet'; sheetId: Id }
  /** starts the listing on the stock market (about three months of preparation) */
  | { type: 'finance/ipo' }
  /** listed company: the founder sells a share (0..0.25) of his own shares */
  | { type: 'finance/sellShares'; fraction: number }
  | { type: 'finance/acceptBuyout'; offerId: Id }
  /** after the sale of the company: the founder retires, the career summary ends the game */
  | { type: 'finance/retire' }
  | { type: 'finance/rejectBuyout'; offerId: Id }
  /** bankers look for a buyer of the whole company */
  | { type: 'finance/seekBuyer' }
  /** buys a competitor, paid in cash or in new shares; merged into the player's product of the same market, or kept as a subsidiary */
  | { type: 'finance/acquire'; competitorId: Id; pay: 'cash' | 'shares'; mode: 'merge' | 'keep' }
  | { type: 'finance/subsidiary'; competitorId: Id; action: 'grow' | 'steady' | 'harvest' | 'merge' | 'sell' }
  | { type: 'finance/openCountry'; country: Id }
  | { type: 'finance/closeCountry'; country: Id }
  /** the company's course: specialist of its market, diversified group, or neither */
  | { type: 'finance/setStrategy'; strategy: 'none' | 'focus' | 'diversify' }
  /** big company spending (ambition/projects.ts): starts a project of the catalogue, or stops a running one */
  | { type: 'finance/startProject'; projectId: string }
  | { type: 'finance/stopProject'; runId: Id }
  /** company money to the shareholders: a dividend, or a buyback of the other shareholders' shares (ambition/payouts.ts) */
  | { type: 'finance/payout'; kind: 'dividend' | 'buyback'; amount: number }
  /** buys back part or all of one shareholder's shares (an angel, a fund) with the company's money (ambition/payouts.ts) */
  | { type: 'finance/buyOutHolder'; holderId: Id; fraction: number }
  /** places company money at the era's rate, or asks it back (it comes back in 30 days) */
  | { type: 'finance/placeCash'; amount: number }
  | { type: 'finance/withdrawCash'; amount: number };

export type Command = TeamCommand | ProductCommand | FinanceCommand | WorldCommand | InfraCommand | CrisisCommand | AmbitionCommand
  /** the founder's personal money (systems/wealth), logos (systems/identity/brand.ts), office decoration (systems/identity/decor.ts) */
  | WealthCommand | BrandCommand | DecorCommand;

export type CommandResult = { ok: true; id?: Id } | { ok: false; reason: string };

export const ok = (id?: Id): CommandResult => ({ ok: true, id });
export const fail = (reason: string): CommandResult => ({ ok: false, reason });
