# LEA – Tampermonkey-Userscripts

Private Entwicklungsquelle. Ausgeliefert werden die Skripte über ein Secret Gist (siehe unten).

## Struktur

| Ordner | Inhalt |
|---|---|
| `scripts/` | Feature-Skripte (`lea-*.user.js`) |
| `shared/` | Gemeinsame Basis: `lea-shared-helpers.js`, `lea-shared-styles.css`, Style-Loader `lea-shared-styles.user.js` |
| `dev/` | DEV-Varianten (`*.dev.user.js`), laden per `file:///` direkt aus dem lokalen Ordner |
| `docs/` | Projektregeln (`rules.md`) und UI-Style-Guide (`lea-ui-style-guide.md`) |
| `archive/` | Nicht mehr genutzte Skripte und Sicherungen |
| `tools/` | Hilfsskripte (`publish-gist.sh`) |

## Skripte

| Skript | Funktion |
|---|---|
| `lea-settings` | Einstellungsdialog (Prefixe, Grenzwerte, Ausnahmen) |
| `lea-auto-menu` | Header-Button "Auto" mit Untermenü (Storage, Direct-Storage, Supply) |
| `lea-auto-storage-refill` | Auto-Befüllung der Lager mit Storage-Prefix |
| `lea-auto-refill` | Rohstoff-Nachschub für Fabriken (Supply) und Zwischenlager (Direct-Storage) |
| `lea-auto-fill-goods` | Mengen im Transport-Assistenten automatisch füllen |
| `lea-building-filter` | Filter-Dropdown (Produktion pausiert, Fusion, Prefix-Filter) |
| `lea-rename-prefix` | Prefix-Buttons im Umbenennen-Dialog |
| `lea-allowed-goods` | Lagerkapazität gleichmäßig auf erlaubte Waren verteilen |
| `lea-auto-order` | Aufträge automatisieren |
| `lea-production-change` | Produktion automatisch wechseln |

## Veröffentlichen

Das Gist ist flach (keine Ordner). `tools/publish-gist.sh` kopiert `scripts/` und `shared/` hinein und pusht:

```
tools/publish-gist.sh "Beschreibung der Änderung"
```

Installation in Tampermonkey über die Raw-URL:

```
https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/<name>.user.js
```

Alle Skripte auf einmal installieren (öffnet die Installationsseiten als Tabs, dort jeweils "Installieren" klicken):

```
powershell -File tools\install-scripts.ps1
```

## Entwicklung

- Die DEV-Skripte aus `dev/` in Tampermonkey installieren. In Chrome muss "Zugriff auf Datei-URLs zulassen" aktiviert sein.
- Tampermonkey cached `@require` und `@resource`. Bei Änderungen an den Shared-Dateien die Version erhöhen (`?v=` im `@require`, Version des Style-Loaders).
- Regeln und Konventionen: `docs/rules.md`.
