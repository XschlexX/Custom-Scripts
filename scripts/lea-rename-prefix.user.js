// ==UserScript==
// @name         LEA Rename Prefix
// @namespace    lea-tools
// @author       DonSanchos
// @version      1.0.0
// @match        https://game.logistics-empire.com/*
// @description  Fügt dem "Gebäude umbenennen"-Dialog Buttons hinzu, die konfigurierbare Prefixe (z. B. (AF), (LIM), (MS)) vor den Namen setzen oder entfernen.
// @run-at       document-idle
// @grant        none
// @require      https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-shared-helpers.js?v=1.0.26
// @updateURL    https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-rename-prefix.user.js
// @downloadURL  https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-rename-prefix.user.js
// ==/UserScript==

(function () {
    'use strict';

    // -----------------------------------------------------------------------
    // SELEKTOREN & KONSTANTEN
    // -----------------------------------------------------------------------
    const RENAME_DIALOG_SELECTOR = `${LEA_CONFIG.DIALOG_SELECTOR}[aria-label="Gib einen neuen Namen ein"]`;
    const NAME_INPUT_SELECTOR = 'input[type="text"][maxlength]';
    const INPUT_WRAPPER_SELECTOR = '.p-iconfield';
    const ROW_CLASS = 'lea-rename-prefix-row';
    const DEFAULT_PREFIXES = '(AF), (LIM), (MS)';

    // -----------------------------------------------------------------------
    // PREFIX-LOGIK
    // -----------------------------------------------------------------------

    /** Liest die konfigurierten Prefixe (Komma-getrennt) aus den LEA-Einstellungen. */
    function getConfiguredPrefixes() {
        const raw = LEA_CONFIG.settings.renamePrefixes || DEFAULT_PREFIXES;
        const list = raw.split(',').map(p => p.trim()).filter(Boolean);
        return [...new Set(list)];
    }

    /**
     * Trennt alle führenden, bekannten Prefixe vom Namen ab.
     * @returns {{ found: Set<string>, rest: string }}
     */
    function splitLeadingPrefixes(name, prefixes) {
        const found = new Set();
        let rest = name.trimStart();
        let changed = true;
        while (changed) {
            changed = false;
            for (const p of prefixes) {
                if (rest.toLowerCase().startsWith(p.toLowerCase())) {
                    found.add(p);
                    rest = rest.slice(p.length).trimStart();
                    changed = true;
                    break;
                }
            }
        }
        return { found, rest };
    }

    /** Setzt/entfernt ein Prefix. Mehrere Prefixe bleiben in der Reihenfolge der Einstellungen erhalten. */
    function togglePrefix(name, prefix, prefixes) {
        const { found, rest } = splitLeadingPrefixes(name, prefixes);
        if (found.has(prefix)) found.delete(prefix); else found.add(prefix);
        const head = prefixes.filter(p => found.has(p)).join(' ');
        return [head, rest].filter(Boolean).join(' ');
    }

    // -----------------------------------------------------------------------
    // INPUT-HANDLING
    // -----------------------------------------------------------------------

    /**
     * Schreibt einen Wert in das (Vue-gebundene) Input-Feld.
     * simulateTyping aus den Shared Helpers ist hier nicht nutzbar, da es zusätzlich
     * Enter sendet und damit den Dialog sofort bestätigen würde.
     */
    function setInputValue(input, value) {
        const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        nativeSetter.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function onPrefixClick(input, prefix) {
        const newName = togglePrefix(input.value, prefix, getConfiguredPrefixes());
        if (input.maxLength > 0 && newName.length > input.maxLength) {
            showToast(`⚠️ Name wäre zu lang (max. ${input.maxLength} Zeichen)`);
            return;
        }
        setInputValue(input, newName);
    }

    /** Hebt Buttons hervor, deren Prefix aktuell im Namen steht. */
    function updateButtonStates(row, input) {
        const { found } = splitLeadingPrefixes(input.value, getConfiguredPrefixes());
        row.querySelectorAll('button[data-prefix]').forEach(btn => {
            const active = found.has(btn.dataset.prefix);
            const inner = btn.querySelector('.lea-injected-btn-inner');
            btn.classList.toggle('variant--neutral', !active);
            btn.classList.toggle('variant--normal', active);
            btn.classList.toggle('lea-filter-btn-active', active);
            if (inner) inner.classList.toggle('lea-filter-btn-inner-active', active);
        });
    }

    // -----------------------------------------------------------------------
    // UI-INJEKTION
    // -----------------------------------------------------------------------

    function createPrefixButton(prefix, input, row) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.prefix = prefix;
        btn.title = `${prefix} vor den Namen setzen / entfernen`;
        btn.className = 'bb-base-button variant--neutral size--md theme--light lea-injected-btn';

        const inner = document.createElement('div');
        inner.className = 'relative flex size-full items-center justify-center lea-injected-btn-inner';
        inner.textContent = prefix;
        btn.appendChild(inner);

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            onPrefixClick(input, prefix);
            updateButtonStates(row, input);
        });
        return btn;
    }

    function injectPrefixButtons() {
        const dialog = document.querySelector(RENAME_DIALOG_SELECTOR);
        if (!dialog) return;

        const input = dialog.querySelector(NAME_INPUT_SELECTOR);
        const wrapper = input && input.closest(INPUT_WRAPPER_SELECTOR);
        if (!wrapper || !wrapper.parentElement) return;
        if (dialog.querySelector(`.${ROW_CLASS}`)) return;

        const row = document.createElement('div');
        row.className = ROW_CLASS;
        getConfiguredPrefixes().forEach(prefix => row.appendChild(createPrefixButton(prefix, input, row)));
        wrapper.parentElement.appendChild(row);

        // Manuelle Eingaben im Feld spiegeln sich im Button-Status wider
        input.addEventListener('input', () => updateButtonStates(row, input));
        updateButtonStates(row, input);
    }

    // -----------------------------------------------------------------------
    // INIT & OBSERVER
    // -----------------------------------------------------------------------
    function init() {
        console.log('[LEA Rename Prefix] Initialisiert v1.0.0');

        let isHandlingMutations = false;
        const observer = new MutationObserver(() => {
            if (isHandlingMutations) return;
            isHandlingMutations = true;
            requestAnimationFrame(() => {
                injectPrefixButtons();
                isHandlingMutations = false;
            });
        });
        observer.observe(document.body, { childList: true, subtree: true });

        // Geänderte Prefix-Liste in den Einstellungen sofort übernehmen
        document.addEventListener('lea-settings-changed', () => {
            document.querySelectorAll(`.${ROW_CLASS}`).forEach(el => el.remove());
            injectPrefixButtons();
        });
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
