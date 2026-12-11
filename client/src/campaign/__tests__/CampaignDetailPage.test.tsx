import "fake-indexeddb/auto";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CampaignDecksPage } from "../../pages/CampaignDecksPage";
import { CampaignDetailPage } from "../../pages/CampaignDetailPage";
import { listCampaignSaves, resetCampaignDbHandle } from "../persistence/campaignDb";
import { resetLimitedPoolsCache } from "../persistence/limitedPools";
import { useCampaignStore } from "../store/campaignStore";
import { testPool } from "./fixtures";

vi.mock("../../audio/useAudioContext", () => ({ useAudioContext: () => {} }));
vi.mock("../../components/chrome/ScreenChrome", () => ({ ScreenChrome: () => null }));
// The land and the tiles stand on card art; the palette alone is enough here.
vi.mock("../../components/campaign/home/useArt", () => ({ useArt: () => null }));
vi.mock("../../components/campaign/collection/useCardPicture", () => ({ useCardPicture: () => null }));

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
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/campaign/:id" element={<CampaignDetailPage />} />
        <Route path="/campaign/:id/decks" element={<CampaignDecksPage />} />
        <Route path="/campaign/:id/quick" element={<p>quick match page</p>} />
        <Route path="/campaign" element={<p>campaign list</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function createCampaign() {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ tst: testPool() }))));
  const created = (await useCampaignStore.getState().create("Minha", "TST"))!;
  // The campaigns are already loaded when the page opens, as after a visit to the list: no reload races the test's own writes.
  useCampaignStore.setState({ status: "ready" });
  return created;
}

describe("CampaignDetailPage (the Início)", () => {
  it("shows the campaign's name, its top bar and the highlights", async () => {
    const created = await createCampaign();
    renderAt(`/campaign/${created.id}`);

    expect(await screen.findByRole("heading", { name: "Minha" })).toBeInTheDocument();
    const bar = screen.getByTestId("campaign-top-bar");
    for (const name of ["Home", "Decks", "Shop", "Collection"]) expect(within(bar).getByRole("link", { name })).toBeInTheDocument();
    expect(within(bar).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(within(bar).getByRole("link", { name: "Decks" })).toHaveAttribute("href", `/campaign/${created.id}/decks`);
    expect(screen.getByTestId("slide-quick")).toBeInTheDocument();
    expect(screen.getByTestId("tile-weekly")).toBeInTheDocument();
    // 12 closed boosters come with a new campaign.
    expect(screen.getByTestId("tile-packs")).toHaveTextContent("12 boosters waiting");
  });

  it("walks the carousel with the arrows and the dots", async () => {
    const created = await createCampaign();
    renderAt(`/campaign/${created.id}`);
    await screen.findByTestId("slide-quick");

    fireEvent.click(screen.getByRole("button", { name: "Next highlight" }));
    expect(screen.getByTestId("slide-weekly")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous highlight" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous highlight" }));
    expect(screen.getByTestId("slide-collection")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go to highlight 3" }));
    expect(screen.getByTestId("slide-shop")).toBeInTheDocument();
  });

  it("opens the Jogar menu with the ways to play the campaign has", async () => {
    const created = await createCampaign();
    renderAt(`/campaign/${created.id}`);
    fireEvent.click(await screen.findByRole("button", { name: "Play" }));

    const menu = screen.getByRole("navigation", { name: "Ways to play" });
    expect(within(menu).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      `/campaign/${created.id}/quick`,
      `/campaign/${created.id}/tournament`,
      `/campaign/${created.id}/training`,
    ]);
    fireEvent.click(within(menu).getByRole("link", { name: /Quick match/ }));
    await screen.findByText("quick match page");
  });

  it("shows the sealed shelf and opens a booster, listing its cards", async () => {
    const created = await createCampaign();
    renderAt(`/campaign/${created.id}?packs=1`);

    await screen.findByText("Test Set (TST) ×12");
    fireEvent.click(screen.getByRole("button", { name: "Open 1" }));
    await screen.findByText("Booster 1");
    await screen.findByText("8 cards in your collection");
    expect(screen.getAllByText("New!").length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByTestId("tile-packs")).toHaveTextContent("11 boosters waiting"));
  });

  it("opens the shelf from the top bar's booster icon", async () => {
    const created = await createCampaign();
    renderAt(`/campaign/${created.id}`);
    const bar = await screen.findByTestId("campaign-top-bar");
    fireEvent.click(within(bar).getByRole("link", { name: "12 sealed boosters" }));
    await screen.findByRole("dialog", { name: "Sealed boosters" });
  });

  it("collects a finished mission from its medallion", async () => {
    const created = await createCampaign();
    // Finish the first daily mission and the day's board is in place.
    await useCampaignStore.getState().refreshMissions(created.id);
    const board = useCampaignStore.getState().saves[0].missions;
    const first = board.daily[0];
    const { MISSIONS } = await import("../config/campaignConfig");
    useCampaignStore.setState((state) => ({
      saves: state.saves.map((save) => ({ ...save, missions: { ...save.missions, daily: save.missions.daily.map((entry, i) => (i === 0 ? { ...entry, progress: MISSIONS[first.id].target } : entry)) } })),
    }));
    renderAt(`/campaign/${created.id}`);

    const strip = await screen.findByTestId("mission-strip");
    const ready = within(strip).getAllByRole("button").find((button) => button.getAttribute("aria-label")?.endsWith("Ready to collect"));
    expect(ready).toBeDefined();
    fireEvent.click(ready!);
    await screen.findByTestId("missions-notice");
    await waitFor(() => expect(useCampaignStore.getState().saves[0].missions.daily[0].claimed).toBe(true));
  });

  it("shows not-found for an unknown campaign", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({}))));
    renderAt("/campaign/nope");
    await screen.findByText("Campaign not found.");
  });
});

describe("CampaignDecksPage", () => {
  it("creates a deck in the chosen format", async () => {
    const created = await createCampaign();
    renderAt(`/campaign/${created.id}/decks`);
    const name = await screen.findByLabelText("New deck name");
    fireEvent.change(name, { target: { value: "Grande" } });
    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "expanded" } });
    expect(screen.getByRole("option", { name: "Expanded Limited (60 cards)" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create deck" }));
    await waitFor(() => expect(useCampaignStore.getState().saves[0].decks[0]).toMatchObject({ name: "Grande", format: "expanded" }));
  });
});
