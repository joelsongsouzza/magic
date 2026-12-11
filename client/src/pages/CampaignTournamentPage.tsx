import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";

import { CampaignPageFrame } from "../components/campaign/play/CampaignPageFrame";
import { DeckHand } from "../components/campaign/play/DeckHand";
import playStyles from "../components/campaign/play/Play.module.css";
import { saveActiveGame, useGameStore } from "../stores/gameStore";
import { FORMAT_DEFAULTS } from "../stores/multiplayerStore";
import { TOURNAMENTS, TOURNAMENT_TIERS, type TournamentTier } from "../campaign/config/campaignConfig";
import { buildCatalog } from "../campaign/core/collection";
import { deckIssues } from "../campaign/core/deck";
import {
  daysUntilNextWeek,
  pendingRoundIndex,
  playerOpponentSeat,
  tierAvailable,
  tournamentChampion,
  weekIndex,
  weekStart,
  weeklyFormat,
} from "../campaign/core/tournament";
import type { Tournament } from "../campaign/core/types";
import { localDay, useCampaignStore } from "../campaign/store/campaignStore";
import { useLimitedPools } from "../campaign/useLimitedPools";

const formatConfig = FORMAT_DEFAULTS.Limited;

/** The bracket so far: each round's tables and who won them. */
function Bracket({ current }: { current: Tournament }) {
  const { t } = useTranslation("campaign");
  const seatName = (seat: number) => current.seats[seat] ?? t("tournament.you");
  return (
    <div className={playStyles.bracket}>
      {current.rounds.map((round, index) => (
        <section key={index} className={playStyles.round} aria-label={t(`tournament.rounds.${index as 0}`)}>
          <h3>{t(`tournament.rounds.${index as 0}`)}</h3>
          <ul>
            {round.pairs.map((pair, table) => {
              const winner = round.winners[table];
              return (
                <li key={table}>
                  {pair.map((seat, i) => (
                    <span key={seat}>
                      {i > 0 && ` ${t("tournament.vs")} `}
                      <span className={seat === current.playerSeat ? playStyles.me : ""}>{seatName(seat)}</span>
                    </span>
                  ))}
                  {winner !== undefined && <span className={playStyles.won}> → {seatName(winner)} {t("tournament.winner")}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Tournaments: sign up in a tier, follow the bracket and play the rounds against the AI. */
export function CampaignTournamentPage() {
  const { t } = useTranslation("campaign");
  const { t: tMenu } = useTranslation("menu");
  const { id = "" } = useParams();
  const navigate = useNavigate();

  const save = useCampaignStore((s) => s.saves.find((x) => x.id === id));
  const { pools } = useLimitedPools();
  const [deckId, setDeckId] = useState("");
  const [busy, setBusy] = useState<TournamentTier | "round" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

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
  const tournament = save?.tournament ?? null;
  const inProgress = save?.activeMatch ?? null;
  const editionName = (code: string) => pools?.[code]?.name ?? code;

  const now = new Date();
  const today = localDay(now);
  const thisWeek = weekStart(now);

  async function enter(tier: TournamentTier) {
    setBusy(tier);
    setMessage(null);
    try {
      const result = await useCampaignStore.getState().enterTournament(id, { tier, deckId: chosenDeckId });
      if (!result.ok) setMessage(t(`tournament.refusals.${result.reason}`));
    } catch (cause) {
      console.error("[campaign] could not enter the tournament:", cause);
      setMessage(t("tournament.startError"));
    } finally {
      setBusy(null);
    }
  }

  async function playRound() {
    setBusy("round");
    setMessage(null);
    try {
      const launch = await useCampaignStore.getState().startTournamentRound(id);
      if (!launch) {
        setMessage(t("tournament.startError"));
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
      console.error("[campaign] could not start the tournament match:", cause);
      setMessage(t("tournament.startError"));
    } finally {
      setBusy(null);
    }
  }

  async function giveUp() {
    if (!inProgress) return;
    await useCampaignStore.getState().settleMatch(id, { matchId: inProgress.id, result: "loss", abandoned: true, stats: null });
  }

  const seatName = (current: Tournament, seat: number) => current.seats[seat] ?? t("tournament.you");
  const roundName = (round: number) => t(`tournament.rounds.${round as 0}`);

  const finished = tournament?.status === "finished" ? tournament : null;
  const playing = tournament?.status === "playing" ? tournament : null;
  const round = playing ? pendingRoundIndex(playing) : null;
  const rivalSeat = playing ? playerOpponentSeat(playing) : null;

  return (
    <CampaignPageFrame id={id} title={t("tournament.title")} subtitle={t("tournament.description")}>
      {(frameSave) => (
        <>
          {message && (
            <section className={playStyles.panel}>
              <p role="alert" className={playStyles.error} style={{ margin: 0 }}>{message}</p>
            </section>
          )}

          {finished && (
            <section className={playStyles.panel}>
              <h2 className={playStyles.panelTitle}>{t("tournament.finished.title")}</h2>
              <p className={finished.placement === "champion" ? playStyles.ok : playStyles.muted}>
                {t(`tournament.finished.placement.${finished.placement ?? "quarter"}`)}
              </p>
              <p className={playStyles.muted}>{t("tournament.finished.champion_is", { name: tournamentChampion(finished) ?? t("tournament.you") })}</p>
              <p className={playStyles.gold} style={{ margin: "10px 0 0", fontWeight: 700 }}>
                {finished.prize && (finished.prize.gold > 0 || finished.prize.boosters > 0)
                  ? t("tournament.finished.prize", { gold: finished.prize.gold })
                  : t("tournament.finished.prizeNone")}
              </p>
              {finished.prize && finished.prize.boosters > 0 && (
                <p className={playStyles.gold}>{t("tournament.finished.prizeBoosters", { count: finished.prize.boosters, edition: editionName(finished.prizeEdition) })}</p>
              )}
              <div style={{ margin: "14px 0" }}><Bracket current={finished} /></div>
              <button type="button" onClick={() => void useCampaignStore.getState().closeTournament(id)} className={playStyles.secondary}>{t("tournament.finished.close")}</button>
            </section>
          )}

          {playing && (
            <section className={playStyles.panel}>
              <h2 className={playStyles.panelTitle}>{t(`tournament.tiers.${playing.tier}`)} — {playing.deckName}</h2>
              <p className={playStyles.muted} style={{ marginBottom: 14 }}>{t("tournament.prizeEdition", { edition: editionName(playing.prizeEdition) })}</p>
              <Bracket current={playing} />
              {inProgress?.tournament ? (
                <div style={{ marginTop: 16 }}>
                  <p style={{ margin: 0, fontWeight: 700 }}>{t("tournament.inProgress.title")}</p>
                  <p className={playStyles.muted}>{t("tournament.inProgress.body")}</p>
                  <div className={playStyles.actions}>
                    <button type="button" onClick={() => navigate(`/game/${inProgress.id}?mode=ai&format=Limited&players=2&source=campaign`)} className={playStyles.primary}>
                      {t("tournament.inProgress.resume")}
                    </button>
                    <button type="button" onClick={() => void giveUp()} className={playStyles.danger}>{t("tournament.inProgress.giveUp")}</button>
                  </div>
                </div>
              ) : (
                round !== null &&
                rivalSeat !== null && (
                  <div style={{ marginTop: 16 }}>
                    <p style={{ margin: 0 }}>{t("tournament.currentRound", { round: roundName(round), rival: seatName(playing, rivalSeat) })}</p>
                    <div className={playStyles.actions}>
                      <button type="button" disabled={busy !== null || !!inProgress} onClick={() => void playRound()} className={playStyles.playButton}>
                        {busy === "round" ? t("tournament.starting") : t("tournament.play")}
                      </button>
                    </div>
                  </div>
                )
              )}
            </section>
          )}

          {!playing && (
            <>
              <section className={playStyles.panel} aria-labelledby="tournament-deck-title">
                <h2 id="tournament-deck-title" className={playStyles.panelTitle}>{t("tournament.deck")}</h2>
                <DeckHand saveId={frameSave.id} decks={playable} chosenId={chosenDeckId} onChoose={setDeckId} catalog={catalog} none={t("tournament.noDecks")} name="tournament-deck" />
              </section>

              <div className={playStyles.tiers}>
                {TOURNAMENT_TIERS.map((tier) => {
                  const config = TOURNAMENTS[tier];
                  const weekly = config.period === "week";
                  const available = tierAvailable(frameSave.tournamentDays, tier, today, thisWeek);
                  const canEnter = available && !!chosenDeckId && frameSave.gold >= config.fee && !frameSave.activeMatch && busy === null;
                  return (
                    <section key={tier} className={playStyles.tier} data-available={available} aria-label={t(`tournament.tiers.${tier}`)}>
                      <h2>{t(`tournament.tiers.${tier}`)}</h2>
                      <ul>
                        <li>{t("tournament.fee", { gold: config.fee })}</li>
                        <li>{t("tournament.prizes", config.prizes)}</li>
                        {config.boosters.champion > 0 && <li>{t("tournament.boosters", config.boosters)}</li>}
                        <li>{t("tournament.rivals", { difficulty: tMenu(`aiDifficulty.levels.${config.difficulty}`) })}</li>
                        {weekly && (
                          <>
                            <li>{t("tournament.format", { format: t(`tournament.formats.${weeklyFormat(weekIndex(now))}`) })}</li>
                            <li>{t("tournament.weeklyChanges", { count: daysUntilNextWeek(now) })}</li>
                          </>
                        )}
                        <li className={playStyles.state}>
                          {t(available ? (weekly ? "tournament.availableWeek" : "tournament.availableDay") : weekly ? "tournament.takenWeek" : "tournament.takenDay")}
                        </li>
                      </ul>
                      <button type="button" disabled={!canEnter} onClick={() => void enter(tier)} className={playStyles.primary}>
                        {busy === tier ? t("tournament.entering") : t("tournament.enter")}
                      </button>
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </CampaignPageFrame>
  );
}
