import "fake-indexeddb/auto";

import { beforeEach, describe, expect, it } from "vitest";

import { CampaignImportError } from "../core/types";
import { resetCampaignDbHandle, listCampaignSaves } from "../persistence/campaignDb";
import { useCampaignStore } from "../store/campaignStore";

beforeEach(async () => {
  for (const s of await listCampaignSaves()) await useCampaignStore.getState().remove(s.id);
  resetCampaignDbHandle();
  useCampaignStore.setState({ saves: [], status: "idle" });
});

describe("campaign store", () => {
  it("creates, persists and rehydrates a campaign", async () => {
    const created = await useCampaignStore.getState().create("  Primeira  ");
    expect(created?.name).toBe("Primeira");

    useCampaignStore.setState({ saves: [], status: "idle" });
    await useCampaignStore.getState().hydrate();
    const { saves, status } = useCampaignStore.getState();
    expect(status).toBe("ready");
    expect(saves.map((s) => s.id)).toEqual([created?.id]);
  });

  it("refuses an empty name without writing anything", async () => {
    expect(await useCampaignStore.getState().create("   ")).toBeNull();
    expect(await listCampaignSaves()).toHaveLength(0);
  });

  it("removes a campaign from memory and storage", async () => {
    const created = await useCampaignStore.getState().create("A");
    await useCampaignStore.getState().remove(created!.id);
    expect(useCampaignStore.getState().saves).toHaveLength(0);
    expect(await listCampaignSaves()).toHaveLength(0);
  });

  it("imports an exported campaign under a new id, never overwriting", async () => {
    const created = await useCampaignStore.getState().create("Original");
    const file = useCampaignStore.getState().exportSave(created!.id)!;
    expect(file.filename).toBe("phase-campaign-original.json");

    const imported = await useCampaignStore.getState().importText(file.contents);
    expect(imported.id).not.toBe(created!.id);
    expect(imported.name).toBe("Original");
    expect(imported.seed).toBe(created!.seed);
    expect(useCampaignStore.getState().saves).toHaveLength(2);
  });

  it("rejects a bad import and leaves the list unchanged", async () => {
    await expect(useCampaignStore.getState().importText("nope")).rejects.toBeInstanceOf(
      CampaignImportError,
    );
    expect(useCampaignStore.getState().saves).toHaveLength(0);
  });

  it("returns null when exporting an unknown id", () => {
    expect(useCampaignStore.getState().exportSave("missing")).toBeNull();
  });
});
