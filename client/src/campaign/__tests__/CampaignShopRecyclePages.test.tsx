import "fake-indexeddb/auto";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CampaignRecyclePage } from "../../pages/CampaignRecyclePage";
import { CampaignShopPage } from "../../pages/CampaignShopPage";
import { listCampaignSaves, resetCampaignDbHandle, writeCampaignSave } from "../persistence/campaignDb";
import { resetLimitedPoolsCache } from "../persistence/limitedPools";
import { useCampaignStore } from "../store/campaignStore";
import { testPool } from "./fixtures";

vi.mock("../../audio/useAudioContext", () => ({ useAudioContext: () => {} }));
vi.mock("../../components/chrome/ScreenChrome", () => ({ ScreenChrome: () => null }));
// Card pictures and art come from Scryfall; the palette and text frames are enough here.
vi.mock("../../components/campaign/collection/useCardPicture", () => ({ useCardPicture: () => null }));
vi.mock("../../components/campaign/home/useArt", () => ({ useArt: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(async () => {
  for (const s of await listCampaignSaves()) await useCampaignStore.getState().remove(s.id);
  resetCampaignDbHandle();
  resetLimitedPoolsCache();
  useCampaignStore.setState({ saves: [], status: "idle" });
  vi.stubGlobal("__DRAFT_POOLS_URL__", "/draft-pools.json");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ tst: testPool() }))));
});

async function setup(patch: Record<string, unknown>) {
  const created = (await useCampaignStore.getState().create("Camp", "TST"))!;
  const save = { ...useCampaignStore.getState().saves.find((s) => s.id === created.id)!, ...patch };
  await writeCampaignSave(save);
  useCampaignStore.setState({ saves: [save], status: "ready" });
  return created.id;
}

const at = (path: string, element: React.ReactElement, route: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
      </Routes>
    </MemoryRouter>,
  );

describe("CampaignShopPage", () => {
  it("buys a booster with gold and disables what the player cannot afford", async () => {
    const id = await setup({ gold: 300 });
    at(`/campaign/${id}/shop`, <CampaignShopPage />, "/campaign/:id/shop");
    const buyOne = await screen.findByRole("button", { name: /^1 booster/ });
    expect(screen.getByRole("button", { name: /^10 boosters/ })).toBeDisabled();
    expect(buyOne).toBeEnabled();
    fireEvent.click(buyOne);
    await screen.findByText("Bought 1 booster(s). They are on your shelf.");
    expect(useCampaignStore.getState().saves[0].gold).toBe(50);
    expect(useCampaignStore.getState().saves[0].sealedBoosters).toHaveLength(13);
    await waitFor(() => expect(screen.getByRole("button", { name: /^1 booster/ })).toBeDisabled());
  });

  it("lists the daily cards", async () => {
    const id = await setup({ gold: 0 });
    at(`/campaign/${id}/shop`, <CampaignShopPage />, "/campaign/:id/shop");
    await screen.findByText("Card shop of the day");
    expect((await screen.findAllByRole("listitem")).length).toBeGreaterThan(0);
  });
});

describe("CampaignRecyclePage", () => {
  it("recycles all available groups once and marks only the first new copy in one grid", async () => {
    // Both rare groups yield the set's only mythic.
    const id = await setup({ inventory: { "TST:20": 25 } });
    at(`/campaign/${id}/recycle`, <CampaignRecyclePage />, "/campaign/:id/recycle");
    fireEvent.change(await screen.findByRole("combobox", { name: "Rarity" }), { target: { value: "rare" } });
    fireEvent.click(await screen.findByRole("button", { name: "Recycle duplicates (2 available)" }));
    const results = within(await screen.findByRole("dialog", { name: "Cards received (2)" }));
    expect(results.getAllByRole("list")).toHaveLength(1);
    expect(results.getAllByRole("img", { name: "M1" })).toHaveLength(2);
    expect(results.getAllByText("New!")).toHaveLength(1);
    expect(results.getByText("1 new card")).toBeInTheDocument();
    expect(results.queryByText(/booster|wildcard/i)).toBeNull();
    fireEvent.click(results.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("button", { name: "Recycle duplicates (0 available)" })).toBeDisabled();
    const [saved] = await listCampaignSaves();
    expect(saved.inventory).toEqual({ "TST:20": 5, "TST:22": 2 });
    expect(saved.counters.recycles).toBe(2);
  });

  it("counts and recycles only the chosen rarity, and flags the edition that can run automatically", async () => {
    // One batch of commons and two of rares in the same edition.
    const id = await setup({ inventory: { "TST:1": 14, "TST:20": 25 } });
    at(`/campaign/${id}/recycle`, <CampaignRecyclePage />, "/campaign/:id/recycle");
    expect(await screen.findByRole("button", { name: "Recycle duplicates (1 available)" })).toBeEnabled();
    expect(screen.getByRole("button", { pressed: true, name: /Automatic recycling available/ })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Rarity" }), { target: { value: "rare" } });
    expect(await screen.findByRole("button", { name: "Recycle duplicates (2 available)" })).toBeEnabled();
    fireEvent.change(screen.getByRole("combobox", { name: "Rarity" }), { target: { value: "uncommon" } });
    expect(await screen.findByRole("button", { name: "Recycle duplicates (0 available)" })).toBeDisabled();
    expect(screen.queryByRole("button", { pressed: true, name: /Automatic recycling available/ })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Rarity" }), { target: { value: "common" } });
    fireEvent.click(await screen.findByRole("button", { name: "Recycle duplicates (1 available)" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "Cards received (1)" })).getByRole("button", { name: "Close" }));
    const [saved] = await listCampaignSaves();
    expect(saved.inventory["TST:20"]).toBe(25); // rares untouched
    expect(saved.counters.recycles).toBe(1);
  });

  it("recognizes an existing foil when recycling one group", async () => {
    const id = await setup({ inventory: { "TST:20": 14, "TST:22:foil": 1 } });
    at(`/campaign/${id}/recycle`, <CampaignRecyclePage />, "/campaign/:id/recycle");
    fireEvent.change(await screen.findByRole("combobox", { name: "Rarity" }), { target: { value: "rare" } });
    fireEvent.click(await screen.findByRole("button", { name: "Recycle duplicates (1 available)" }));
    const results = within(await screen.findByRole("dialog", { name: "Cards received (1)" }));
    expect(results.getByText("No new cards")).toBeInTheDocument();
    expect(results.queryByText("New!")).toBeNull();
  });

  it("recycles ten commons into one uncommon", async () => {
    const id = await setup({ inventory: { "TST:1": 4, "TST:2": 3, "TST:3": 3 } });
    at(`/campaign/${id}/recycle`, <CampaignRecyclePage />, "/campaign/:id/recycle");
    const recycleButton = await screen.findByRole("button", { name: /^Recycle \(0\/10\)/ });
    expect(recycleButton).toBeDisabled();
    for (const [name, times] of [["C1", 4], ["C2", 3], ["C3", 3]] as const) {
      for (let i = 0; i < times; i += 1) fireEvent.click(screen.getByRole("button", { name: `One more ${name}` }));
    }
    const ready = await screen.findByRole("button", { name: "Recycle (10/10)" });
    fireEvent.click(ready);
    await screen.findByText(/^You received /);
    // The fusion plays over the screen; skipping it shows the card that was made.
    const dialog = await screen.findByRole("dialog", { name: "Recycling" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Skip" }));
    expect(within(dialog).getByText("New to your collection!")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    const save = useCampaignStore.getState().saves[0];
    expect(Object.values(save.inventory).reduce((a, b) => a + b, 0)).toBe(1);
    expect(save.counters.recycles).toBe(1);
  });
});
