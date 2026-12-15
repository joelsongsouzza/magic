import { useEffect, useMemo, useState } from "react";
import type { SelectableAiDifficulty } from "../constants/ai";
import type { DeckFormat } from "./core/deck";
import type { EnemyDeck } from "./core/enemyDeck";
import { useCampaignStore } from "./store/campaignStore";

/** Only expose the opponent drawn for the current settings, even during a slow redraw. */
export function useCampaignEnemy(id: string, format: DeckFormat, difficulty: SelectableAiDifficulty, enabled: boolean) {
  const [roll, setRoll] = useState(0);
  const request = useMemo(() => enabled ? { id, format, difficulty, roll } : null, [id, format, difficulty, roll, enabled]);
  const [result, setResult] = useState<{ request: typeof request; enemy: EnemyDeck | null } | null>(null);
  useEffect(() => {
    if (!request) return;
    let cancelled = false;
    useCampaignStore.getState().drawEnemy(request.id, request.format, request.difficulty).then(
      (enemy) => {
        if (!cancelled) setResult({ request, enemy });
      },
      (cause: unknown) => {
        if (cancelled) return;
        console.error("[campaign] could not draw an enemy:", cause);
        setResult({ request, enemy: null });
      },
    );
    return () => { cancelled = true; };
  }, [request]);

  const current = result?.request === request ? result : null;
  return {
    enemy: current?.enemy ?? null,
    drawing: enabled && !current,
    enemyFailed: current?.enemy === null,
    drawEnemy: () => setRoll((n) => n + 1),
  };
}
