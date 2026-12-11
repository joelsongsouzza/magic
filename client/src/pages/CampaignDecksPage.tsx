import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";

import { useAudioContext } from "../audio/useAudioContext";
import { ScreenChrome } from "../components/chrome/ScreenChrome";
import { menuButtonClass } from "../components/menu/buttonStyles";
import { MenuPanel, MenuShell } from "../components/menu/MenuShell";
import { CampaignStatusBar } from "../campaign/CampaignStatusBar";
import { DECK_FORMAT_RULES, DEFAULT_DECK_FORMAT } from "../campaign/config/campaignConfig";
import type { DeckFormat } from "../campaign/core/deck";
import { useCampaignStore } from "../campaign/store/campaignStore";

/** The decks of one campaign: the list, and the form for a new one. (Provisional layout until the Decks screen is redone.) */
export function CampaignDecksPage() {
  const { t } = useTranslation("campaign");
  const { id = "" } = useParams();
  const navigate = useNavigate();
  useAudioContext("menu");

  const status = useCampaignStore((s) => s.status);
  const save = useCampaignStore((s) => s.saves.find((x) => x.id === id));
  const [deckName, setDeckName] = useState("");
  const [deckFormat, setDeckFormat] = useState<DeckFormat>(DEFAULT_DECK_FORMAT);
  const [deckError, setDeckError] = useState(false);

  useEffect(() => {
    if (useCampaignStore.getState().status === "idle") void useCampaignStore.getState().hydrate();
  }, []);

  async function createDeck() {
    setDeckError(false);
    const deck = await useCampaignStore.getState().createDeck(id, deckName, deckFormat);
    if (!deck) {
      setDeckError(true);
      return;
    }
    setDeckName("");
    navigate(`/campaign/${id}/decks/${deck.id}`);
  }

  const missing = status === "ready" && !save;

  return (
    <div className="menu-scene relative flex min-h-screen flex-col overflow-hidden">
      <ScreenChrome onBack={() => navigate(`/campaign/${id}`)} />
      <div className="menu-scene__vignette" />
      <div className="relative z-10 flex flex-1 flex-col pt-16 sm:pt-20">
        <MenuShell eyebrow={save?.name ?? t("title")} title={t("deck.heading")} layout="stacked" contentWidthClass="max-w-[760px]">
          {missing ? (
            <MenuPanel>
              <p className="text-sm text-white/70">{t("detail.notFound")}</p>
              <button type="button" onClick={() => navigate("/campaign")} className={menuButtonClass({ tone: "slate", size: "sm", className: "mt-3" })}>
                {t("detail.backToList")}
              </button>
            </MenuPanel>
          ) : (
            <div className="flex flex-col gap-5">
              {save && (
                <MenuPanel>
                  <CampaignStatusBar save={save} />
                </MenuPanel>
              )}
              <MenuPanel>
                {save && save.decks.length === 0 && <p className="mb-3 text-sm text-white/55">{t("deck.none")}</p>}
                <ul className="mb-3 flex flex-col divide-y divide-white/6">
                  {save?.decks.map((deck) => (
                    <li key={deck.id} className="flex items-center gap-2 py-2 text-sm">
                      <span className="min-w-0 flex-1 truncate text-white">
                        {deck.name} <span className="text-xs text-white/55">({t(`deck.formats.${deck.format}`)})</span>
                      </span>
                      <button type="button" onClick={() => navigate(`/campaign/${id}/decks/${deck.id}`)} className={menuButtonClass({ tone: "emerald", size: "xs" })}>
                        {t("actions.open")}
                      </button>
                      <button type="button" onClick={() => void useCampaignStore.getState().removeDeck(id, deck.id)} className={menuButtonClass({ tone: "red", size: "xs" })}>
                        {t("actions.delete")}
                      </button>
                    </li>
                  ))}
                </ul>
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void createDeck();
                  }}
                >
                  <input
                    value={deckName}
                    onChange={(e) => setDeckName(e.target.value)}
                    maxLength={40}
                    aria-label={t("deck.newName")}
                    placeholder={t("deck.newName")}
                    className="min-h-11 min-w-48 flex-1 rounded-[9px] border border-white/12 bg-slate-950/80 px-3 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                  />
                  <select
                    value={deckFormat}
                    onChange={(e) => setDeckFormat(e.target.value as DeckFormat)}
                    aria-label={t("deck.format")}
                    className="min-h-11 rounded-[9px] border border-white/12 bg-slate-950/80 px-3 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                  >
                    {(Object.keys(DECK_FORMAT_RULES) as DeckFormat[]).map((format) => (
                      <option key={format} value={format}>
                        {t(`deck.formats.${format}`)} ({t("deck.cardsCount", { count: DECK_FORMAT_RULES[format].deckSize })})
                      </option>
                    ))}
                  </select>
                  <button type="submit" className={menuButtonClass({ tone: "emerald", size: "sm" })}>
                    {t("deck.create")}
                  </button>
                </form>
                {deckError && <p role="alert" className="mt-2 text-sm text-red-200">{t("deck.createError")}</p>}
              </MenuPanel>
            </div>
          )}
        </MenuShell>
      </div>
    </div>
  );
}
