// ==UserScript==
// @name         LEA Shared Helpers
// @namespace    lea-tools
// @version      1.0.31
// @description  Gemeinsame Hilfsfunktionen und Konstanten für LEA Assistant Skripte.
// @author       DonSanchos
// @match        https://game.logistics-empire.com/*
// @grant        none
// ==/UserScript==

// =========================================================================
// GETEILTE KONSTANTEN
// =========================================================================
if (typeof window.LEA_CONFIG === 'undefined') {
    window.LEA_CONFIG = {
        INPUT_CONTAINER_SELECTOR: '.bb-label-container[tabindex="0"]',
        ASSISTANT_BTN_SELECTOR: 'button[data-tutorial-id="transport-assistant"]',
        NEXT_STEP_BTN_SELECTOR: 'button[data-tutorial-id="transport-next-step"]',
        FILTER_BAR_SELECTOR: '.bb-filter-and-sort-bar',
        MANAGE_BUILDING_SELECTOR: 'button[data-tutorial-id="manage-building-button"]',
        SETTINGS_BTN_SELECTOR: 'button[data-tutorial-id="factory-line-settings-button"]',
        BACK_BTN_SELECTOR: '.bottom-navigation button[show-divider]',
        DIALOG_SELECTOR: '.bb-dialog',
        ARROW_BTN_SELECTOR: 'img[src*="to_quest_objective"], img[src*="tobuildingpage"]',

        // Assistenten-Buttons (Bilder zur Erkennung)
        IMG_AUTO_SELECT: 'auto_select',
        IMG_CONTINUE: ['in_progress', 'button-continue', 'button_continue'],

        // Handelszentrum-Spezifisches
        ALL_REWARDS_BTN_SELECTOR: 'button.variant--normal img[src*="collect_order"]',
        HANDELSZENTRUM_HEADER_SRC: 'img[src*="page_header_orders-"]'
    };

    // =========================================================================
    // SETTINGS-MANAGEMENT (localStorage-basiert)
    // =========================================================================
    window.LEA_CONFIG.SETTINGS_KEY = 'lea-settings';
    window.LEA_CONFIG.SETTINGS_DEFAULTS = {
        buildingPrefix: '(AF)',
        storagePrefix: '(LS)',
        limitedStoragePrefix: '(LMS)',
        customFilterPrefix: '',
        renamePrefixes: '(AF), (LIM), (MS)',
        minEmptyPercentage: 30,
        maxOrderDeliveryTimeMinutes: 15,
        maxSupplyDeliveryTimeMinutes: 15,
        excludeUpgradeNames: '',
        excludeOrderNames: '',
        maxSupplierDistanceKm: 150
    };

    let cachedSettings = null;

    /**
     * Lädt gespeicherte Einstellungen aus localStorage und merged sie mit den Defaults.
     * Definiert als Getter/Setter mit lokalem Cache, damit Eigenschafts-Zuweisungen (z.B. LEA_CONFIG.settings.x = y)
     * nicht verloren gehen und rückwärtskompatibel mit älteren Skript-Versionen sind.
     */
    Object.defineProperty(window.LEA_CONFIG, 'settings', {
        get: function () {
            if (cachedSettings) return cachedSettings;
            try {
                const stored = localStorage.getItem('lea-settings');
                if (stored) {
                    const parsed = JSON.parse(stored);
                    // Migration für alte maxDeliveryTimeMinutes Einstellung
                    if (parsed.maxDeliveryTimeMinutes !== undefined) {
                        if (parsed.maxOrderDeliveryTimeMinutes === undefined) {
                            parsed.maxOrderDeliveryTimeMinutes = parsed.maxDeliveryTimeMinutes;
                        }
                        if (parsed.maxSupplyDeliveryTimeMinutes === undefined) {
                            parsed.maxSupplyDeliveryTimeMinutes = parsed.maxDeliveryTimeMinutes;
                        }
                        delete parsed.maxDeliveryTimeMinutes;
                    }
                    cachedSettings = { ...window.LEA_CONFIG.SETTINGS_DEFAULTS, ...parsed };
                    return cachedSettings;
                }
            } catch (e) {
                console.warn('[LEA Helpers] Settings konnten nicht geladen werden:', e);
            }
            cachedSettings = { ...window.LEA_CONFIG.SETTINGS_DEFAULTS };
            return cachedSettings;
        },
        set: function (newVal) {
            cachedSettings = newVal;
        },
        configurable: true,
        enumerable: true
    });

    /**
     * Speichert die angegebenen Settings in localStorage und dispatcht ein CustomEvent.
     * Andere Skripte können auf 'lea-settings-changed' lauschen.
     */
    window.LEA_CONFIG.saveSettings = function (settings) {
        try {
            const dataToSave = settings || window.LEA_CONFIG.settings;
            localStorage.setItem('lea-settings', JSON.stringify(dataToSave));
            cachedSettings = dataToSave;
            document.dispatchEvent(new CustomEvent('lea-settings-changed', { detail: { ...dataToSave } }));
            console.log('[LEA Helpers] Settings gespeichert:', dataToSave);
        } catch (e) {
            console.error('[LEA Helpers] Settings konnten nicht gespeichert werden:', e);
        }
    };

    // Event-Listener zur Synchronisation des lokalen Caches bei Einstellungsänderungen
    document.addEventListener('lea-settings-changed', (e) => {
        if (e.detail) {
            cachedSettings = e.detail;
        }
    });
}

var LEA_CONFIG = window.LEA_CONFIG;

// =========================================================================
// AUTO-MENÜ REGISTRY
// Skripte melden ihre Automatisierung hier an, lea-auto-menu.user.js rendert das Menü.
// item: { id, icon, label, title (String|Funktion), onClick, order }
// =========================================================================
if (!window.LEA_AUTO_MENU) {
    window.LEA_AUTO_MENU = {
        items: [],
        register(item) {
            const entry = { order: 100, running: false, ...item };
            const idx = this.items.findIndex(i => i.id === entry.id);
            if (idx >= 0) {
                entry.running = this.items[idx].running;
                this.items[idx] = entry;
            } else {
                this.items.push(entry);
            }
            this.items.sort((a, b) => a.order - b.order);
            this.notify();
        },
        setRunning(id, running) {
            const item = this.items.find(i => i.id === id);
            if (!item || item.running === running) return;
            item.running = running;
            this.notify();
        },
        notify() {
            document.dispatchEvent(new CustomEvent('lea-auto-menu-changed'));
        }
    };
}
var LEA_AUTO_MENU = window.LEA_AUTO_MENU;

// =========================================================================
// GEMEINSAME HILFSFUNKTIONEN
// =========================================================================

// Basis Wartefunktion
function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Führt fn aus, sobald das DOM bereit ist (sofort, falls es das schon ist)
function onReady(fn) {
    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', fn);
    } else {
        fn();
    }
}

// Beobachtet DOM-Änderungen und ruft callback gebündelt pro Frame auf (requestAnimationFrame-Gate)
function observeDom(callback, options = { childList: true, subtree: true }) {
    let pending = false;
    const observer = new MutationObserver(() => {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
            try {
                callback();
            } finally {
                pending = false;
            }
        });
    });
    observer.observe(document.body, options);
    return observer;
}

// Findet einen Button anhand seines Textes. exact=true vergleicht den getrimmten Text, sonst "enthält".
function findButtonByText(text, root = document, exact = false) {
    return Array.from(root.querySelectorAll('button')).find(b =>
        exact ? b.textContent.trim() === text : b.textContent.includes(text)
    ) || null;
}

// Bestätigt eine Eingabe (change + blur) auf dem aktiven Element und optional einem Container
function commitInput(element = null) {
    const targets = [document.activeElement, element].filter(el => el && typeof el.blur === 'function');
    targets.forEach(el => {
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
        el.blur();
    });
}

// Liefert den Zurück-Button der unteren Navigation
function getBackButton() {
    return document.querySelector('.bottom-navigation button[show-divider]') ||
        document.querySelector('.bottom-navigation button:first-child');
}

// Wartet auf das Erscheinen eines Elements im DOM. Optional mit Abbruchbedingung (z.B. stopRequested)
async function waitForElementToAppear(selector, timeoutMs = 3000, checkCancel = null) {
    const startTime = Date.now();
    while (!document.querySelector(selector)) {
        if (checkCancel && checkCancel()) throw new Error('STOP');
        if (Date.now() - startTime > timeoutMs) return false;
        await new Promise(r => setTimeout(r, 50));
    }
    return true;
}

// Wartet auf das Verschwinden eines Elements aus dem DOM. Optional mit Abbruchbedingung.
async function waitForElementToDisappear(selector, timeoutMs = 3000, checkCancel = null) {
    const startTime = Date.now();
    while (document.querySelector(selector)) {
        if (checkCancel && checkCancel()) throw new Error('STOP');
        if (Date.now() - startTime > timeoutMs) {
            console.warn(`[LEA Helpers] Timeout: Element ${selector} ist nicht verschwunden.`);
            break;
        }
        await new Promise(r => setTimeout(r, 50));
    }
}

// Simuliert MouseEvents zum Klicken auf ein Element
function simulateClick(element) {
    if (!element) return;
    ['mousedown', 'mouseup', 'click'].forEach(eventType => {
        element.dispatchEvent(new MouseEvent(eventType, {
            bubbles: true,
            cancelable: true,
            view: window
        }));
    });
}

// Wandelt einen Zeitstring (z. B. "1h 15m 30s") in Sekunden um
function parseTimeToSeconds(timeStr) {
    let totalSeconds = 0;
    timeStr.trim().split(' ').forEach(part => {
        const value = parseInt(part);
        if (isNaN(value)) return;
        if (part.includes('h')) totalSeconds += value * 3600;
        else if (part.includes('m')) totalSeconds += value * 60;
        else if (part.includes('s')) totalSeconds += value;
    });
    return totalSeconds;
}

// Liest die benötigte Lieferzeit aus dem DOM
function getDeliveryTimeSeconds() {
    const match = (document.body.textContent || '').match(/Zeit ben[öo]tigt\s+((?:\d+\s*[hms]\s*){1,3})/i);
    if (match && match[1]) {
        return { seconds: parseTimeToSeconds(match[1]), timeString: match[1].trim() };
    }
    return null;
}

// Zeigt eine temporäre Toast-Benachrichtigung an
function showToast(msg, toastId = 'lea-toast', duration = 2000) {
    const existing = document.getElementById(toastId);
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = toastId;
    toast.className = 'lea-toast';
    toast.textContent = msg;

    document.body.appendChild(toast);

    setTimeout(() => {
        const el = document.getElementById(toastId);
        if (el) {
            el.style.opacity = '0';
            setTimeout(() => {
                if (document.getElementById(toastId) === el) el.remove();
            }, 300);
        }
    }, duration);
}

// Formatiert Textmengen (z.B. "1.5K", "3M", "4.000") in Ganzzahlen
function parseAmount(str) {
    if (str === null || str === undefined) return 0;
    if (typeof str === 'number') return Math.floor(str);
    str = String(str).toUpperCase().trim();
    if (!str) return 0;

    let multiplier = 1;
    if (str.endsWith('K')) {
        multiplier = 1000;
        str = str.slice(0, -1);
    } else if (str.endsWith('M')) {
        multiplier = 1000000;
        str = str.slice(0, -1);
    } else if (str.endsWith('B')) {
        multiplier = 1000000000;
        str = str.slice(0, -1);
    }

    const match = str.match(/[\d.,]+/);
    if (!match) return 0;
    let numStr = match[0];

    if (multiplier !== 1) {
        // Bei K/M/B ist Komma oder Punkt der Dezimaltrenner (z.B. 3,8K oder 3.8K -> 3.8)
        numStr = numStr.replace(',', '.');
    } else {
        // Ohne K/M/B: Tausendertrennzeichen im deutschen Format behandeln
        if (numStr.includes('.') && numStr.includes(',')) {
            // z.B. "1.234,56" -> Punkte entfernen, Komma zu Punkt
            numStr = numStr.replace(/\./g, '').replace(',', '.');
        } else if (numStr.includes('.')) {
            // Tausendertrennzeichen ohne K/M (z.B. "4.000", "12.500", "1.500.000")
            numStr = numStr.replace(/\./g, '');
        } else if (numStr.includes(',')) {
            // Dezimaltrenner z.B. "4,5"
            numStr = numStr.replace(',', '.');
        }
    }

    const num = parseFloat(numStr);
    return isNaN(num) ? 0 : Math.floor(num * multiplier);
}

// Sichere JSON-Stringifizierung zur Vermeidung von Zirkulär- und Proxy-Fehlern
function safeInspect(obj, maxDepth = 2) {
    const visited = new WeakSet();
    function helper(val, depth) {
        if (val === null || val === undefined) return String(val);
        if (typeof val === 'function') return '[Fn]';
        if (typeof val !== 'object') return val;
        if (val instanceof HTMLElement) return `[HTML: ${val.tagName}.${val.className}]`;
        if (visited.has(val)) return '[Circular]';
        if (depth <= 0) return '[Object]';
        visited.add(val);

        try {
            if (Array.isArray(val)) {
                return val.slice(0, 10).map(v => helper(v, depth - 1));
            }
            const res = {};
            const keys = [...new Set([...Object.keys(val), ...Object.getOwnPropertyNames(val)])];
            for (const k of keys.slice(0, 20)) {
                if (k.startsWith('_') || k === 'parent' || k === 'vnode' || k === 'el') continue;
                try {
                    res[k] = helper(val[k], depth - 1);
                } catch (e) {
                    res[k] = '[Err]';
                }
            }
            return res;
        } catch (e) {
            return '[Uninspectable]';
        }
    }
    try {
        return JSON.stringify(helper(obj, maxDepth));
    } catch (e) {
        return '[Stringify Failed]';
    }
}

// Hilfsfunktion: Ermittelt die Vue 3 Component Instance eines Elements oder seiner übergeordneten DOM-Knoten
function getVueInstance(el) {
    if (!el) return null;
    let curr = el;
    for (let depth = 0; depth < 8 && curr; depth++) {
        if (curr.__vueParentComponent) return curr.__vueParentComponent;
        if (curr.__vnode?.component) return curr.__vnode.component;
        if (curr._vnode?.component) return curr._vnode.component;
        if (curr.__vue_app__) return curr.__vue_app__;

        try {
            const propNames = Object.getOwnPropertyNames(curr);
            for (const k of propNames) {
                if (k.startsWith('__v') || k.startsWith('_v')) {
                    const val = curr[k];
                    if (!val) continue;
                    if (val.component) return val.component;
                    if (val.props || val.setupState || val.ctx) return val;
                }
            }
        } catch (e) {}
        curr = curr.parentElement;
    }
    return null;
}

// Ermittelt die ID des aktuell geöffneten Gebäudelagers (ownerId)
function getCurrentBuildingStorageId(el) {
    try {
        let vm = getVueInstance(el || document.querySelector('[data-tutorial-id="transport-requested-resources"]') || document.body);
        for (let depth = 0; depth < 10 && vm; depth++) {
            const s = vm.setupState;
            if (s) {
                const bId = s.buildingId || s.buildingStorageId || s.storageId || s.building?.id || s.building?.storageId || s.buildingStorage?.id || s.building?.buildingStorageId;
                if (bId !== undefined && bId !== null) return String(bId);
            }
            const p = vm.props;
            if (p) {
                const bId = p.buildingId || p.buildingStorageId || p.storageId || p.building?.id || p.building?.storageId || p.buildingStorage?.id;
                if (bId !== undefined && bId !== null) return String(bId);
            }
            vm = vm.parent;
        }

        const appEl = document.querySelector('#app') || document.querySelector('[data-v-app]') || document.body;
        const pinia = appEl?.__vue_app__?.config?.globalProperties?.$pinia;
        if (pinia && pinia._s) {
            const uiState = pinia._s.get('uiState')?.$state;
            if (uiState) {
                const bId = uiState.selectedBuildingId || uiState.buildingId || uiState.currentBuildingId;
                if (bId !== undefined && bId !== null) return String(bId);
            }
        }
    } catch (e) {}
    return null;
}

// Liest exakte ungerundete Waren-Bestände aus dem Pinia ORM Storage (ormStorageElement) des AKTUELLEN Gebäudes
function getExactResourceAmountFromOrm(roundedAmount, element = null) {
    if (roundedAmount === null || roundedAmount === undefined || isNaN(roundedAmount)) return null;
    try {
        const appEl = document.querySelector('#app') || document.querySelector('[data-v-app]') || document.body;
        const pinia = appEl?.__vue_app__?.config?.globalProperties?.$pinia;
        if (!pinia || !pinia._s) return null;

        const storageElements = pinia._s.get('ormStorageElement')?.$state?.data;
        if (!storageElements) return null;

        const currentOwnerId = getCurrentBuildingStorageId(element);
        let bestMatch = null;
        let minDiff = Infinity;

        for (const [id, item] of Object.entries(storageElements)) {
            if (item.ownerType === 'ormBuildingStorage') {
                // Wenn wir die ownerId des geöffneten Gebäudes ermitteln konnten, filtriere strikt nach diesem Gebäude!
                if (currentOwnerId && String(item.ownerId) !== String(currentOwnerId)) {
                    continue;
                }

                const amount = Number(item.amount);
                const diff = Math.abs(amount - roundedAmount);

                // Wenn der ORM-Betrag nahe an der gerundeten Zahl aus der UI liegt (z.B. 4911 vs 4900 -> diff=11)
                if (diff < minDiff && diff < 300) {
                    minDiff = diff;
                    bestMatch = amount;
                }
            }
        }

        if (bestMatch !== null) {
            return bestMatch;
        }
    } catch (e) {
        console.warn('[LEA Helpers] Fehler bei getExactResourceAmountFromOrm:', e);
    }
    return null;
}

// Liest den Zahlenwert aus einem number-flow-vue Element aus (mit exaktem ORM Fallback)
function getNumberFromFlow(element, resourceName = null) {
    if (!element) return 0;

    // 1. Liefere gerundeten Basistempo-Wert aus aria-label oder Shadow DOM
    let rawAmount = 0;

    const ariaLabel = element.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim() !== '') {
        rawAmount = parseAmount(ariaLabel);
    } else {
        const shadowRoot = element.shadowRoot;
        if (shadowRoot) {
            const intDigits = shadowRoot.querySelectorAll('[part~="integer-digit"]');
            let intStr = '';
            intDigits.forEach(d => {
                const m = (d.getAttribute('style') || '').match(/--current:\s*(\d+)/);
                if (m) intStr += m[1];
            });

            if (intStr) {
                const fracDigits = shadowRoot.querySelectorAll('[part~="fraction-digit"]');
                let fracStr = '';
                fracDigits.forEach(d => {
                    const m = (d.getAttribute('style') || '').match(/--current:\s*(\d+)/);
                    if (m) fracStr += m[1];
                });

                const suffixEl = shadowRoot.querySelector('[part~="suffix"]');
                const suffix = suffixEl ? suffixEl.textContent.trim() : '';
                const numStr = fracStr ? `${intStr}.${fracStr}${suffix}` : `${intStr}${suffix}`;
                rawAmount = parseAmount(numStr);
            }
        }
    }

    // 2. Suche den exakten ungerundeten Datenbank-Wert aus Pinia ORM (ormStorageElement) des AKTUELLEN Gebäudes
    if (rawAmount > 0) {
        const exact = getExactResourceAmountFromOrm(rawAmount, element);
        if (exact !== null) {
            console.log(`[LEA Helpers] ORM Exakter Bestand für ${resourceName || 'Ware'}: ${exact} (gerundet war ${rawAmount})`);
            return exact;
        }
    }

    return rawAmount;
}


// Simuliert die Texteingabe in ein Custom Vue-Eingabefeld (div mit tabindex="0")
async function simulateTyping(element, text) {
    if (!element) return;

    element.focus();
    await wait(50);

    const str = text.toString();

    document.execCommand('selectAll', false, null);
    const inserted = document.execCommand('insertText', false, str);

    if (!inserted) {
        const targets = [element, document];
        for (let i = 0; i < 6; i++) {
            targets.forEach(t => {
                t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', code: 'Backspace', keyCode: 8, which: 8, bubbles: true, cancelable: true }));
                t.dispatchEvent(new KeyboardEvent('keyup', { key: 'Backspace', code: 'Backspace', keyCode: 8, which: 8, bubbles: true, cancelable: true }));
            });
        }
        for (const char of str) {
            const keyCode = char.charCodeAt(0);
            targets.forEach(t => {
                t.dispatchEvent(new KeyboardEvent('keydown', { key: char, code: 'Digit' + char, keyCode, which: keyCode, bubbles: true, cancelable: true }));
                t.dispatchEvent(new KeyboardEvent('keypress', { key: char, code: 'Digit' + char, keyCode, which: keyCode, charCode: keyCode, bubbles: true, cancelable: true }));
                t.dispatchEvent(new KeyboardEvent('keyup', { key: char, code: 'Digit' + char, keyCode, which: keyCode, bubbles: true, cancelable: true }));
            });
        }
    }

    [element, document].forEach(t => {
        t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
        t.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    });
    await wait(30);
}

// Zeigt (running=true) oder entfernt (running=false) den schwebenden Stop-Button.
// onStop wird beim Klick aufgerufen; der Button wechselt danach auf "Stoppt...".
function updateFloatingStopButton(id, running, label, onStop) {
    let btn = document.getElementById(id);

    if (!running) {
        if (btn) btn.remove();
        return;
    }
    if (btn) return;

    btn = document.createElement('button');
    btn.id = id;
    btn.className = 'lea-floating-stop-btn';
    btn.textContent = label;

    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        showToast('Ablauf wird abgebrochen...');
        onStop();
        btn.textContent = 'Stoppt...';
        btn.classList.add('lea-btn-disabled');
    });

    document.body.appendChild(btn);
}

/**
 * Zeigt das Statistik-Modal am Ende eines Refill-Durchlaufs an.
 * @param {object} stats - { total, refilled, alreadyFull, skippedTime, skippedTimeNames, failed }
 * @param {object} [options]
 * @param {string} [options.title] - Titel des Modals.
 * @param {string} [options.totalLabel] - Beschriftung für "Gesamt geprüft".
 * @param {string} [options.fullLabel] - Beschriftung für "Bereits voll / kein Bedarf".
 * @param {string} [options.skippedHeading] - Überschrift der Liste übersprungener Einträge.
 */
function showRefillReportModal(stats, options = {}) {
    const {
        title: titleText = '🔄 Refill Report',
        totalLabel = 'Gesamt geprüfte Gebäude',
        fullLabel = 'Bereits voll / kein Bedarf',
        skippedHeading = 'Übersprungene Gebäude (Zeit zu lang):'
    } = options;
    // Altes Modal entfernen falls vorhanden
    const existing = document.getElementById('lea-refill-report-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'lea-refill-report-modal';
    overlay.className = 'lea-modal-overlay';

    const modal = document.createElement('div');
    modal.className = 'lea-modal';

    const title = document.createElement('h3');
    title.className = 'lea-modal-title';
    title.textContent = titleText;
    modal.appendChild(title);

    const list = document.createElement('div');
    list.className = 'lea-modal-list';

    const items = [
        { label: totalLabel, value: stats.total, color: '#f7fafc', icon: '🏢' },
        { label: 'Erfolgreich aufgefüllt', value: stats.refilled, color: '#4ade80', icon: '✅' },
        { label: fullLabel, value: stats.alreadyFull, color: '#94a3b8', icon: '⚪' },
        { label: 'Übersprungen (Zeit zu lang)', value: stats.skippedTime, color: '#fbbf24', icon: '⏳' }
    ];

    if (stats.failed > 0) {
        items.push({ label: 'Fehlerhaft / Ladefehler', value: stats.failed, color: '#f87171', icon: '⚠️' });
    }

    items.forEach(item => {
        const row = document.createElement('div');
        row.className = 'lea-modal-row';

        const labelSpan = document.createElement('span');
        labelSpan.className = 'lea-modal-label';
        labelSpan.innerHTML = `<span>${item.icon}</span> <span>${item.label}</span>`;

        const valSpan = document.createElement('span');
        valSpan.className = 'lea-modal-value';
        valSpan.style.color = item.color;
        valSpan.textContent = item.value;

        row.appendChild(labelSpan);
        row.appendChild(valSpan);
        list.appendChild(row);
    });

    if (stats.skippedTimeNames && stats.skippedTimeNames.length > 0) {
        const separator = document.createElement('div');
        separator.style.margin = '12px 0 8px 0';
        separator.style.borderTop = '1px dashed #4b5563';
        list.appendChild(separator);

        const detailsTitle = document.createElement('div');
        detailsTitle.style.fontSize = '0.875rem';
        detailsTitle.style.fontWeight = 'bold';
        detailsTitle.style.color = '#fbbf24';
        detailsTitle.style.marginBottom = '6px';
        detailsTitle.textContent = `⏳ ${skippedHeading}`;
        list.appendChild(detailsTitle);

        stats.skippedTimeNames.forEach(name => {
            const row = document.createElement('div');
            row.className = 'lea-modal-row';
            row.style.paddingLeft = '12px';
            row.style.fontSize = '0.85rem';
            row.style.color = '#d1d5db';
            row.style.justifyContent = 'flex-start';
            
            const bullet = document.createElement('span');
            bullet.textContent = '• ' + name;
            
            row.appendChild(bullet);
            list.appendChild(row);
        });
    }

    modal.appendChild(list);

    const btnContainer = document.createElement('div');
    btnContainer.className = 'lea-modal-btn-container';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'lea-modal-close-btn';
    closeBtn.textContent = 'Schließen';
    closeBtn.addEventListener('click', () => {
        overlay.remove();
    });

    btnContainer.appendChild(closeBtn);
    modal.appendChild(btnContainer);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
}

// Klickt auf den Zurück-Button, um zur vorherigen Ansicht zu gelangen
async function goBack() {
    const backBtn = getBackButton() ||
        document.querySelector('button.variant--neutral img[src*="arrow-back"]')?.closest('button');
    if (backBtn) {
        console.log('[LEA Helpers] Klicke Zurück-Button...');
        simulateClick(backBtn);
        await wait(600);
        return true;
    }
    console.warn('[LEA Helpers] Zurück-Button nicht gefunden!');
    return false;
}

// Navigiert schrittweise zurück zur Gebäudeübersicht, indem wiederholt der Zurück-Button geklickt wird
async function navigateBackToBuildingOverview(maxSteps = 6) {
    console.log('[LEA Helpers] Navigiere zurück zur Gebäudeübersicht...');

    for (let i = 0; i < maxSteps; i++) {
        if (document.querySelector('[data-tutorial-id="filter_by_building_type"]')) {
            console.log('[LEA Helpers] Gebäudeübersicht erreicht.');
            return true;
        }

        const backClicked = await goBack();
        if (!backClicked) {
            console.warn('[LEA Helpers] Kein Zurück-Button gefunden, Abbruch der Navigation.');
            return false;
        }
    }

    const arrived = !!document.querySelector('[data-tutorial-id="filter_by_building_type"]');
    if (!arrived) {
        console.warn('[LEA Helpers] Gebäudeübersicht nach maxSteps nicht erreicht!');
    }
    return arrived;
}

// Startet eine Suche nach dem angegebenen Begriff über das Suchfeld im Spiel
async function triggerSearch(term) {
    console.log(`[LEA Helpers] Starte Suche nach: ${term}`);

    let searchInput = document.querySelector('input[placeholder*="Suche"], input[placeholder*="Name"], .bb-filter-and-sort-bar input');

    if (!searchInput) {
        const searchBtn = document.querySelector('[data-tutorial-id="filter_by_search"]');
        if (searchBtn) {
            simulateClick(searchBtn);
            await waitForElementToAppear('input', 1500);
            searchInput = document.querySelector('input');
        }
    }

    if (searchInput) {
        if (searchInput.value.trim().toUpperCase() === term.toUpperCase()) {
            return true;
        }

        searchInput.focus();
        searchInput.value = term;

        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
        searchInput.dispatchEvent(new Event('change', { bubbles: true }));
        searchInput.blur();

        await wait(400); // Erhöhtes Warten für reibungsloses Filtern
        return true;
    }

    console.warn('[LEA Helpers] Suchfeld konnte nicht geöffnet werden.');
    return false;
}

// Setzt die Suche zurück, indem der Löschen-Button (rotes Kreuz) angeklickt wird
async function clearSearch() {
    console.log('[LEA Helpers] Setze Suchfilter zurück...');
    
    await navigateBackToBuildingOverview();
    await wait(200);

    const searchBtn = document.querySelector('[data-tutorial-id="filter_by_search"]');
    if (searchBtn) {
        const isActive = searchBtn.getAttribute('active') === 'true';
        if (isActive) {
            simulateClick(searchBtn);
            console.log('[LEA Helpers] Suchfilter erfolgreich zurückgesetzt.');
            await wait(400); // Warten, bis die Liste aktualisiert wird
            return true;
        } else {
            console.log('[LEA Helpers] Keine aktive Suche zum Zurücksetzen gefunden.');
        }
    } else {
        console.warn('[LEA Helpers] Suchfilter-Löschen-Button nicht gefunden.');
    }
    return false;
}

// Liest alle sichtbaren Gebäudekarten aus dem Virtual-Scroll-DOM aus, die das angegebene Präfix im Namen tragen
function getIndexedCards(prefix) {
    if (!prefix) return [];
    return Array.from(document.querySelectorAll('[data-index]'))
        .map(el => ({
            index: parseInt(el.getAttribute('data-index'), 10),
            card: el.querySelector('[class*="building-card"]')
        }))
        .filter(item =>
            !isNaN(item.index) &&
            item.card !== null &&
            item.card.textContent.toUpperCase().includes(prefix.toUpperCase())
        )
        .sort((a, b) => a.index - b.index);
}

// Wartet darauf, dass eine Gebäudekarte mit einem höheren Index als dem zuletzt verarbeiteten sichtbar wird
async function waitForNextCard(lastProcessedIndex, prefix) {
    let indexedCards = [];
    const startLoadTime = Date.now();
    while (Date.now() - startLoadTime < 4000) {
        indexedCards = getIndexedCards(prefix);
        const hasNext = indexedCards.some(item => item.index > lastProcessedIndex);
        if (hasNext) break;
        await wait(100);
    }
    return indexedCards.find(item => item.index > lastProcessedIndex) || null;
}

// Parst Füllstandszahlen aus Lager-Kacheln (z.B. "366", "4.000" oder "40K")
function parseLocalStorageNumber(str) {
    if (!str) return 0;
    str = str.trim().toLowerCase();

    let multiplier = 1;
    if (str.endsWith('k')) {
        multiplier = 1000;
        str = str.slice(0, -1);
    }

    if (multiplier > 1) {
        str = str.replace(/,/g, '.');
    } else {
        str = str.replace(/\./g, '').replace(/,/g, '.');
    }

    return (parseFloat(str) || 0) * multiplier;
}

// Prüft anhand der Lager-Kachel ("568/40K Frei" oder "Lager voll"), ob mindestens
// minEmptyPercentage Prozent frei sind. Ohne erkennbares Label wird true geliefert (zur Sicherheit betreten).
function isStorageEmptyEnough(card, minEmptyPercentage) {
    if (!card) return false;

    // 1. Leaf-Element mit dem Status-Label suchen
    const leafElements = Array.from(card.querySelectorAll('*')).filter(el => el.children.length === 0);
    const storageLabel = leafElements.find(el => {
        const t = el.textContent.trim().toLowerCase();
        return t.includes('lager voll') || t.includes('/');
    });

    // 2. Label-Text isolieren (Fallback: alle Leaf-Texte zusammenfügen)
    const labelText = storageLabel
        ? storageLabel.textContent.replace(/\s+/g, ' ').trim()
        : leafElements.map(el => el.textContent.trim()).filter(Boolean).join(' ');

    const lowerText = labelText.toLowerCase();

    // 3. Explizit "Lager voll"
    if (lowerText.includes('lager voll')) {
        console.log(`[LEA] Kachel ("${labelText.substring(0, 35)}..."): Lager ist voll (0% frei). Überspringe.`);
        return false;
    }

    // 4. Zahlenpaar "X / Y" auswerten
    const match = labelText.match(/([\d.,]+[kK]?)\s*\/\s*([\d.,]+[kK]?)/);
    if (match) {
        const val1 = parseLocalStorageNumber(match[1]);
        const val2 = parseLocalStorageNumber(match[2]);

        if (val2 > 0) {
            let freeAmount = val1;
            const totalCapacity = val2;

            // Falls die erste Zahl die belegte Menge darstellt (z.B. 39.736 / 40.000 belegt)
            if (val1 > totalCapacity / 2 && !lowerText.includes('frei')) {
                freeAmount = Math.max(0, totalCapacity - val1);
            }

            const freePercentage = (freeAmount / totalCapacity) * 100;
            const matchesMinLimit = freePercentage >= minEmptyPercentage;
            console.log(`[LEA] Kachel: Frei ${freeAmount}/${totalCapacity} (${freePercentage.toFixed(1)}%). Benötigt: ${minEmptyPercentage}% -> ${matchesMinLimit ? 'Befüllen!' : 'Überspringen'}`);
            return matchesMinLimit;
        }
    }

    console.log(`[LEA] Kein eindeutiges Lager-Statuslabel auf Kachel erkannt ("${labelText.substring(0, 50)}"). Betrete zur Sicherheit.`);
    return true;
}

// Ermittelt den Namen des Gebäudes aus einer Gebäudekarte (Kachel)
function getBuildingName(card, prefix) {
    if (!card) return 'Unbekannt';
    
    const elements = Array.from(card.querySelectorAll('div, span, p'));
    for (const el of elements) {
        const text = el.textContent.trim();
        if (text.toUpperCase().includes(prefix.toUpperCase()) && el.children.length === 0) {
            return text.split('\n')[0].trim();
        }
    }
    
    for (const el of elements) {
        const text = el.textContent.trim();
        if (text.toUpperCase().includes(prefix.toUpperCase())) {
            return text.split('\n')[0].trim();
        }
    }
    
    return card.textContent.trim().split('\n')[0].trim().substring(0, 35);
}

// Schaltet einen Suchfilter um: Wenn das Suchfeld bereits genau das Präfix enthält,
// wird die Suche gelöscht. Andernfalls wird die Suche mit dem Präfix gestartet.
async function toggleSearchFilter(prefix) {
    const SEARCH_INPUT_SELECTOR = 'input[placeholder*="Suche"], input[placeholder*="Name"], .bb-filter-and-sort-bar input';
    let searchInput = document.querySelector(SEARCH_INPUT_SELECTOR);

    // Falls die Suche nicht offen ist, öffnen wir sie zuerst
    if (!searchInput) {
        const searchBtn = document.querySelector('[data-tutorial-id="filter_by_search"]');
        if (searchBtn) {
            simulateClick(searchBtn);
            await waitForElementToAppear('input', 1500);
            searchInput = document.querySelector('input');
        }
    }

    if (searchInput) {
        const currentVal = searchInput.value.trim();

        if (currentVal.toUpperCase() === prefix.toUpperCase()) {
            // Wenn die Suche aktiv ist, löschen wir sie
            // Wir suchen nach dem 'x'-Lösch-Button im/am Suchfeld
            const closeBtn = searchInput.parentElement?.querySelector('button, img[src*="close"], img[src*="cancel"], .icon-close');
            if (closeBtn) {
                simulateClick(closeBtn);
            } else {
                // Fallback: Wert leeren, Events auslösen und Suchfeld durch Klick schließen
                searchInput.focus();
                searchInput.value = '';
                searchInput.dispatchEvent(new Event('input', { bubbles: true }));
                searchInput.dispatchEvent(new Event('change', { bubbles: true }));
                searchInput.blur();

                const searchBtn = document.querySelector('[data-tutorial-id="filter_by_search"]');
                if (searchBtn) simulateClick(searchBtn);
            }

            // Suchzeile ausblenden: Falls sie noch offen ist, das rote X (Such-Button) anklicken
            await wait(100);
            if (document.querySelector(SEARCH_INPUT_SELECTOR)) {
                const closeSearchBtn = document.querySelector('[data-tutorial-id="filter_by_search"]');
                if (closeSearchBtn) {
                    simulateClick(closeSearchBtn);
                    await waitForElementToDisappear(SEARCH_INPUT_SELECTOR, 1500);
                }
            }
        } else {
            // Wenn die Suche nicht aktiv ist, setzen wir das Präfix
            searchInput.focus();
            searchInput.value = prefix;
            searchInput.dispatchEvent(new Event('input', { bubbles: true }));
            searchInput.dispatchEvent(new Event('change', { bubbles: true }));
            searchInput.blur();
        }
        await wait(400); // Warten auf Liste-Update
    }
}

