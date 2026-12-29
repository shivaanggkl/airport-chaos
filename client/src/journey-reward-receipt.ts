const storageKey = 'airport-chaos-journey-reward-receipt';

export function storeJourneyRewardReceipt(attemptId: string, pilotId: string, credits: number, missionId?: string, aircraft: string[] = []): void {
  try {
    if (Number.isSafeInteger(credits) && (credits > 0 || credits === 0 && (missionId || aircraft.length))) {
      sessionStorage.setItem(storageKey, JSON.stringify({ attemptId, pilotId, credits, missionId, aircraft }));
    } else {
      sessionStorage.removeItem(storageKey);
    }
  } catch { /* The journey still opens if session storage is unavailable. */ }
}

export function takeJourneyRewardReceipt(attemptId: string, pilotId: string): number {
  return takeJourneyCompletionReceipt(attemptId,pilotId)?.credits ?? 0;
}

export function takeJourneyCompletionReceipt(attemptId: string, pilotId: string): {credits:number;missionId?:string;aircraft?:string[]}|undefined {
  try {
    const stored = sessionStorage.getItem(storageKey);
    sessionStorage.removeItem(storageKey);
    if (!stored) return undefined;
    const receipt = JSON.parse(stored) as { attemptId?: string; pilotId?: string; credits?: number; missionId?:string; aircraft?: string[] };
    if(receipt.attemptId!==attemptId||receipt.pilotId!==pilotId||!Number.isSafeInteger(receipt.credits)||receipt.credits!<0)return undefined;
    const aircraft = Array.isArray(receipt.aircraft) ? receipt.aircraft.filter(id => typeof id === 'string') : [];
    return {credits:receipt.credits!, ...(aircraft.length ? { aircraft } : {}), missionId:typeof receipt.missionId==='string'?receipt.missionId:undefined};
  } catch { return undefined; }
}

type LiveResult = {
  attemptId: string;
  status: string;
  firstClearCredits: number;
  settlement?: { balance: number; aircraft: string[] };
};

// Hold the live receipt through victory cinematics. Durable attempt snapshots
// contain the amount for the results label but never a new settlement.
export class JourneyReward {
  private receipt?: { id: string; credits: number; aircraft: string[]; shown: boolean };

  accept(result: LiveResult): void {
    const { settlement, firstClearCredits: credits, attemptId: id } = result;
    if (!settlement || result.status !== 'COMPLETED' || this.receipt?.id === id ||
        !Number.isSafeInteger(credits) || credits <= 0 || !Number.isSafeInteger(settlement.balance) ||
        settlement.balance < credits) return;
    this.receipt = { id, credits, aircraft: settlement.aircraft, shown: false };
  }

  present(id: string, collect: (credits: number) => void): void {
    const receipt = this.receipt;
    if (!receipt || receipt.id !== id || receipt.shown) return;
    receipt.shown = true;
    collect(receipt.credits);
  }

  returning(id: string, continued: boolean) {
    const receipt = this.receipt;
    if (!receipt || receipt.id !== id) return { credits: 0, aircraft: [] };
    // An early Coin Hunt cash-out can go straight to Journey without a result card.
    return { credits: receipt.shown ? 0 : receipt.credits,
      aircraft: continued && receipt.shown ? receipt.aircraft : [] };
  }
}
