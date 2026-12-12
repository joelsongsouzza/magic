import "fake-indexeddb/auto";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CampaignCollectionPage } from "../../pages/CampaignCollectionPage";
import { CampaignDeckPage } from "../../pages/CampaignDeckPage";
import { listCampaignSaves, loadCampaignSave, resetCampaignDbHandle, writeCampaignSave } from "../persistence/campaignDb";
import { resetLimitedPoolsCache } from "../persistence/limitedPools";
import { useCampaignStore } from "../store/campaignStore";
import { testPool } from "./fixtures";

vi.mock("../../audio/useAudioContext", () => ({ useAudioContext: () => {} }));
vi.mock("../../components/chrome/ScreenChrome", () => ({ ScreenChrome: () => null }));
// The pictures come from Scryfall; the text frame alone is enough here.
vi.mock("../../components/campaign/collection/useCardPicture", () => ({ useCardPicture: () => null }));
vi.mock("../../components/campaign/home/useArt", () => ({ useArt: () => null }));
vi.mock("../persistence/cardFacts", () => ({
  loadCardFacts: async () => (name: string) => ({ manaCost: name === "C1" ? "{R}" : "{G}", isLand: false }),
  loadFilterFacts: async () => null,
}));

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
  const pool = testPool();
  pool.prints = pool.sheets.common.cards.map((c) => ({
    name: c.name, set_code: c.set_code, collector_number: c.collector_number, rarity: c.rarity, booster_eligible: true,
  }));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ tst: pool }))));
});

async function setup() {
  const created = (await useCampaignStore.getState().create("Camp", "TST"))!;
  const deck = (await useCampaignStore.getState().createDeck(created.id, "Meu deck"))!;
  const save = useCampaignStore.getState().saves.find((s) => s.id === created.id)!;
  // Give the player 2 × C1 and 1 × C2 without going through boosters.
  const stocked = { ...save, inventory: { "TST:1": 2, "TST:2": 1 } };
  await writeCampaignSave(stocked);
  useCampaignStore.setState({ saves: [stocked], status: "ready" });
  return { id: created.id, deckId: deck.id };
}

describe("CampaignDeckPage", () => {
  it("adds owned cards, refuses extras, and suggests lands from mana symbols", async () => {
    const { id, deckId } = await setup();
    render(
      <MemoryRouter initialEntries={[`/campaign/${id}/decks/${deckId}`]}>
        <Routes>
          <Route path="/campaign/:id/decks/:deckId" element={<CampaignDeckPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText(/Main deck: 0 of 40 cards/);
    const row = (await screen.findByRole("button", { name: "View C1 larger" })).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: "Add one C1" }));
    fireEvent.click(within(row).getByRole("button", { name: "Add one C1" }));
    await screen.findByText(/Main deck: 2 of 40 cards/);
    fireEvent.click(within(row).getByRole("button", { name: "Add one C1" }));
    await screen.findByText("You have no more free copies of that card.");

    await waitFor(() => expect(screen.getByRole("button", { name: "Suggest lands" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Suggest lands" }));
    await screen.findByText("Mountain: 0 → 17"); // summary first; nothing applied yet
    expect(screen.getByText("Basic lands (0)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await screen.findByText("Basic lands (17)");
    expect(screen.getByText(/Main deck: 19 of 40 cards/)).toBeTruthy();

    // Still a draft: nothing is stored until the player saves.
    expect((await loadCampaignSave(id))!.decks[0].main).toEqual({});
    fireEvent.click(screen.getByRole("button", { name: "Save deck" }));
    await waitFor(async () => expect((await loadCampaignSave(id))!.decks[0].main).toEqual({ "TST:1": 2 }));
    const stored = (await loadCampaignSave(id))!;
    expect(stored.decks[0].main).toEqual({ "TST:1": 2 });
    expect(stored.decks[0].basics.Mountain).toBe(17);
  });

  it("switches the arrows between main deck and sideboard, and zooms a card", async () => {
    const { id, deckId } = await setup();
    render(
      <MemoryRouter initialEntries={[`/campaign/${id}/decks/${deckId}`]}>
        <Routes>
          <Route path="/campaign/:id/decks/:deckId" element={<CampaignDeckPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText(/Main deck: 0 of 40 cards/);
    const row = (await screen.findByRole("button", { name: "View C1 larger" })).closest("li")!;
    const toggle = screen.getByTestId("deck-target-toggle");
    expect(toggle.textContent).toBe("Main");
    fireEvent.click(within(row).getByRole("button", { name: "Add one C1" }));
    await within(row).findByText("In main: 1");

    fireEvent.click(toggle);
    expect(toggle.textContent).toBe("Side");
    expect(within(row).getByText("In side: 0")).toBeTruthy();
    fireEvent.click(within(row).getByRole("button", { name: "Add one C1" }));
    await within(row).findByText("In side: 1");
    await screen.findByText(/Sideboard: 1\/15/);
    expect(screen.getByText(/Main deck: 1 of 40 cards/)).toBeTruthy();
    fireEvent.click(within(row).getByRole("button", { name: "Remove one C1" }));
    await within(row).findByText("In side: 0");

    fireEvent.click(within(row).getByRole("button", { name: "View C1 larger" }));
    const dialog = screen.getByRole("dialog", { name: "C1" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows a not-found message for an unknown deck", async () => {
    const { id } = await setup();
    render(
      <MemoryRouter initialEntries={[`/campaign/${id}/decks/nope`]}>
        <Routes>
          <Route path="/campaign/:id/decks/:deckId" element={<CampaignDeckPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText("Deck not found.");
  });
});

describe("CampaignCollectionPage", () => {
  function renderCollection(id: string) {
    return render(
      <MemoryRouter initialEntries={[`/campaign/${id}/collection`]}>
        <Routes>
          <Route path="/campaign/:id/collection" element={<CampaignCollectionPage />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("shows the top bar, the editions and the cards, and filters to missing cards", async () => {
    const { id } = await setup();
    useCampaignStore.setState({ status: "ready" });
    renderCollection(id);
    await screen.findByText("C1", { selector: "div" });
    expect(screen.getByTestId("campaign-top-bar")).toBeTruthy();
    expect(screen.getByTestId("wildcard-wallet")).toBeTruthy();
    expect(screen.getByText("C6", { selector: "div" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "missing" } });
    await waitFor(() => expect(screen.queryByText("C1", { selector: "div" })).toBeNull());
    expect(screen.getByText("C3", { selector: "div" })).toBeTruthy();
  });

  it("opens a card large and buys it with a Wildcard", async () => {
    const { id } = await setup();
    useCampaignStore.setState({ status: "ready" });
    const held = useCampaignStore.getState().saves.find((x) => x.id === id)!;
    useCampaignStore.setState({ saves: [{ ...held, wildcards: { ...held.wildcards, common: 2 } }], status: "ready" });
    renderCollection(id);
    await screen.findByText("C1", { selector: "div" });
    fireEvent.click(screen.getByRole("button", { name: "Open C1" }));
    const dialog = screen.getByRole("dialog", { name: "C1" });
    expect(within(dialog).getByText(/Costs one Common Wildcard/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: /Wildcard/ }));
    await screen.findByText("You bought C1.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the not-found message for an unknown campaign", async () => {
    await setup();
    useCampaignStore.setState({ status: "ready" });
    renderCollection("nope");
    await screen.findByText("Campaign not found.");
  });
});
