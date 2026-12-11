import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";

import { CampaignPageFrame } from "../components/campaign/play/CampaignPageFrame";
import { DeckHand } from "../components/campaign/play/DeckHand";
import { EnemyPanel } from "../components/campaign/play/EnemyPanel";
import playStyles from "../components/campaign/play/Play.module.css";
import { AI_DIFFICULTIES, DEFAULT_AI_DIFFICULTY, type SelectableAiDifficulty } from "../constants/ai";
import { saveActiveGame, useGameStore } from "../stores/gameStore";
import { FORMAT_DEFAULTS } from "../stores/multiplayerStore";
import { DEFAULT_DECK_FORMAT } from "../campaign/config/campaignConfig";
import { buildCatalog } from "../campaign/core/collection";
import { deckIssues, type DeckFormat } from "../campaign/core/deck";
import type { EnemyDeck } from "../campaign/core/enemyDeck";
import { useCampaignStore } from "../campaign/store/campaignStore";
import { useLimitedPools } from "../campaign/useLimitedPools";

const formatConfig = FORMAT_DEFAULTS.Limited;

/** Training: deck → difficulty → enemy → play. Nothing of the match is written to the campaign. */
export function CampaignTrainingPage() {
  const { t } = useTranslation("campaign");
  const { t: tMenu } = useTranslation("menu");
  const { id = "" } = useParams();
  const navigate = useNavigate();

  const save = useCampaignStore((s) => s.saves.find((x) => x.id === id));
  const { pools } = useLimitedPools();
  const [deckId, setDeckId] = useState("");
  const [difficulty, setDifficulty] = useState<SelectableAiDifficulty>(DEFAULT_AI_DIFFICULTY);
  const [enemy, setEnemy] = useState<EnemyDeck | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [enemyFailed, setEnemyFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);

  const catalog = useMemo(() => (pools ? buildCatalog(pools) : null), [pools]);
  const playable = useMemo(
    () => (save && catalog ? save.decks.filter((deck) => deckIssues(deck, save.inventory, catalog).length === 0) : []),
    [save, catalog],
  );
  const chosenDeckId = playable.some((d) => d.id === deckId) ? deckId : (playable[0]?.id ?? "");
  // The enemy is built for the format of the chosen deck.
  const chosenFormat = playable.find((d) => d.id === chosenDeckId)?.format ?? DEFAULT_DECK_FORMAT;
  const canSetUp = !!save && !!pools;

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
      const launch = await useCampaignStore.getState().startTraining(id, { deckId: chosenDeckId, difficulty, enemy });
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
      console.error("[campaign] could not start the training match:", cause);
      setError(true);
    } finally {
      setStarting(false);
    }
  }

  return (
    <CampaignPageFrame id={id} title={t("training.title")} subtitle={t("training.description")}>
      {(frameSave) => (
        <>
          {canSetUp && (
            <>
              <section className={playStyles.panel} aria-labelledby="training-deck-title">
                <h2 id="training-deck-title" className={playStyles.panelTitle}>{t("quick.deck")}</h2>
                <DeckHand saveId={frameSave.id} decks={playable} chosenId={chosenDeckId} onChoose={setDeckId} catalog={catalog} none={t("quick.noDecks")} name="training-deck" />
                <label className={playStyles.label} htmlFor="training-difficulty">{t("quick.difficulty")}</label>
                <select id="training-difficulty" className={playStyles.field} value={difficulty} onChange={(e) => setDifficulty(e.target.value as SelectableAiDifficulty)}>
                  {AI_DIFFICULTIES.map(({ id: level }) => (
                    <option key={level} value={level}>{tMenu(`aiDifficulty.levels.${level}`)}</option>
                  ))}
                </select>
                <p className={playStyles.muted} style={{ marginTop: 12 }}>{t("training.worthNothing")}</p>
              </section>
              <EnemyPanel enemy={enemy} drawing={drawing} failed={enemyFailed} canDraw={playable.length > 0} canPlay={!!enemy && !!chosenDeckId} starting={starting} error={error} onDraw={() => void drawEnemy()} onPlay={() => void play()} />
            </>
          )}
        </>
      )}
    </CampaignPageFrame>
  );
}
