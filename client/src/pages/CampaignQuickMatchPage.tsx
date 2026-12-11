import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { CampaignPageFrame } from "../components/campaign/play/CampaignPageFrame";
import { DeckHand } from "../components/campaign/play/DeckHand";
import { EnemyPanel } from "../components/campaign/play/EnemyPanel";
import playStyles from "../components/campaign/play/Play.module.css";
import { AI_DIFFICULTIES, type SelectableAiDifficulty } from "../constants/ai";
import { saveActiveGame, useGameStore } from "../stores/gameStore";
import { FORMAT_DEFAULTS } from "../stores/multiplayerStore";
import { CampaignObjectivesResult } from "../campaign/CampaignObjectivesList";
import { CampaignSpoilsPanel } from "../campaign/CampaignSpoilsPanel";
import { DEFAULT_DECK_FORMAT } from "../campaign/config/campaignConfig";
import { buildCatalog } from "../campaign/core/collection";
import { deckIssues, type DeckFormat } from "../campaign/core/deck";
import type { EnemyDeck } from "../campaign/core/enemyDeck";
import { difficultyMultiplier } from "../campaign/core/quickMatch";
import { useCampaignStore } from "../campaign/store/campaignStore";
import { useLimitedPools } from "../campaign/useLimitedPools";

const formatConfig = FORMAT_DEFAULTS.Limited;

/** Quick match: deck → difficulty → enemy → play; also the result screen and the match-in-progress notice. */
export function CampaignQuickMatchPage() {
  const { t } = useTranslation("campaign");
  const { t: tMenu } = useTranslation("menu");
  const { id = "" } = useParams();
  const [searchParams] = useSearchParams();
  const resultId = searchParams.get("result");
  const navigate = useNavigate();

  const save = useCampaignStore((s) => s.saves.find((x) => x.id === id));
  const { pools } = useLimitedPools();
  const [deckId, setDeckId] = useState("");
  const [difficulty, setDifficulty] = useState<SelectableAiDifficulty | null>(null);
  const [enemy, setEnemy] = useState<EnemyDeck | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [enemyFailed, setEnemyFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);
  const [spoilNotice, setSpoilNotice] = useState<{ name: string; completed: readonly string[] } | null>(null);

  useEffect(() => {
    void (async () => {
      const store = useCampaignStore.getState();
      if (store.status === "idle") await store.hydrate();
      await useCampaignStore.getState().expireStaleMatch(id);
    })();
  }, [id]);

  const catalog = useMemo(() => (pools ? buildCatalog(pools) : null), [pools]);
  const playable = useMemo(
    () => (save && catalog ? save.decks.filter((deck) => deckIssues(deck, save.inventory, catalog).length === 0) : []),
    [save, catalog],
  );
  const chosenDeckId = playable.some((d) => d.id === deckId) ? deckId : (playable[0]?.id ?? "");
  // The enemy is built for the format of the chosen deck.
  const chosenFormat = playable.find((d) => d.id === chosenDeckId)?.format ?? DEFAULT_DECK_FORMAT;
  const chosenDifficulty = difficulty ?? save?.quick.lastDifficulty ?? "Medium";
  const inProgress = save?.activeMatch ?? null;
  const canSetUp = !!save && !!pools && !inProgress && !resultId;

  async function drawEnemy() {
    setDrawing(true);
    setEnemyFailed(false);
    try {
      const drawn = await useCampaignStore.getState().drawEnemy(id, chosenFormat);
      setEnemy(drawn);
      setEnemyFailed(drawn === null);
    } catch (cause) {
      console.error("[campaign] could not draw an enemy:", cause);
      setEnemyFailed(true);
    } finally {
      setDrawing(false);
    }
  }

  // An enemy is drawn as soon as the screen can show one, and again when the deck's format changes.
  const [drawnFormat, setDrawnFormat] = useState<DeckFormat | null>(null);
  useEffect(() => {
    if (!canSetUp || playable.length === 0 || drawnFormat === chosenFormat) return;
    setDrawnFormat(chosenFormat);
    void drawEnemy();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per format
  }, [canSetUp, drawnFormat, chosenFormat, playable.length]);

  async function play() {
    if (!enemy || !chosenDeckId) return;
    setStarting(true);
    setError(false);
    try {
      const launch = await useCampaignStore.getState().startMatch(id, { deckId: chosenDeckId, difficulty: chosenDifficulty, enemy });
      if (!launch) {
        setError(true);
        return;
      }
      saveActiveGame({
        id: launch.matchId,
        mode: "ai",
        difficulty: launch.difficulty,
        aiSeats: [{ difficulty: launch.difficulty, deckId: null }],
        formatConfig,
        campaign: launch,
      });
      useGameStore.setState({ gameId: launch.matchId });
      navigate(`/game/${launch.matchId}?mode=ai&format=Limited&players=2&source=campaign`, {
        state: { formatConfig, campaign: launch },
      });
    } catch (cause) {
      console.error("[campaign] could not start the match:", cause);
      setError(true);
    } finally {
      setStarting(false);
    }
  }

  async function giveUp() {
    if (!inProgress) return;
    await useCampaignStore.getState().settleMatch(id, {
      matchId: inProgress.id,
      result: "loss",
      abandoned: true,
      stats: null,
    });
    navigate(inProgress.tournament ? `/campaign/${id}/tournament` : `/campaign/${id}/quick?result=${inProgress.id}`);
  }

  const pendingSpoil = save?.pendingSpoils[0] ?? null;
  const record = resultId ? save?.history.find((r) => r.id === resultId) : undefined;
  const colorsText = (colors: readonly string[]) => colors.map((c) => t(`quick.colors.${c as "W"}`)).join(t("quick.colorJoin"));
  const bonus = (d: SelectableAiDifficulty) => Math.round((difficultyMultiplier(d) - 1) * 100);

  return (
    <CampaignPageFrame id={id} title={t("quick.title")} subtitle={t("quick.description")}>
      {(frameSave) => (
        <>
          {resultId && (
            <section className={playStyles.panel}>
              {record ? (
                <>
                  <h2 className={playStyles.banner} data-win={record.result === "win"}>
                    {t(record.result === "win" ? "quick.result.win" : "quick.result.loss")}
                  </h2>
                  {record.abandoned && <p className={playStyles.muted}>{t("quick.result.abandoned")}</p>}
                  <ul className={playStyles.lines}>
                    <li>{t("quick.result.base", { gold: record.gold.base })}</li>
                    {record.gold.firstWin > 0 && <li>{t("quick.result.firstWin", { gold: record.gold.firstWin })}</li>}
                    <li>{t("quick.result.multiplier", { value: record.gold.multiplier.toFixed(2) })}</li>
                    {record.gold.objectives > 0 && <li>{t("quick.result.objectives", { gold: record.gold.objectives })}</li>}
                    <li className={playStyles.total}>{t("quick.result.total", { gold: record.gold.total })}</li>
                  </ul>
                  {record.objectives.flatMap((o) =>
                    o.reward && "wildcard" in o.reward ? [t("quick.result.wildcard", { rarity: t(`rarity.${o.reward.wildcard}`) })] : [],
                  ).map((line) => (
                    <p key={line} className={playStyles.gold}>{line}</p>
                  ))}
                  <CampaignObjectivesResult outcomes={record.objectives} />
                  <p className={playStyles.muted} style={{ margin: "10px 0" }}>
                    {t("quick.result.against", { colors: colorsText(record.enemyColors), set: record.enemySet, difficulty: tMenu(`aiDifficulty.levels.${record.difficulty}`) })}
                  </p>
                  <div className={playStyles.actions}>
                    <button type="button" onClick={() => navigate(`/campaign/${id}/quick`)} className={playStyles.primary}>{t("quick.result.again")}</button>
                    <button type="button" onClick={() => navigate(`/campaign/${id}`)} className={playStyles.secondary}>{t("quick.result.back")}</button>
                  </div>
                </>
              ) : (
                <p className={playStyles.muted}>{t("quick.result.notFound")}</p>
              )}
            </section>
          )}

          {spoilNotice && (
            <section className={playStyles.panel}>
              <p className={playStyles.ok}>{t("quick.spoils.taken", { name: spoilNotice.name })}</p>
              {spoilNotice.completed.map((set) => (
                <p key={set} className={playStyles.gold}>{t("quick.spoils.completed", { set })}</p>
              ))}
            </section>
          )}

          {pendingSpoil && (
            <section className={playStyles.panel}>
              <CampaignSpoilsPanel key={pendingSpoil.matchId} saveId={id} offer={pendingSpoil} onTaken={(name, completed) => setSpoilNotice({ name, completed })} />
            </section>
          )}

          {inProgress && !resultId && (
            <section className={playStyles.panel}>
              <h2 className={playStyles.panelTitle}>{t("quick.inProgress.title")}</h2>
              <p className={playStyles.muted}>{t("quick.inProgress.body", { deck: inProgress.deckName })}</p>
              <div className={playStyles.actions}>
                <button type="button" onClick={() => navigate(`/game/${inProgress.id}?mode=ai&format=Limited&players=2&source=campaign`)} className={playStyles.primary}>
                  {t("quick.inProgress.resume")}
                </button>
                <button type="button" onClick={() => void giveUp()} className={playStyles.danger}>{t("quick.inProgress.giveUp")}</button>
              </div>
            </section>
          )}

          {canSetUp && (
            <>
              <section className={playStyles.panel} aria-labelledby="quick-deck-title">
                <h2 id="quick-deck-title" className={playStyles.panelTitle}>{t("quick.deck")}</h2>
                <DeckHand saveId={frameSave.id} decks={playable} chosenId={chosenDeckId} onChoose={setDeckId} catalog={catalog} none={t("quick.noDecks")} name="quick-deck" />
                <label className={playStyles.label} htmlFor="quick-difficulty">{t("quick.difficulty")}</label>
                <select id="quick-difficulty" className={playStyles.field} value={chosenDifficulty} onChange={(e) => setDifficulty(e.target.value as SelectableAiDifficulty)}>
                  {AI_DIFFICULTIES.map(({ id: level }) => (
                    <option key={level} value={level}>
                      {tMenu(`aiDifficulty.levels.${level}`)} ({t("quick.goldBonus", { percent: `${bonus(level) >= 0 ? "+" : ""}${bonus(level)}` })})
                    </option>
                  ))}
                </select>
              </section>
              <EnemyPanel enemy={enemy} drawing={drawing} failed={enemyFailed} canDraw={playable.length > 0} canPlay={!!enemy && !!chosenDeckId} starting={starting} error={error} onDraw={() => void drawEnemy()} onPlay={() => void play()} />
            </>
          )}
        </>
      )}
    </CampaignPageFrame>
  );
}
