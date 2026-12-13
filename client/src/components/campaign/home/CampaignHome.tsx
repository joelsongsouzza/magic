import "./campaignFonts";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";

import { TOURNAMENTS, type TournamentTier } from "../../../campaign/config/campaignConfig";
import { baseKey } from "../../../campaign/core/cardKey";
import { totalCards } from "../../../campaign/core/inventory";
import { tierAvailable, weekStart } from "../../../campaign/core/tournament";
import type { CampaignSave, WildcardRarity } from "../../../campaign/core/types";
import { localDay, useCampaignStore, type OpenedBooster } from "../../../campaign/store/campaignStore";
import { useLimitedPools } from "../../../campaign/useLimitedPools";
import { downloadBlob } from "../../../services/fileDownload";
import { HOME_LOOKS } from "./homeLook";
import { MissionStrip } from "./MissionStrip";
import { OpenedCard } from "./OpenedCard";
import { PlayMenu } from "./PlayMenu";
import { PackPicture } from "./RewardArt";
import { SceneBackdrop } from "./SceneBackdrop";
import { useArt } from "./useArt";
import { WildcardIcon } from "./WildcardIcon";
import { useMotion } from "./useMotion";
import styles from "./CampaignHome.module.css";

const BACKDROPS = Object.keys(HOME_LOOKS);
const DAILY_TIERS = (Object.keys(TOURNAMENTS) as TournamentTier[]).filter((tier) => TOURNAMENTS[tier].period === "day");
const SLIDE_SECONDS = 8;

const RARITY_TEXT: Record<string, string> = {
  common: "text-white/70",
  uncommon: "text-slate-300",
  rare: "text-amber-300",
  mythic: "text-orange-400",
  special: "text-purple-300",
  bonus: "text-purple-300",
};

const WILDCARD_ORDER: readonly WildcardRarity[] = ["mythic", "rare", "uncommon", "common"];

/** What a batch of opened boosters gave: how many cards were new to the collection, and the Wildcards found by rarity. */
function summarizeOpened(boosters: readonly OpenedView[]): { newCards: number; wildcards: [WildcardRarity, number][] } {
  const found = new Map<WildcardRarity, number>();
  let newCards = 0;
  for (const booster of boosters) {
    newCards += booster.fresh.size;
    if (booster.wildcard) found.set(booster.wildcard, (found.get(booster.wildcard) ?? 0) + 1);
  }
  const wildcards = WILDCARD_ORDER.flatMap((rarity): [WildcardRarity, number][] => {
    const count = found.get(rarity);
    return count ? [[rarity, count]] : [];
  });
  return { newCards, wildcards };
}

interface OpenedView extends OpenedBooster {
  /** Keys of cards the player did not own before this booster. */
  fresh: Set<string>;
}

/** The totals of everything just opened, above the boosters themselves. */
function OpenedSummary({ boosters }: { boosters: readonly OpenedView[] }) {
  const { t } = useTranslation("campaign");
  const { newCards, wildcards } = summarizeOpened(boosters);
  return (
    <div className={styles.openedSummary} data-testid="opened-summary">
      <p className={styles.summaryItem}>
        {newCards > 0 ? t("shelf.summary.newCards", { count: newCards }) : t("shelf.summary.noNewCards")}
      </p>
      <p className={styles.summaryItem}>
        <span>{t("shelf.summary.wildcards")}</span>
        {wildcards.length === 0 ? (
          <span className={styles.summaryNone}>{t("shelf.summary.noWildcards")}</span>
        ) : (
          wildcards.map(([rarity, count]) => (
            <span key={rarity} className={styles.summaryWildcard}>
              <WildcardIcon rarity={rarity} size={22} />×{count} {t(`rarity.${rarity}`)}
            </span>
          ))
        )}
      </p>
    </div>
  );
}

/** The art of a card filling a panel (Scryfall's art crop); the panel's own colors show while it loads or when there is none. */
function ArtPanel({ card, className, children, testId }: { card: string; className: string; children: ReactNode; testId?: string }) {
  const url = useArt(card);
  return (
    <div className={className} data-testid={testId}>
      <div className={`${styles.panelArt} ${url ? styles.panelArtLoaded : ""}`} style={url ? { backgroundImage: `url("${url}")` } : undefined} aria-hidden="true" />
      <div className={styles.panelShade} aria-hidden="true" />
      {children}
    </div>
  );
}

interface Slide {
  id: string;
  art: string;
  title: string;
  text: string;
  to: string;
  action: string;
}

/** The highlights of the carousel, from what the campaign actually has: the quick match, the weekly tournament, the shop and the collection. */
function useSlides(save: CampaignSave, weeklyOpen: boolean): Slide[] {
  const { t } = useTranslation("campaign");
  const base = `/campaign/${save.id}`;
  return [
    { id: "quick", art: "Castle Ardenvale", title: t("home.slides.quick.title"), text: t("home.slides.quick.text"), to: `${base}/quick`, action: t("home.slides.quick.action") },
    {
      id: "weekly",
      art: "Arena of Glory",
      title: t("home.slides.weekly.title"),
      text: t(weeklyOpen ? "home.slides.weekly.open" : "home.slides.weekly.done"),
      to: `${base}/tournament`,
      action: t("home.slides.weekly.action"),
    },
    { id: "shop", art: "Mystic Sanctuary", title: t("home.slides.shop.title"), text: t("home.slides.shop.text"), to: `${base}/shop`, action: t("home.slides.shop.action") },
    {
      id: "collection",
      art: "Library of Leng",
      title: t("home.slides.collection.title"),
      text: t("home.slides.collection.text", { unique: Object.keys(save.inventory).length, total: totalCards(save.inventory) }),
      to: `${base}/collection`,
      action: t("home.slides.collection.action"),
    },
  ];
}

/** The big panel of highlights (the Arena's carousel). */
function Featured({ slides, animated }: { slides: Slide[]; animated: boolean }) {
  const { t } = useTranslation("campaign");
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const current = slides[Math.min(index, slides.length - 1)];

  useEffect(() => {
    if (!animated || paused || slides.length < 2) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % slides.length), SLIDE_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [animated, paused, index, slides.length]);

  const go = (step: number) => setIndex((value) => (value + step + slides.length) % slides.length);

  return (
    <section
      className={styles.featured}
      aria-roledescription="carousel"
      aria-label={t("home.featured")}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <ArtPanel key={current.id} card={current.art} className={styles.slide} testId={`slide-${current.id}`}>
        <div className={styles.slideCaption}>
          <h2 className={styles.slideTitle}>{current.title}</h2>
          <p className={styles.slideText}>{current.text}</p>
          <Link to={current.to} className={styles.slideAction}>
            {current.action} <span aria-hidden="true">›</span>
          </Link>
        </div>
      </ArtPanel>
      <button type="button" className={`${styles.arrow} ${styles.arrowLeft}`} onClick={() => go(-1)} aria-label={t("home.previous")}>
        <svg width="22" height="34" viewBox="0 0 22 34" aria-hidden="true">
          <path d="M19 2 3 17l16 15" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
        </svg>
      </button>
      <button type="button" className={`${styles.arrow} ${styles.arrowRight}`} onClick={() => go(1)} aria-label={t("home.next")}>
        <svg width="22" height="34" viewBox="0 0 22 34" aria-hidden="true">
          <path d="m3 2 16 15L3 32" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
        </svg>
      </button>
      <div className={styles.dots}>
        {slides.map((slide, i) => (
          <button key={slide.id} type="button" className={i === index ? styles.dotActive : styles.dot} aria-label={t("home.goTo", { n: i + 1 })} aria-current={i === index} onClick={() => setIndex(i)} />
        ))}
      </div>
    </section>
  );
}

interface SideTileProps {
  art: string;
  title: string;
  line: string;
  testId: string;
  to?: string;
  onClick?: () => void;
  done?: boolean;
  icon?: ReactNode;
}

/** One of the tiles of the right column: art behind, a title and a line. */
function SideTile({ art, to, title, line, done, testId, onClick, icon }: SideTileProps) {
  const body = (
    <ArtPanel card={art} className={styles.tileInner}>
      <span className={styles.tileText}>
        <span className={styles.tileTitle}>{title}</span>
        <span className={styles.tileLine}>
          <span aria-hidden="true">▸ </span>
          {line}
        </span>
      </span>
      {icon && <span className={styles.tileIcon}>{icon}</span>}
      {done && (
        <span className={styles.tileDone} aria-hidden="true">
          ✓
        </span>
      )}
    </ArtPanel>
  );
  if (onClick) {
    return (
      <button type="button" className={styles.tile} onClick={onClick} data-testid={testId}>
        {body}
      </button>
    );
  }
  return (
    <Link to={to ?? "#"} className={styles.tile} data-testid={testId}>
      {body}
    </Link>
  );
}

/**
 * The Início of a campaign (the Arena's home screen): a land behind, the highlights on the left, the tournaments and the boosters on the right,
 * the missions as prizes along the bottom and the Jogar button in the corner. The top bar (`CampaignTopBar`) leads elsewhere.
 */
export function CampaignHome({ save }: { save: CampaignSave }) {
  const { t } = useTranslation("campaign");
  const animated = useMotion();
  const { pools } = useLimitedPools();
  const [searchParams, setSearchParams] = useSearchParams();
  const shelfOpen = searchParams.get("packs") === "1";
  // A land, drawn once a visit.
  const [backdrop] = useState(() => BACKDROPS[Math.floor(Math.random() * BACKDROPS.length)]);
  const [notice, setNotice] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState(false);
  const [opened, setOpened] = useState<OpenedView[]>([]);

  useEffect(() => {
    void useCampaignStore.getState().refreshMissions(save.id);
  }, [save.id]);

  useEffect(() => {
    if (!shelfOpen) return;
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setSearchParams({}, { replace: true });
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [shelfOpen, setSearchParams]);

  const now = new Date();
  const today = localDay(now);
  const thisWeek = weekStart(now);
  const weeklyOpen = tierAvailable(save.tournamentDays, "weekly", today, thisWeek);
  const dailyOpen = DAILY_TIERS.filter((tier) => tierAvailable(save.tournamentDays, tier, today, thisWeek)).length;
  const slides = useSlides(save, weeklyOpen);
  const look = HOME_LOOKS[backdrop];
  const vars = { "--sky": look.sky, "--mid": look.mid, "--deep": look.deep, "--accent": look.accent, "--mist": look.mist } as CSSProperties;
  const sealed = save.sealedBoosters.length;

  const shelf = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const booster of save.sealedBoosters) groups.set(booster.setCode, [...(groups.get(booster.setCode) ?? []), booster.id]);
    return [...groups].map(([setCode, ids]) => ({ setCode, ids, name: pools?.[setCode]?.name ?? setCode }));
  }, [save.sealedBoosters, pools]);

  const closeShelf = () => setSearchParams({}, { replace: true });

  /** Opens boosters one after another, so each opening builds on the previous save. */
  async function open(ids: string[]) {
    setOpening(true);
    setOpenError(false);
    closeShelf();
    try {
      const results: OpenedView[] = [];
      for (const boosterId of ids) {
        const before = useCampaignStore.getState().saves.find((s) => s.id === save.id)?.inventory ?? {};
        const result = await useCampaignStore.getState().openBooster(save.id, boosterId);
        if (!result) continue;
        const seen = new Set<string>();
        const fresh = new Set<string>();
        for (const card of result.cards) {
          const base = baseKey(card.key);
          if (!(base in before) && !(`${base}:foil` in before) && !seen.has(base)) fresh.add(card.key);
          seen.add(base);
        }
        results.push({ ...result, fresh });
      }
      setOpened((prev) => [...results.reverse(), ...prev]);
    } catch (cause) {
      console.error("[campaign] could not open boosters:", cause);
      setOpenError(true);
    } finally {
      setOpening(false);
    }
  }

  async function handleExport() {
    const file = useCampaignStore.getState().exportSave(save.id);
    if (!file) return;
    try {
      const result = await downloadBlob(file.filename, new Blob([file.contents], { type: "application/json" }), [{ description: "Campaign", accept: { "application/json": [".json"] } }]);
      if (result.kind === "failed") throw new Error("download failed");
      setNotice(t("notices.exported"));
    } catch {
      setNotice(t("notices.exportFailed"));
    }
  }

  const toasts: ReactNode[] = [];
  if (openError) {
    toasts.push(
      <p key="open-error" className={`${styles.toast} ${styles.toastError}`} role="alert">
        {t("detail.boosters.openError")}
      </p>,
    );
  }
  if (notice) {
    toasts.push(
      <p key="notice" className={styles.toast} role="status" data-testid="missions-notice">
        {notice}
      </p>,
    );
  }

  return (
    <div className={styles.scene} style={vars} data-backdrop={backdrop} data-testid="campaign-home">
      <SceneBackdrop look={look} animated={animated} />
      <div className={styles.content}>
        {toasts.length > 0 && <div className={styles.toasts}>{toasts}</div>}

        <div className={styles.main}>
          <Featured slides={slides} animated={animated} />
          <aside className={styles.side} aria-label={t("home.tiles.label")}>
            <SideTile
              art="Mystic Sanctuary"
              to={`/campaign/${save.id}/tournament`}
              title={t("home.tiles.daily.title")}
              line={t("home.tiles.daily.line", { count: dailyOpen, total: DAILY_TIERS.length })}
              done={dailyOpen === 0}
              testId="tile-daily"
            />
            <SideTile
              art="Arena of Glory"
              to={`/campaign/${save.id}/tournament`}
              title={t("home.tiles.weekly.title")}
              line={t(weeklyOpen ? "home.tiles.weekly.open" : "home.tiles.weekly.done")}
              done={!weeklyOpen}
              testId="tile-weekly"
            />
            <SideTile
              art="Treasure Vault"
              title={t("home.tiles.packs.title")}
              line={sealed > 0 ? t("home.tiles.packs.count", { count: sealed }) : t("home.tiles.packs.none")}
              onClick={() => setSearchParams({ packs: "1" }, { replace: true })}
              icon={<PackPicture size={58} />}
              testId="tile-packs"
            />
          </aside>
        </div>

        <div className={styles.bottom}>
          <div className={styles.player}>
            <span className={styles.emblem} aria-hidden="true">
              {save.name.trim().charAt(0).toUpperCase() || "?"}
            </span>
            <span className={styles.playerText}>
              <h1 className={styles.playerName}>{save.name}</h1>
              <span className={styles.playerRank}>{t("detail.collection", { count: totalCards(save.inventory) })}</span>
              <button type="button" className={styles.export} onClick={() => void handleExport()}>
                {t("home.export")}
              </button>
            </span>
          </div>
          <MissionStrip save={save} onNotice={setNotice} />
          <PlayMenu saveId={save.id} />
        </div>
      </div>

      {shelfOpen && (
        <div className={styles.overlay} onClick={(event) => event.target === event.currentTarget && closeShelf()}>
          <section className={styles.shelf} role="dialog" aria-modal="true" aria-labelledby="hub-sealed">
            <header className={styles.shelfHead}>
              <h2 id="hub-sealed" className={styles.shelfTitle}>
                {t("home.packs.title")}
              </h2>
              <button type="button" className={styles.shelfClose} onClick={closeShelf} aria-label={t("home.packs.close")}>
                ×
              </button>
            </header>
            {shelf.length === 0 && <p className={styles.muted}>{t("shelf.empty")}</p>}
            {shelf.length > 1 && (
              <div className={styles.packsAll}>
                <button type="button" className={styles.primaryButton} disabled={opening} onClick={() => void open(save.sealedBoosters.map((item) => item.id))}>
                  {opening ? t("home.packs.opening") : t("home.packs.openEverything", { n: sealed })}
                </button>
              </div>
            )}
            <ul className={styles.packs}>
              {shelf.map((group) => (
                <li key={group.setCode} className={styles.pack}>
                  <PackPicture size={92} />
                  <div className={styles.packName}>
                    {group.name} ({group.setCode}) ×{group.ids.length}
                  </div>
                  <div className={styles.packActions}>
                    <button type="button" className={styles.primaryButton} disabled={opening} onClick={() => void open(group.ids.slice(0, 1))}>
                      {opening ? t("home.packs.opening") : t("shelf.openOne")}
                    </button>
                    {group.ids.length > 1 && (
                      <button type="button" className={styles.secondaryButton} disabled={opening} onClick={() => void open(group.ids)}>
                        {t("shelf.openAll")}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {opened.length > 0 && (
        <div className={styles.overlay} onClick={(event) => event.target === event.currentTarget && setOpened([])}>
          <section className={styles.shelf} role="dialog" aria-modal="true" aria-labelledby="hub-opened">
            <header className={styles.shelfHead}>
              <h2 id="hub-opened" className={styles.shelfTitle}>
                {t("home.packs.resultsTitle")}
              </h2>
              <button type="button" className={styles.shelfClose} onClick={() => setOpened([])} aria-label={t("home.packs.close")}>
                ×
              </button>
            </header>
            <OpenedSummary boosters={opened} />
            <div className={styles.results}>
              {opened.map((booster, index) => (
                <div key={index} className={styles.result}>
                  <h3 className={styles.resultTitle}>{t("detail.boosters.result", { number: opened.length - index })}</h3>
                  {booster.godPack && <p className="mb-1 text-sm font-semibold text-amber-300">{t("shelf.godPack")}</p>}
                  {booster.wildcard && <p className="mb-1 text-sm text-cyan-200">{t("shelf.wildcardFound", { rarity: t(`rarity.${booster.wildcard}`) })}</p>}
                  {booster.completedEditions.map((code) => (
                    <p key={code} className="mb-1 text-sm text-emerald-300">
                      {t("shelf.editionComplete", { edition: code })}
                    </p>
                  ))}
                  <ul className={styles.openedGrid}>
                    {booster.cards.map((card, i) => (
                      <OpenedCard key={`${card.key}-${i}`} card={card} fresh={booster.fresh.has(card.key)} rarityClass={RARITY_TEXT[card.rarity]} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
