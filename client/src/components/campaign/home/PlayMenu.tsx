import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import styles from "./CampaignHome.module.css";

const ICON = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

type Mode = "quick" | "tournament" | "training";

const MODE_ICONS: Record<Mode, ReactNode> = {
  tournament: (
    <svg {...ICON}>
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 20h8M10 17h4" />
    </svg>
  ),
  quick: (
    <svg {...ICON}>
      <path d="M13 3 5 13.5h6L10 21l8-10.5h-6z" />
    </svg>
  ),
  training: (
    <svg {...ICON}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  ),
};

/** The big Jogar button of the Início's corner and the ways to play it opens: Partida rápida, Campeonato, Treino. */
export function PlayMenu({ saveId }: { saveId: string }) {
  const { t } = useTranslation("campaign");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const modes: [Mode, string][] = [
    ["quick", `/campaign/${saveId}/quick`],
    ["tournament", `/campaign/${saveId}/tournament`],
    ["training", `/campaign/${saveId}/training`],
  ];

  return (
    <div className={styles.play} ref={box}>
      {open && (
        <nav id="campaign-play-menu" className={styles.playMenu} aria-label={t("home.playMenu")}>
          {modes.map(([mode, to]) => (
            <Link key={mode} to={to} className={styles.playMode} data-mode={mode}>
              <span className={styles.playModeIcon}>{MODE_ICONS[mode]}</span>
              <span className={styles.playModeText}>
                <span className={styles.playModeTitle}>{t(`home.modes.${mode}.title`)}</span>
                <span className={styles.playModeSub}>{t(`home.modes.${mode}.sub`)}</span>
              </span>
            </Link>
          ))}
        </nav>
      )}
      <button type="button" className={styles.playButton} aria-expanded={open} aria-controls="campaign-play-menu" onClick={() => setOpen((value) => !value)}>
        {t("home.play")}
      </button>
    </div>
  );
}
