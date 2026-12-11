import "./campaignFonts";
import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useLocation } from "react-router";

import { WILDCARD_RARITIES } from "../../../campaign/config/campaignConfig";
import type { CampaignSave } from "../../../campaign/core/types";
import { PreferencesModal } from "../../settings/PreferencesModal";
import { CoinIcon, PackPicture } from "./RewardArt";
import { WildcardIcon } from "./WildcardIcon";
import styles from "./CampaignTopBar.module.css";

const ICON = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

const ICONS: Record<"home" | "decks" | "shop" | "collection" | "stats" | "settings" | "exit", ReactNode> = {
  home: (
    <svg {...ICON}>
      <path d="M12 2.8 20 9v11.2h-5.5v-6.4h-5v6.4H4V9z" />
      <path d="M12 2.8V7" />
    </svg>
  ),
  decks: (
    <svg {...ICON}>
      <rect x="3.5" y="7" width="10" height="13" rx="1.5" />
      <path d="M7 4.5h9.5a2 2 0 0 1 2 2V16" />
      <path d="M8.5 12h3M8.5 15h3" />
    </svg>
  ),
  shop: (
    <svg {...ICON}>
      <path d="M4 8h16l-1.2 11H5.2zM8.5 8V6.5a3.5 3.5 0 0 1 7 0V8" />
    </svg>
  ),
  collection: (
    <svg {...ICON}>
      <rect x="4" y="5" width="11" height="15" rx="1.5" />
      <path d="M8 3h9a2 2 0 0 1 2 2v13" />
    </svg>
  ),
  stats: (
    <svg {...ICON}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  ),
  settings: (
    <svg {...ICON}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.5-2-3.5-2.3.9a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.5 2.4a7.6 7.6 0 0 0-2.6 1.5l-2.3-.9-2 3.5 2 1.5a7.6 7.6 0 0 0 0 3l-2 1.5 2 3.5 2.3-.9a7.6 7.6 0 0 0 2.6 1.5l.5 2.4h4l.5-2.4a7.6 7.6 0 0 0 2.6-1.5l2.3.9 2-3.5z" />
    </svg>
  ),
  exit: (
    <svg {...ICON}>
      <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" />
      <path d="M15 8l4 4-4 4M19 12H9" />
    </svg>
  ),
};

type Place = "home" | "decks" | "shop" | "collection";

/**
 * The bar across the top of the campaign: the four places on the left (Início, Decks, Loja, Coleção), and on the right the Wildcards, the gold,
 * the boosters waiting to be opened, the statistics, the settings and the way out to the list of campaigns.
 */
export function CampaignTopBar({ save }: { save: CampaignSave }) {
  const { t, i18n } = useTranslation("campaign");
  const { pathname } = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const home = `/campaign/${save.id}`;
  const under = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  const places: [Place, string, boolean][] = [
    ["home", home, pathname === home],
    ["decks", `${home}/decks`, under(`${home}/decks`)],
    ["shop", `${home}/shop`, under(`${home}/shop`)],
    // Recycling lives inside the collection.
    ["collection", `${home}/collection`, under(`${home}/collection`) || under(`${home}/recycle`)],
  ];
  const sealed = save.sealedBoosters.length;
  const sealedLabel = t("status.sealed", { count: sealed });

  return (
    <header className={styles.bar} data-testid="campaign-top-bar">
      <nav className={styles.places} aria-label={t("home.menu")}>
        {places.map(([place, to, active]) => (
          <Link key={place} to={to} className={active ? styles.placeActive : styles.place} aria-current={active ? "page" : undefined} data-place={place}>
            <span className={styles.placeIcon}>{ICONS[place]}</span>
            <span className={styles.placeLabel}>{t(`home.nav.${place}`)}</span>
          </Link>
        ))}
      </nav>
      <div className={styles.side}>
        <span className={styles.wildcards} role="group" aria-label={t("home.wildcards")}>
          {WILDCARD_RARITIES.map((rarity) => (
            <span key={rarity} className={styles.wildcard} title={t(`rarity.${rarity}`)}>
              <WildcardIcon rarity={rarity} size={22} />
              <span className={styles.count} aria-label={`${t(`rarity.${rarity}`)}: ${save.wildcards[rarity]}`}>
                {save.wildcards[rarity]}
              </span>
            </span>
          ))}
        </span>
        <span className={styles.gold} role="status" aria-label={t("status.gold", { gold: save.gold })}>
          <CoinIcon size={24} />
          <span className={styles.count}>{save.gold.toLocaleString(i18n.language)}</span>
        </span>
        <span className={styles.divider} aria-hidden="true" />
        <Link to={`${home}?packs=1`} className={styles.iconButton} aria-label={sealedLabel} title={sealedLabel}>
          <PackPicture size={26} />
          {sealed > 0 && <span className={styles.badge}>{sealed}</span>}
        </Link>
        <span className={styles.stats}>
          <NavLink to={`${home}/stats`} className={({ isActive }) => (isActive ? styles.iconButtonActive : styles.iconButton)} aria-label={t("home.stats")} title={t("home.stats")}>
            {ICONS.stats}
          </NavLink>
        </span>
        <span className={styles.settings}>
          <button ref={settingsButton} type="button" className={styles.iconButton} onClick={() => setSettingsOpen(true)} aria-label={t("home.settings")} title={t("home.settings")}>
            {ICONS.settings}
          </button>
        </span>
        <Link to="/campaign" className={styles.iconButton} aria-label={t("home.exit")} title={t("home.exit")}>
          {ICONS.exit}
        </Link>
      </div>
      {settingsOpen && <PreferencesModal onClose={() => setSettingsOpen(false)} returnFocusRef={settingsButton} />}
    </header>
  );
}
