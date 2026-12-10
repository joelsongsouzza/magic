import { create } from "zustand";

import { exportFileName, parseImport, serializeExport } from "../core/exchange";
import { createCampaignSave, normalizeCampaignName } from "../core/save";
import { CampaignImportError, type CampaignSave } from "../core/types";
import {
  deleteCampaignSave,
  listCampaignSaves,
  writeCampaignSave,
} from "../persistence/campaignDb";

/**
 * Bridge between the pure `core/` and the UI. This is the only place that
 * reads the clock, draws a seed or touches IndexedDB; `core/` stays pure.
 */

export interface CampaignStoreState {
  saves: CampaignSave[];
  status: "idle" | "loading" | "ready" | "error";
  hydrate: () => Promise<void>;
  /** Returns the created save, or `null` when the name is empty. */
  create: (rawName: string) => Promise<CampaignSave | null>;
  remove: (id: string) => Promise<void>;
  /** Imports a file's text; always stored under a new id so nothing is overwritten. */
  importText: (text: string) => Promise<CampaignSave>;
  /** File name and contents for downloading a save. */
  exportSave: (id: string) => { filename: string; contents: string } | null;
}

function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export const useCampaignStore = create<CampaignStoreState>((set, get) => ({
  saves: [],
  status: "idle",

  async hydrate() {
    set({ status: "loading" });
    try {
      set({ saves: await listCampaignSaves(), status: "ready" });
    } catch (cause) {
      console.error("[campaignStore] could not load campaigns:", cause);
      set({ status: "error" });
    }
  },

  async create(rawName) {
    const name = normalizeCampaignName(rawName);
    if (name === null) return null;
    const save = createCampaignSave({
      id: crypto.randomUUID(),
      name,
      now: new Date().toISOString(),
      seed: newSeed(),
    });
    await writeCampaignSave(save);
    set((s) => ({ saves: [save, ...s.saves] }));
    return save;
  },

  async remove(id) {
    await deleteCampaignSave(id);
    set((s) => ({ saves: s.saves.filter((save) => save.id !== id) }));
  },

  async importText(text) {
    const parsed = parseImport(text);
    const now = new Date().toISOString();
    const save: CampaignSave = { ...parsed, id: crypto.randomUUID(), updatedAt: now };
    await writeCampaignSave(save);
    set((s) => ({ saves: [save, ...s.saves] }));
    return save;
  },

  exportSave(id) {
    const save = get().saves.find((s) => s.id === id);
    if (!save) return null;
    return {
      filename: exportFileName(save),
      contents: serializeExport(save, new Date().toISOString()),
    };
  },
}));

export { CampaignImportError };
