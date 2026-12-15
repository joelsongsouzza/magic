import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { SelectableAiDifficulty } from "../../constants/ai";
import { emptyBasics } from "../core/deck";
import type { EnemyDeck } from "../core/enemyDeck";
import { useCampaignStore } from "../store/campaignStore";
import { useCampaignEnemy } from "../useCampaignEnemy";

it("invalidates a previous opponent and ignores a late draw after difficulty changes", async () => {
  const enemy: EnemyDeck = { setCode: "NEW", colors: ["W", "G"], cards: [], basics: emptyBasics() };
  let finish!: (value: EnemyDeck) => void;
  const pending = new Promise<EnemyDeck>((resolve) => { finish = resolve; });
  const draw = vi.spyOn(useCampaignStore.getState(), "drawEnemy")
    .mockResolvedValueOnce({ ...enemy, setCode: "FIRST" })
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(enemy);
  const { result, rerender, unmount } = renderHook(
    (difficulty: SelectableAiDifficulty) => useCampaignEnemy("campaign", "limited", difficulty, true),
    { initialProps: "Easy" as SelectableAiDifficulty },
  );
  try {
    await waitFor(() => expect(result.current.enemy?.setCode).toBe("FIRST"));
    rerender("Medium");
    expect(result.current.enemy).toBeNull();
    expect(result.current.drawing).toBe(true);
    rerender("VeryHard");
    await waitFor(() => expect(result.current.enemy).toEqual(enemy));
    expect(draw).toHaveBeenLastCalledWith("campaign", "limited", "VeryHard");
    await act(async () => finish({ ...enemy, setCode: "LATE" }));
    expect(result.current.enemy).toEqual(enemy);
  } finally {
    unmount();
    draw.mockRestore();
  }
});
