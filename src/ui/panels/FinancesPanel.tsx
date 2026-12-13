// Panel « finances »: overview · funding · loan · angels · captable · offer:<id> · holder:<id> (buy back a shareholder), and the ambition screens
// rounds · board · ipo · exit · buyout:<id> (docs/v1.md section 6).
import type { GameState } from '../../engine/core/types';
import { useStore } from '../../game/store';
import { ambitionFinanceScreen } from './ambition/FinanceScreens';
import { BuyoutHolderScreen } from './finances/BuyoutHolder';
import { CapTableScreen } from './finances/CapTableScreen';
import { AngelsForm, FundingHub, LoanForm, OfferScreen } from './finances/Funding';
import { FinanceOverview } from './finances/FinanceOverview';

export function FinancesView({ g, sub }: { g: GameState; sub: string | null }) {
  if (sub === 'funding') return <FundingHub g={g} />;
  if (sub === 'loan') return <LoanForm g={g} />;
  if (sub === 'angels') return <AngelsForm g={g} />;
  if (sub === 'captable') return <CapTableScreen g={g} />;
  if (sub?.startsWith('holder:')) {
    const h = g.company.capTable.find((x) => x.id === sub.slice(7));
    if (h) return <BuyoutHolderScreen g={g} h={h} />;
  }
  if (sub?.startsWith('offer:')) {
    const offer = g.company.offers.find((o) => o.id === sub.slice(6));
    if (offer) return <OfferScreen g={g} offer={offer} />;
  }
  const ambition = ambitionFinanceScreen(g, sub);
  if (ambition) return ambition;
  return <FinanceOverview g={g} />;
}

export default function FinancesPanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <FinancesView key={ui.sub ?? ''} g={ui.game} sub={ui.sub} />;
}
