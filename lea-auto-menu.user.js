// ==UserScript==
// @name         LEA Auto Menu
// @namespace    lea-tools
// @author       DonSanchos
// @version      1.0.1
// @match        https://game.logistics-empire.com/*
// @description  Fasst die Auto-Funktionen (Storage, Supply, ...) in der Gebäudeübersicht in einem Button mit Untermenü zusammen.
// @run-at       document-idle
// @grant        none
// @require      https://raw.githubusercontent.com/XschlexX/Custom-Scripts/main/lea-shared-helpers.js?v=1.0.27
// @updateURL    https://raw.githubusercontent.com/XschlexX/Custom-Scripts/main/lea-auto-menu.user.js
// @downloadURL  https://raw.githubusercontent.com/XschlexX/Custom-Scripts/main/lea-auto-menu.user.js
// ==/UserScript==

(function () {
    'use strict';

    // -----------------------------------------------------------------------
    // SELEKTOREN & KONSTANTEN
    // -----------------------------------------------------------------------
    const MENU_ID = 'lea-auto-menu';
    const OVERVIEW_SELECTOR = '[data-tutorial-id="filter_by_building_type"]';
    const ANCHOR_SELECTOR = 'button[data-tutorial-id="building-list-item-add"]';
    const DROPDOWN_CLASSES = 'lea-filter-dropdown lea-auto-menu-dropdown p-popover p-component bb-filter-popover rounded-lg border-1 border-content-box-outline bg-container-bg-b bg-(image:--background-gradient-card-info) shadow-(--shadow-generic)';

    let isOpen = false;

    // Platzhalter: Direct-Storage (LMS-Zwischenlager befüllen) (Funktion folgt später)
    LEA_AUTO_MENU.register({
        id: 'lms-storage-refill',
        order: 15,
        icon: '🏬',
        label: 'Direct-Storage',
        title: () => `Alle ${LEA_CONFIG.settings.limitedStoragePrefix || '(LMS)'} Zwischenlager befüllen (noch nicht implementiert)`,
        onClick: () => showToast('Direct-Storage: noch nicht implementiert')
    });

    // -----------------------------------------------------------------------
    // UI
    // -----------------------------------------------------------------------

    function createIconLabel(icon, label) {
        const iconEl = document.createElement('span');
        iconEl.className = 'lea-injected-btn-icon';
        iconEl.textContent = icon;
        const labelEl = document.createElement('span');
        labelEl.className = 'lea-injected-btn-label';
        labelEl.textContent = label;
        return [iconEl, labelEl];
    }

    function createMenuItem(item) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bb-base-button variant--neutral size--md theme--light lea-injected-btn lea-auto-menu-item';
        btn.title = typeof item.title === 'function' ? item.title() : (item.title || '');
        createIconLabel(item.icon, item.label).forEach(el => btn.appendChild(el));

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            isOpen = false;
            refresh();
            item.onClick();
        });
        return btn;
    }

    function createMenu() {
        const runningItem = LEA_AUTO_MENU.items.find(i => i.running);

        const container = document.createElement('div');
        container.id = MENU_ID;
        container.className = 'lea-filter-container';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bb-base-button variant--neutral size--md shape--square theme--light lea-injected-btn';
        btn.title = runningItem ? `${runningItem.label} stoppen` : 'Auto-Funktionen';

        const inner = document.createElement('div');
        inner.className = 'relative flex size-full items-center justify-center lea-injected-btn-inner';
        if (runningItem) {
            btn.classList.add('lea-btn-running');
            inner.textContent = 'STOP';
        } else {
            createIconLabel('⚡', 'Auto').forEach(el => inner.appendChild(el));
        }
        btn.appendChild(inner);

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (runningItem) {
                // Laufenden Vorgang stoppen (der Eintrag-Handler fordert bei laufendem Ablauf den Stopp an)
                runningItem.onClick();
                return;
            }
            isOpen = !isOpen;
            refresh();
        });
        container.appendChild(btn);

        if (isOpen && !runningItem) {
            const dropdown = document.createElement('div');
            dropdown.className = DROPDOWN_CLASSES;
            dropdown.addEventListener('click', (e) => e.stopPropagation());

            const content = document.createElement('div');
            content.className = 'p-popover-content flex flex-col gap-md p-md lea-filter-dropdown-content';
            LEA_AUTO_MENU.items.forEach(item => content.appendChild(createMenuItem(item)));

            dropdown.appendChild(content);
            container.appendChild(dropdown);
        }

        return container;
    }

    /** Stellt sicher, dass das Menü in der Gebäudeübersicht vorhanden ist. */
    function ensureMenu() {
        const existing = document.getElementById(MENU_ID);

        if (!document.querySelector(OVERVIEW_SELECTOR)) {
            if (existing) existing.remove();
            isOpen = false;
            return;
        }
        if (existing) return;

        const anchor = document.querySelector(ANCHOR_SELECTOR);
        if (!anchor) return;
        anchor.parentNode.insertBefore(createMenu(), anchor);
    }

    /** Baut das Menü neu auf (z. B. nach Zustands- oder Einstellungsänderungen). */
    function refresh() {
        const existing = document.getElementById(MENU_ID);
        if (existing) existing.remove();
        ensureMenu();
    }

    // -----------------------------------------------------------------------
    // INIT & OBSERVER
    // -----------------------------------------------------------------------
    function init() {
        console.log('[LEA Auto Menu] Initialisiert v1.0.1');
        ensureMenu();

        let isHandlingMutations = false;
        const observer = new MutationObserver(() => {
            if (isHandlingMutations) return;
            isHandlingMutations = true;
            requestAnimationFrame(() => {
                ensureMenu();
                isHandlingMutations = false;
            });
        });
        observer.observe(document.body, { childList: true, subtree: true });

        // Klick außerhalb schließt das Untermenü
        document.addEventListener('click', () => {
            if (isOpen) {
                isOpen = false;
                refresh();
            }
        });

        document.addEventListener('lea-auto-menu-changed', refresh);
        document.addEventListener('lea-settings-changed', refresh);
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
