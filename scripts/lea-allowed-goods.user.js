// ==UserScript==
// @name         LEA Allowed Goods Distribution
// @namespace    lea-tools
// @author       DonSanchos
// @version      1.0.1
// @match        https://game.logistics-empire.com/*
// @description  Fügt dem "Erlaubte Waren"-Dialog eines Lagers einen Button hinzu, der die Lagerkapazität gleichmäßig auf alle erlaubten Waren verteilt (Limit-Felder).
// @run-at       document-idle
// @grant        none
// @require      https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-shared-helpers.js?v=1.0.30
// @updateURL    https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-allowed-goods.user.js
// @downloadURL  https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-allowed-goods.user.js
// ==/UserScript==

(function () {
    'use strict';

    // -----------------------------------------------------------------------
    // SELEKTOREN & KONSTANTEN
    // -----------------------------------------------------------------------
    const TITLE_SELECTOR = '#page-title-a11y[aria-label^="Erlaubte Waren"]';
    const SEARCH_INPUT_SELECTOR = 'input[aria-label="Erlaubte Waren suchen"]';
    const INPUT_WRAPPER_SELECTOR = '.p-iconfield';
    const GOODS_LIST_SELECTOR = 'ul > li';
    const LIMIT_SELECTOR = '[role="spinbutton"][aria-label^="Limit"]';
    const STORAGE_SEGMENT_SELECTOR = '.progress .progress-item';
    const ROW_CLASS = 'lea-allowed-goods-row';
    const BUTTON_ID = 'lea-allowed-goods-distribute-btn';
    const REMAINDER_BUFFER = 100;

    // -----------------------------------------------------------------------
    // KAPAZITÄT & WAREN AUSLESEN
    // -----------------------------------------------------------------------

    /**
     * Liest die exakte Lagerkapazität aus dem Balken (Summe der flex-Werte der Segmente).
     * Fallback: größtes aria-valuemax der Limit-Felder.
     */
    function getStorageCapacity() {
        let sum = 0;
        document.querySelectorAll(STORAGE_SEGMENT_SELECTOR).forEach(seg => {
            const match = (seg.getAttribute('style') || '').match(/flex:\s*([\d.]+)/);
            if (match) sum += parseFloat(match[1]);
        });
        if (sum > 0) return Math.round(sum);

        const maxes = Array.from(document.querySelectorAll(LIMIT_SELECTOR))
            .map(el => parseInt(el.getAttribute('aria-valuemax'), 10))
            .filter(n => !isNaN(n));
        return maxes.length ? Math.max(...maxes) : 0;
    }

    /** Liefert die Limit-Felder aller angehakten (erlaubten) Waren in Listenreihenfolge. */
    function getAllowedLimitFields() {
        return Array.from(document.querySelectorAll(GOODS_LIST_SELECTOR))
            .filter(li => li.querySelector('input[type="checkbox"]:checked'))
            .map(li => li.querySelector(LIMIT_SELECTOR))
            .filter(Boolean);
    }

    /**
     * Berechnet die Verteilung: gleiche Anteile (abgerundet), das letzte Feld bekommt den Rest plus Puffer.
     * @returns {number[]}
     */
    function computeDistribution(capacity, count) {
        if (count <= 0 || capacity <= 0) return [];
        const share = Math.floor(capacity / count);
        const values = new Array(count).fill(share);
        values[count - 1] = capacity - share * (count - 1) + REMAINDER_BUFFER;
        return values;
    }

    // -----------------------------------------------------------------------
    // WERTE SETZEN
    // -----------------------------------------------------------------------

    /** Tippt einen Wert in ein Limit-Feld (gleiche Technik wie Auto Fill Goods) und bestätigt per Blur. */
    async function setLimit(field, value) {
        await simulateTyping(field, value);
        const active = document.activeElement;
        if (active && typeof active.blur === 'function') {
            active.dispatchEvent(new Event('change', { bubbles: true }));
            active.dispatchEvent(new Event('blur', { bubbles: true }));
            active.blur();
        }
        await wait(100);
        const now = parseInt(field.getAttribute('aria-valuenow'), 10);
        if (now !== value) {
            console.warn(`[LEA Allowed Goods] ${field.getAttribute('aria-label')}: erwartet ${value}, aktuell ${now}`);
        }
    }

    async function distributeCapacity(btn) {
        const fields = getAllowedLimitFields();
        if (fields.length === 0) {
            showToast('⚠️ Keine Ware erlaubt (Haken setzen)');
            return;
        }
        const capacity = getStorageCapacity();
        if (capacity <= 0) {
            showToast('⚠️ Kapazität nicht gefunden');
            return;
        }

        const values = computeDistribution(capacity, fields.length);
        console.log(`[LEA Allowed Goods] Kapazität ${capacity}, ${fields.length} Waren ->`, values);

        btn.disabled = true;
        try {
            // Erst alle Limits auf 0 setzen, damit bereits reservierter Platz frei wird
            // (sonst lehnt das Spiel höhere Werte für neu erlaubte Waren ab)
            for (const field of fields) {
                await setLimit(field, 0);
            }

            for (let i = 0; i < fields.length; i++) {
                await setLimit(fields[i], values[i]);
            }
            showToast(`✅ ${fields.length} Limits gesetzt (je ${values[0].toLocaleString('de-DE')})`);
        } catch (e) {
            console.error('[LEA Allowed Goods] Fehler:', e);
            showToast('Fehler beim Setzen der Limits');
        } finally {
            btn.disabled = false;
        }
    }

    // -----------------------------------------------------------------------
    // UI-INJEKTION
    // -----------------------------------------------------------------------

    function createDistributeButton() {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = BUTTON_ID;
        btn.title = 'Kapazität gleichmäßig auf alle erlaubten Waren verteilen (letztes Feld: Rest + 100)';
        btn.className = 'bb-base-button variant--neutral size--md theme--light lea-injected-btn';

        const inner = document.createElement('div');
        inner.className = 'relative flex size-full items-center justify-center lea-injected-btn-inner';
        inner.textContent = '⚖️ Gleichmäßig verteilen';
        btn.appendChild(inner);

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            distributeCapacity(btn);
        });
        return btn;
    }

    function injectButton() {
        if (!document.querySelector(TITLE_SELECTOR)) return;
        if (document.getElementById(BUTTON_ID)) return;

        const search = document.querySelector(SEARCH_INPUT_SELECTOR);
        const wrapper = search && search.closest(INPUT_WRAPPER_SELECTOR);
        if (!wrapper || !wrapper.parentElement) return;

        const row = document.createElement('div');
        row.className = ROW_CLASS;
        row.appendChild(createDistributeButton());
        wrapper.parentElement.insertBefore(row, wrapper.nextSibling);
    }

    // -----------------------------------------------------------------------
    // INIT & OBSERVER
    // -----------------------------------------------------------------------
    function init() {
        console.log('[LEA Allowed Goods] Initialisiert v1.0.1');

        let isHandlingMutations = false;
        const observer = new MutationObserver(() => {
            if (isHandlingMutations) return;
            isHandlingMutations = true;
            requestAnimationFrame(() => {
                injectButton();
                isHandlingMutations = false;
            });
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
