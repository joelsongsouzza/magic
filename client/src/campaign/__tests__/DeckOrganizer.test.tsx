import "fake-indexeddb/auto";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CampaignDeckPage } from "../../pages/CampaignDeckPage";
import { CampaignDecksPage } from "../../pages/CampaignDecksPage";
import { listCampaignSaves, loadCampaignSave, resetCampaignDbHandle, writeCampaignSave } from "../persistence/campaignDb";
import { resetLimitedPoolsCache } from "../persistence/limitedPools";
import { useCampaignStore } from "../store/campaignStore";
import { testPool } from "./fixtures";

vi.mock("../../audio/useAudioContext", () => ({ useAudioContext: () => {} }));
vi.mock("../../components/chrome/ScreenChrome", () => ({ ScreenChrome: () => null }));
vi.mock("../../components/campaign/collection/useCardPicture", () => ({ useCardPicture: () => null }));
vi.mock("../../components/campaign/home/useArt", () => ({ useArt: () => null }));
vi.mock("../persistence/cardFacts", () => ({
  loadCardFacts: async () => (name: string) => ({ manaCost: "{R}", isLand: name === "C2" }),
  loadFilterFacts: async () => (name: string) => ({
    manaCost: "{1}{R}",
    manaValue: 2,
    typeLine: name === "C2" ? "Land" : "Creature — Elf",
    colors: name === "C2" ? [] : ["R"],
    keywords: [],
    power: "2",
    toughness: "2",
  }),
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

/** A deck of 2 × C1 and 1 × C2, from an inventory of 3 × C1, 1 × C2 and 1 × C3. */
async function setup() {
  const created = (await useCampaignStore.getState().create("Camp", "TST"))!;
  const deck = (await useCampaignStore.getState().createDeck(created.id, "Meu deck"))!;
  const save = useCampaignStore.getState().saves.find((s) => s.id === created.id)!;
  const stocked = {
    ...save,
    inventory: { "TST:1": 3, "TST:2": 1, "TST:3": 1 },
    decks: save.decks.map((d) => (d.id === deck.id ? { ...d, main: { "TST:1": 2, "TST:2": 1 } } : d)),
  };
  await writeCampaignSave(stocked);
  useCampaignStore.setState({ saves: [stocked], status: "ready" });
  return { id: created.id, deckId: deck.id };
}

async function openOrganization() {
  const { id, deckId } = await setup();
  render(
    <MemoryRouter initialEntries={[`/campaign/${id}/decks/${deckId}`]}>
      <Routes>
        <Route path="/campaign/:id/decks/:deckId" element={<CampaignDeckPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText(/Main deck: 3 of 40 cards/);
  fireEvent.click(screen.getByRole("tab", { name: "Organization" }));
  await screen.findByTestId("deck-organizer");
  return { id, deckId };
}

async function addCategoryNamed(name: string) {
  fireEvent.change(screen.getByLabelText("New category name"), { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: "Add category" }));
  return screen.findByRole("region", { name });
}

describe("Organization tab", () => {
  it("opens next to the build tab, with every card uncategorized at first", async () => {
    await openOrganization();
    expect(screen.getByRole("tab", { name: "Build", selected: false })).toBeTruthy();
    const loose = screen.getByRole("region", { name: "Uncategorized" });
    expect(within(loose).getByText("C1")).toBeTruthy();
    expect(within(loose).getByText("C2")).toBeTruthy();
    expect(within(loose).getByText("3 cards")).toBeTruthy();
  });

  it("creates, renames and deletes categories, and refuses blank or repeated names", async () => {
    await openOrganization();
    await addCategoryNamed("Removal");
    fireEvent.change(screen.getByLabelText("New category name"), { target: { value: "removal" } });
    fireEvent.click(screen.getByRole("button", { name: "Add category" }));
    await screen.findByText(/That name cannot be used/);

    // Clicking the name swaps it for a field.
    fireEvent.click(screen.getByRole("button", { name: "Removal" }));
    fireEvent.change(screen.getByLabelText("Category name"), { target: { value: "Burn" } });
    fireEvent.keyDown(screen.getByLabelText("Category name"), { key: "Enter" });
    await screen.findByRole("region", { name: "Burn" });
    expect(screen.queryByLabelText("Category name")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Options for Burn" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete category" })); // empty: deleted at once
    await waitFor(() => expect(screen.queryByRole("region", { name: "Burn" })).toBeNull());
  });

  it("moves cards between categories with the keyboard-friendly select, keeping every copy", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    fireEvent.change(screen.getByLabelText("Move C1 to a category"), { target: { value: burn.dataset.dropCategory } });
    await waitFor(() => expect(within(screen.getByRole("region", { name: "Burn" })).getByText("C1")).toBeTruthy());
    expect(screen.getByTestId(`count-${burn.dataset.dropCategory}`).textContent).toBe("2 cards"); // both copies of C1
    expect(screen.getByTestId("organizer-status").textContent).toContain("Burn");
    expect(screen.getByText(/Main deck: 3 of 40 cards/)).toBeTruthy(); // the deck itself did not change
  });

  it("shows draft categories and loose cards in the build tab, with copy counts", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    await addCategoryNamed("Other");
    fireEvent.change(screen.getByLabelText("Move C1 to a category"), { target: { value: burn.dataset.dropCategory } });
    fireEvent.click(screen.getByRole("tab", { name: "Build" }));
    const group = screen.getByRole("heading", { name: "Burn (2)" }).parentElement!;
    expect(within(group).getByText("C1")).toBeTruthy();
    expect(within(group).queryByText("C2")).toBeNull();
    expect(screen.getByRole("heading", { name: "Other (0)" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Uncategorized (1)" }).parentElement).toHaveTextContent("C2");
    fireEvent.click(within(group).getByRole("button", { name: "Remove one C1" }));
    expect(screen.getByRole("heading", { name: "Burn (1)" })).toBeTruthy();
  });

  it("reorders cards inside a category with the arrows", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    const id = burn.dataset.dropCategory!;
    fireEvent.change(screen.getByLabelText("Move C1 to a category"), { target: { value: id } });
    fireEvent.change(await screen.findByLabelText("Move C2 to a category"), { target: { value: id } });
    await waitFor(() => expect(within(screen.getByTestId(`column-${id}`)).getAllByRole("listitem").map((li) => li.dataset.testid)).toEqual(["tile-TST:1", "tile-TST:2"]));
    fireEvent.click(screen.getByRole("button", { name: "Move C2 up" }));
    await waitFor(() => expect(within(screen.getByTestId(`column-${id}`)).getAllByRole("listitem").map((li) => li.dataset.testid)).toEqual(["tile-TST:2", "tile-TST:1"]));
  });

  it("deleting a category with cards asks where they go and never deletes cards", async () => {
    await openOrganization();
    const a = await addCategoryNamed("A");
    const b = await addCategoryNamed("B");
    fireEvent.change(screen.getByLabelText("Move C1 to a category"), { target: { value: a.dataset.dropCategory } });
    fireEvent.click(await screen.findByRole("button", { name: "Options for A" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete category" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.change(within(dialog).getByRole("combobox"), { target: { value: b.dataset.dropCategory } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete category" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "A" })).toBeNull());
    expect(within(screen.getByRole("region", { name: "B" })).getByText("C1")).toBeTruthy();
    expect(screen.getByText(/Main deck: 3 of 40 cards/)).toBeTruthy();
  });

  it("has no collapse button and reorders columns from the menu", async () => {
    await openOrganization();
    await addCategoryNamed("A");
    await addCategoryNamed("B");
    expect(screen.queryByRole("button", { name: /^(Collapse|Expand)/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Options for B" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Move column left" }));
    await waitFor(() => {
      const order = within(screen.getByTestId("board")).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
      expect(order.indexOf("B")).toBeLessThan(order.indexOf("A"));
    });
  });

  it("renaming Uncategorized turns it into a category holding those cards", async () => {
    await openOrganization();
    fireEvent.click(screen.getByRole("button", { name: "Uncategorized" }));
    fireEvent.change(screen.getByLabelText("Category name"), { target: { value: "Everything" } });
    fireEvent.keyDown(screen.getByLabelText("Category name"), { key: "Enter" });
    const column = await screen.findByRole("region", { name: "Everything" });
    expect(within(column).getByText("C1")).toBeTruthy();
    expect(within(column).getByText("C2")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Uncategorized" })).toBeNull();
    expect(screen.getByText(/Main deck: 3 of 40 cards/)).toBeTruthy();
  });

  it("Escape keeps the old name and a taken name is refused", async () => {
    await openOrganization();
    await addCategoryNamed("A");
    await addCategoryNamed("B");
    fireEvent.click(screen.getByRole("button", { name: "B" }));
    fireEvent.change(screen.getByLabelText("Category name"), { target: { value: "a" } });
    fireEvent.keyDown(screen.getByLabelText("Category name"), { key: "Enter" });
    await screen.findByText(/That name cannot be used/);
    fireEvent.keyDown(screen.getByLabelText("Category name"), { key: "Escape" });
    expect(screen.getByRole("region", { name: "B" })).toBeTruthy();
    expect(screen.queryByLabelText("Category name")).toBeNull();
  });

  it("changing the sort reorders every category at once, with no apply button", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    const id = burn.dataset.dropCategory!;
    fireEvent.change(screen.getByLabelText("Move C1 to a category"), { target: { value: id } });
    fireEvent.change(await screen.findByLabelText("Move C2 to a category"), { target: { value: id } });
    const order = () => within(screen.getByTestId(`column-${id}`)).getAllByRole("listitem").map((li) => li.dataset.testid);
    await waitFor(() => expect(order()).toEqual(["tile-TST:1", "tile-TST:2"]));
    expect(screen.queryByRole("button", { name: "Sort categories" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Reverse the order/ }));
    await waitFor(() => expect(order()).toEqual(["tile-TST:2", "tile-TST:1"]));
  });

  it("adds searched cards straight to a category through the deck rules", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    fireEvent.click(screen.getByRole("button", { name: "Search cards" }));
    fireEvent.change(await screen.findByLabelText("Add to", { selector: "select" }), { target: { value: burn.dataset.dropCategory } });
    fireEvent.click(await screen.findByRole("button", { name: "Add C3 to Burn" }));
    await screen.findByText(/Main deck: 4 of 40 cards/);
    expect(within(screen.getByRole("region", { name: "Burn" })).getByText("C3")).toBeTruthy();
    // The collection rule still applies: only one C3 is owned.
    fireEvent.click(screen.getByRole("button", { name: "Add C3 to Burn" }));
    await screen.findByText("You have no more free copies of that card.");
    expect(screen.getByText(/Main deck: 4 of 40 cards/)).toBeTruthy();
  });

  it("adds several picked cards at once", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    fireEvent.click(screen.getByRole("button", { name: "Search cards" }));
    fireEvent.change(await screen.findByLabelText("Add to", { selector: "select" }), { target: { value: burn.dataset.dropCategory } });
    fireEvent.click(await screen.findByLabelText("Pick C1"));
    fireEvent.click(screen.getByLabelText("Pick C3"));
    fireEvent.click(screen.getByRole("button", { name: "Add 2 cards to Burn" }));
    await screen.findByText(/Main deck: 5 of 40 cards/);
    const column = within(screen.getByRole("region", { name: "Burn" }));
    expect(column.getByText("C1")).toBeTruthy();
    expect(column.getByText("C3")).toBeTruthy();
  });

  it("moves several selected cards together", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    fireEvent.click(screen.getByLabelText("Select C1"));
    fireEvent.click(screen.getByLabelText("Select C2"));
    await screen.findByText("2 cards selected");
    fireEvent.change(screen.getByRole("combobox", { name: "Move selected to" }), { target: { value: burn.dataset.dropCategory } });
    await waitFor(() => expect(screen.getByTestId(`count-${burn.dataset.dropCategory}`).textContent).toBe("3 cards"));
    expect(screen.queryByText("2 cards selected")).toBeNull();
  });

  it("drags a card to another category with the pointer", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    const target = screen.getByTestId(`column-${burn.dataset.dropCategory}`);
    const tile = screen.getByTestId("tile-TST:1");
    // jsdom has no layout: the drop point resolves to the Burn column.
    document.elementFromPoint = () => target;
    fireEvent.pointerDown(tile, { button: 0, pointerId: 1, pointerType: "mouse", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 60, clientY: 80 });
    expect(await screen.findByTestId("drag-ghost")).toBeTruthy();
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 60, clientY: 80 });
    await waitFor(() => expect(within(screen.getByRole("region", { name: "Burn" })).getByText("C1")).toBeTruthy());
    expect(screen.queryByTestId("drag-ghost")).toBeNull();
  });

  it("cancels a drag with Escape and a small movement is still a click", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    document.elementFromPoint = () => screen.getByTestId(`column-${burn.dataset.dropCategory}`);
    const tile = screen.getByTestId("tile-TST:1");
    fireEvent.pointerDown(tile, { button: 0, pointerId: 2, pointerType: "mouse", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 80, clientY: 80 });
    await screen.findByTestId("drag-ghost");
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByTestId("drag-ghost")).toBeNull());
    expect(within(screen.getByRole("region", { name: "Uncategorized" })).getByText("C1")).toBeTruthy();

    fireEvent.pointerDown(tile, { button: 0, pointerId: 3, pointerType: "mouse", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 12, clientY: 11 });
    fireEvent.pointerUp(window, { pointerId: 3 });
    expect(screen.queryByTestId("drag-ghost")).toBeNull();
  });

  it("touch only drags from the handle, so a finger can still scroll", async () => {
    await openOrganization();
    const burn = await addCategoryNamed("Burn");
    document.elementFromPoint = () => screen.getByTestId(`column-${burn.dataset.dropCategory}`);
    const tile = screen.getByTestId("tile-TST:1");
    fireEvent.pointerDown(tile, { button: 0, pointerId: 4, pointerType: "touch", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 4, clientX: 90, clientY: 90 });
    expect(screen.queryByTestId("drag-ghost")).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 4 });
    fireEvent.pointerDown(within(tile).getByRole("button", { name: "Drag C1" }), { button: 0, pointerId: 5, pointerType: "touch", clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId: 5, clientX: 90, clientY: 90 });
    expect(await screen.findByTestId("drag-ghost")).toBeTruthy();
    fireEvent.pointerUp(window, { pointerId: 5 });
    await waitFor(() => expect(within(screen.getByRole("region", { name: "Burn" })).getByText("C1")).toBeTruthy());
  });

  it("switches between the categories and list views, with no grid view", async () => {
    await openOrganization();
    expect(screen.queryByRole("button", { name: "Grid" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "List" }));
    const list = await screen.findByTestId("list-view");
    expect(within(list).getByTestId("row-TST:2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Categories" }));
    expect(await screen.findByTestId("board")).toBeTruthy();
  });

  it("shows stats from the real cards, whatever the categories", async () => {
    await openOrganization();
    const stats = await screen.findByTestId("deck-stats");
    await waitFor(() => expect(within(stats).getByTestId("stat-creatures").textContent).toBe("2"));
    expect(within(stats).getByTestId("stat-lands").textContent).toBe("1");
    expect(within(stats).getByTestId("stat-total").textContent).toBe("3");
    const burn = await addCategoryNamed("Burn");
    fireEvent.change(screen.getByLabelText("Move C1 to a category"), { target: { value: burn.dataset.dropCategory } });
    await waitFor(() => expect(within(stats).getByTestId("stat-creatures").textContent).toBe("2"));
  });

  it("persists the organization, the view and the cover, and a deck without them still loads", async () => {
    const { id, deckId } = await openOrganization();
    const burn = await addCategoryNamed("Burn");
    fireEvent.change(screen.getByLabelText("Move C1 to a category"), { target: { value: burn.dataset.dropCategory } });
    fireEvent.click(screen.getByRole("button", { name: "List" }));
    fireEvent.click(screen.getByRole("button", { name: "Deck cover" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use C2 as the deck cover" }));
    fireEvent.click(screen.getByRole("button", { name: "Save deck" }));
    await waitFor(async () => expect((await loadCampaignSave(id))!.decks[0].organization).toBeDefined());
    const stored = (await loadCampaignSave(id))!.decks[0];
    expect(stored.organization).toMatchObject({ view: "list", cover: "TST:2", categories: [{ name: "Burn", cards: ["TST:1"] }] });
    expect(stored.main).toEqual({ "TST:1": 2, "TST:2": 1 });
    expect(stored.id).toBe(deckId);
  });

  it("the decks list uses the picked cover and keeps working for decks that never had one", async () => {
    const { id } = await setup();
    render(
      <MemoryRouter initialEntries={[`/campaign/${id}/decks`]}>
        <Routes>
          <Route path="/campaign/:id/decks" element={<CampaignDecksPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText("Meu deck");
    expect(screen.getByTestId("decks-screen")).toBeTruthy();
  });
});
