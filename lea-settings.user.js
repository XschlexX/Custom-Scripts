// ==UserScript==
// @name         LEA Settings
// @namespace    lea-tools
// @author       DonSanchos
// @version      1.0.14
// @match        https://game.logistics-empire.com/*
// @description  Zentrales Einstellungs-Modal für alle LEA Skripte.
// @run-at       document-idle
// @grant        none
// @require      https://raw.githubusercontent.com/XschlexX/Custom-Scripts/main/lea-shared-helpers.js?v=1.0.27
// @updateURL    https://raw.githubusercontent.com/XschlexX/Custom-Scripts/main/lea-settings.user.js
// @downloadURL  https://raw.githubusercontent.com/XschlexX/Custom-Scripts/main/lea-settings.user.js
// ==/UserScript==

(function () {
    'use strict';

    const SETTINGS_BTN_ID = 'lea-settings-gear-btn';
    const SETTINGS_MODAL_ID = 'lea-settings-modal';

    // =========================================================================
    // INITIALISIERUNG & SANITY CHECKS
    // =========================================================================

    if (typeof LEA_CONFIG === 'undefined' || !LEA_CONFIG.settings) {
        console.error('[LEA Settings] LEA_CONFIG oder Settings nicht geladen. Bitte überprüfen Sie, ob lea-shared-helpers.js korrekt geladen wird.');
        return;
    }

    injectGearButton();

    // =========================================================================
    // ZAHNRAD-BUTTON (oben links)
    // =========================================================================

    /**
     * Erstellt den schwebenden Zahnrad-Button oben links im Spiel.
     */
    function injectGearButton() {
        if (document.getElementById(SETTINGS_BTN_ID)) return;

        const btn = document.createElement('button');
        btn.id = SETTINGS_BTN_ID;
        btn.className = 'lea-settings-gear-btn';
        btn.title = 'LEA Einstellungen öffnen';
        btn.textContent = '⚙️';
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleSettingsModal();
        });

        document.body.appendChild(btn);
    }

    /**
     * Öffnet oder schließt das Settings-Modal per Toggle.
     */
    function toggleSettingsModal() {
        const existing = document.getElementById(SETTINGS_MODAL_ID);
        if (existing) {
            existing.remove();
            return;
        }
        openSettingsModal();
    }

    // =========================================================================
    // SETTINGS MODAL
    // =========================================================================

    /**
     * Erstellt und zeigt das Einstellungs-Modal an.
     */
    function openSettingsModal() {
        const overlay = document.createElement('div');
        overlay.id = SETTINGS_MODAL_ID;
        overlay.className = 'lea-modal-overlay';

        const modal = document.createElement('div');
        modal.className = 'lea-modal';

        // Titel
        const title = document.createElement('h3');
        title.className = 'lea-modal-title';
        title.textContent = '⚙️ LEA Einstellungen';
        modal.appendChild(title);

        // Tab Navigation Container
        const tabsContainer = document.createElement('div');
        tabsContainer.className = 'lea-modal-tabs';

        const tabs = [
            { id: 'general', label: '🏢 Allgemein' },
            { id: 'refill', label: '🚛 Refill & Transport' },
            { id: 'exclusions', label: '🚫 Ausnahmen' }
        ];

        const panels = {};
        const tabBtns = {};

        // Settings-Liste Container
        const list = document.createElement('div');
        list.className = 'lea-modal-list';

        tabs.forEach((tab, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `lea-modal-tab-btn ${idx === 0 ? 'active' : ''}`;
            btn.textContent = tab.label;

            const panel = document.createElement('div');
            panel.className = `lea-modal-tab-panel ${idx === 0 ? 'active' : ''}`;

            btn.addEventListener('click', () => {
                Object.values(tabBtns).forEach(b => b.classList.remove('active'));
                Object.values(panels).forEach(p => p.classList.remove('active'));
                btn.classList.add('active');
                panel.classList.add('active');
            });

            tabBtns[tab.id] = btn;
            panels[tab.id] = panel;
            tabsContainer.appendChild(btn);
            list.appendChild(panel);
        });

        modal.appendChild(tabsContainer);

        const inputs = {};

        // --- TAB 1: Allgemein ---
        // Setting: Fabrik-Prefix
        const prefixRow = createSettingRow({
            icon: '🏢',
            label: 'Fabrik-Prefix',
            type: 'text',
            value: LEA_CONFIG.settings.buildingPrefix,
            placeholder: '(AF)'
        });
        panels.general.appendChild(prefixRow.row);
        inputs.buildingPrefix = prefixRow.input;

        // Setting: Lager-Prefix
        const storagePrefixRow = createSettingRow({
            icon: '📦',
            label: 'Lager-Prefix',
            type: 'text',
            value: LEA_CONFIG.settings.storagePrefix,
            placeholder: '(LS)'
        });
        panels.general.appendChild(storagePrefixRow.row);
        inputs.storagePrefix = storagePrefixRow.input;

        // Setting: LMS-Prefix (Zwischenlager mit limitierten Produkten)
        const limitedPrefixRow = createSettingRow({
            icon: '📦',
            label: 'LMS-Lager-Prefix',
            type: 'text',
            value: LEA_CONFIG.settings.limitedStoragePrefix || '(LMS)',
            placeholder: '(LMS)'
        });
        panels.general.appendChild(limitedPrefixRow.row);
        inputs.limitedStoragePrefix = limitedPrefixRow.input;

        // Setting: Custom-Prefix
        const customPrefixRow = createSettingRow({
            icon: '🏷️',
            label: 'Custom-Prefix',
            type: 'text',
            value: LEA_CONFIG.settings.customFilterPrefix || '',
            placeholder: '(CF)'
        });
        panels.general.appendChild(customPrefixRow.row);
        inputs.customFilterPrefix = customPrefixRow.input;

        // Setting: Custom-Label
        const customLabelRow = createSettingRow({
            icon: '✏️',
            label: 'Custom-Label',
            type: 'text',
            value: LEA_CONFIG.settings.customFilterLabel || '',
            placeholder: 'Custom'
        });
        panels.general.appendChild(customLabelRow.row);
        inputs.customFilterLabel = customLabelRow.input;

        // Setting: Umbenennen-Prefixe (Komma-getrennt)
        const renamePrefixesRow = createSettingRow({
            icon: '🔤',
            label: 'Umbenennen-Prefixe (Komma-getrennt)',
            type: 'text',
            value: LEA_CONFIG.settings.renamePrefixes || '(AF), (LIM), (MS)',
            placeholder: '(AF), (LIM), (MS)'
        });
        panels.general.appendChild(renamePrefixesRow.row);
        inputs.renamePrefixes = renamePrefixesRow.input;

        // --- TAB 2: Refill & Transport ---
        // Setting: Min. freie Kapazität (%)
        const minEmptyRow = createSettingRow({
            icon: '📊',
            label: 'Min. freie Kapazität (%)',
            type: 'number',
            value: LEA_CONFIG.settings.minEmptyPercentage,
            min: 1,
            max: 100,
            placeholder: '30'
        });
        panels.refill.appendChild(minEmptyRow.row);
        inputs.minEmptyPercentage = minEmptyRow.input;

        // Setting: Max. Lieferzeit (Lager-Nachschub)
        const supplyTimeRow = createSettingRow({
            icon: '🚛',
            label: 'Max. Lieferzeit Lager-Nachschub (Min)',
            type: 'number',
            value: LEA_CONFIG.settings.maxSupplyDeliveryTimeMinutes,
            min: 1,
            max: 120,
            placeholder: '15'
        });
        panels.refill.appendChild(supplyTimeRow.row);
        inputs.maxSupplyDeliveryTimeMinutes = supplyTimeRow.input;

        // Setting: Max. Lieferanten-Entfernung (km)
        const maxDistanceRow = createSettingRow({
            icon: '📍',
            label: 'Max. Lieferanten-Entfernung (km)',
            type: 'number',
            value: LEA_CONFIG.settings.maxSupplierDistanceKm || 150,
            min: 1,
            max: 10000,
            placeholder: '150'
        });
        panels.refill.appendChild(maxDistanceRow.row);
        inputs.maxSupplierDistanceKm = maxDistanceRow.input;

        // Setting: Max. Lieferzeit (Aufträge)
        const orderTimeRow = createSettingRow({
            icon: '📦',
            label: 'Max. Lieferzeit Aufträge (Min)',
            type: 'number',
            value: LEA_CONFIG.settings.maxOrderDeliveryTimeMinutes,
            min: 1,
            max: 120,
            placeholder: '15'
        });
        panels.refill.appendChild(orderTimeRow.row);
        inputs.maxOrderDeliveryTimeMinutes = orderTimeRow.input;

        // --- TAB 3: Ausnahmen ---
        // Setting: Upgrade überspringen (Komma-getrennt)
        const excludeRow = createSettingRow({
            icon: '🚫',
            label: 'Upg. überspringen (Komma-getrennt)',
            type: 'text',
            value: LEA_CONFIG.settings.excludeUpgradeNames || '',
            placeholder: 'Fußball, Event'
        });
        panels.exclusions.appendChild(excludeRow.row);
        inputs.excludeUpgradeNames = excludeRow.input;

        // Setting: Aufträge überspringen (Komma-getrennt)
        const excludeOrderRow = createSettingRow({
            icon: '🚫',
            label: 'Auftr. überspringen (Komma-getrennt)',
            type: 'text',
            value: LEA_CONFIG.settings.excludeOrderNames || '',
            placeholder: 'Stadion, Kunde'
        });
        panels.exclusions.appendChild(excludeOrderRow.row);
        inputs.excludeOrderNames = excludeOrderRow.input;

        modal.appendChild(list);

        // Buttons
        const btnContainer = document.createElement('div');
        btnContainer.className = 'lea-modal-btn-container';

        const saveBtn = document.createElement('button');
        saveBtn.className = 'lea-modal-close-btn';
        saveBtn.textContent = '💾 Speichern';
        saveBtn.addEventListener('click', () => {
            saveSettingsFromInputs(inputs);
            overlay.remove();
        });

        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'lea-modal-close-btn lea-modal-cancel-btn';
        cancelBtn.textContent = 'Abbrechen';
        cancelBtn.addEventListener('click', () => {
            overlay.remove();
        });

        btnContainer.appendChild(saveBtn);
        btnContainer.appendChild(cancelBtn);
        modal.appendChild(btnContainer);

        overlay.appendChild(modal);

        // Overlay-Klick schließt Modal
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) overlay.remove();
        });

        document.body.appendChild(overlay);
    }

    // =========================================================================
    // HILFSFUNKTIONEN
    // =========================================================================

    /**
     * Erstellt eine einzelne Settings-Zeile mit Icon, Label und Input-Feld.
     * @param {object} config - Konfiguration der Zeile.
     * @returns {{ row: HTMLElement, input: HTMLInputElement }}
     */
    function createSettingRow({ icon, label, type, value, placeholder, min, max }) {
        const row = document.createElement('div');
        row.className = 'lea-modal-row lea-settings-row';

        const labelSpan = document.createElement('span');
        labelSpan.className = 'lea-modal-label';
        labelSpan.innerHTML = `<span>${icon}</span> <span>${label}</span>`;

        const input = document.createElement('input');
        input.type = type;
        input.value = value;
        input.className = 'lea-settings-input';
        if (placeholder) input.placeholder = placeholder;
        if (min !== undefined) input.min = String(min);
        if (max !== undefined) input.max = String(max);

        row.appendChild(labelSpan);
        row.appendChild(input);

        return { row, input };
    }

    /**
     * Liest die Werte aus den Input-Feldern und speichert sie in LEA_CONFIG.settings.
     * @param {object} inputs - Map von Setting-Key zu Input-Element.
     */
    function saveSettingsFromInputs(inputs) {
        const settings = {
            buildingPrefix: inputs.buildingPrefix.value.trim() || LEA_CONFIG.SETTINGS_DEFAULTS.buildingPrefix,
            storagePrefix: inputs.storagePrefix.value.trim() || LEA_CONFIG.SETTINGS_DEFAULTS.storagePrefix,
            limitedStoragePrefix: inputs.limitedStoragePrefix.value.trim() || '(LMS)',
            customFilterPrefix: inputs.customFilterPrefix.value.trim(),
            customFilterLabel: inputs.customFilterLabel.value.trim() || (LEA_CONFIG.SETTINGS_DEFAULTS && LEA_CONFIG.SETTINGS_DEFAULTS.customFilterLabel) || 'Custom',
            renamePrefixes: inputs.renamePrefixes.value.trim() || '(AF), (LIM), (MS)',
            minEmptyPercentage: parseInt(inputs.minEmptyPercentage.value) || LEA_CONFIG.SETTINGS_DEFAULTS.minEmptyPercentage,
            maxOrderDeliveryTimeMinutes: parseInt(inputs.maxOrderDeliveryTimeMinutes.value) || LEA_CONFIG.SETTINGS_DEFAULTS.maxOrderDeliveryTimeMinutes,
            maxSupplyDeliveryTimeMinutes: parseInt(inputs.maxSupplyDeliveryTimeMinutes.value) || LEA_CONFIG.SETTINGS_DEFAULTS.maxSupplyDeliveryTimeMinutes,
            excludeUpgradeNames: inputs.excludeUpgradeNames.value.trim(),
            excludeOrderNames: inputs.excludeOrderNames.value.trim(),
            maxSupplierDistanceKm: parseInt(inputs.maxSupplierDistanceKm.value) || LEA_CONFIG.SETTINGS_DEFAULTS.maxSupplierDistanceKm
        };

        LEA_CONFIG.saveSettings(settings);
        showToast('✅ Einstellungen gespeichert!');
    }

})();
