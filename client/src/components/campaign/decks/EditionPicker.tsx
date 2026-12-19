import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import styles from "./Decks.module.css";

export interface EditionOption {
  code: string;
  name: string;
}

export function EditionPicker({ editions, value, onChange }: {
  editions: readonly EditionOption[];
  value: string;
  onChange: (code: string) => void;
}) {
  const { t } = useTranslation("campaign");
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const all = { code: "", name: t("deck.filter.allEditions") };
  const selected = editions.find((edition) => edition.code === value) ?? all;
  const label = ({ code, name }: EditionOption) => code ? `${code} — ${name}` : name;
  const needle = query.trim().toLowerCase();
  const options = needle
    ? editions
        .filter((edition) => label(edition).toLowerCase().includes(needle))
        .sort((a, b) => Number(b.code.toLowerCase() === needle) - Number(a.code.toLowerCase() === needle))
    : [all, ...editions];

  function close() {
    setOpen(false);
    setQuery("");
    setActive(0);
  }

  function choose(edition: EditionOption) {
    onChange(edition.code);
    close();
  }

  return (
    <div className={styles.filterGroup}>
      <label className={styles.filterLabel} htmlFor={id}>{t("deck.filter.editions")}</label>
      <div className={styles.editionPicker}>
        <input
          id={id}
          className={styles.field}
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? id + "-list" : undefined}
          aria-activedescendant={open && options[active] ? id + "-" + active : undefined}
          placeholder={t("deck.filter.editionHint")}
          value={open ? query : label(selected)}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onChange={(event) => {
            setQuery(open ? event.target.value : event.nativeEvent instanceof InputEvent ? event.nativeEvent.data ?? "" : "");
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (!open && event.key === "Enter") {
              event.preventDefault();
              setOpen(true);
            } else if (event.key === "Escape" && open) {
              event.stopPropagation();
              close();
            } else if (event.key === "Enter" && open && options[active]) {
              event.preventDefault();
              choose(options[active]);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              const next = Math.max(0, Math.min(options.length - 1, active + (event.key === "ArrowDown" ? 1 : -1)));
              setActive(next);
              document.getElementById(id + "-" + next)?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {open && (
          <ul id={id + "-list"} className={styles.editionOptions} role="listbox" aria-label={t("deck.filter.editions")}>
            {options.map((edition, index) => (
              <li
                key={edition.code}
                id={id + "-" + index}
                role="option"
                aria-selected={edition.code === value}
                data-active={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(edition)}
              >
                {label(edition)}
              </li>
            ))}
            {!options.length && <li role="presentation">{t("deck.filter.noEdition")}</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
