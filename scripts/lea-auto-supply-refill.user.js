// ==UserScript==
// @name         LEA Auto Supply Refill
// @namespace    lea-tools
// @author       DonSanchos
// @version      1.3.0
// @match        https://game.logistics-empire.com/*
// @description  Automatisiert das Auffüllen von Rohstofflagern: Supply (Fabriken mit (AF) Präfix) und Direct-Storage (Zwischenlager mit (LMS) Präfix).
// @run-at       document-idle
// @grant        none
// @require      https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-shared-helpers.js?v=1.0.30
// @updateURL    https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-auto-supply-refill.user.js
// @downloadURL  https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/lea-auto-supply-refill.user.js
// ==/UserScript==

(function () {
    'use strict';

    // =========================================================================
    // KONFIGURATION & ZUSTANDS-VARIABLEN
    // =========================================================================
    // Refill-Jobs: gleicher Ablauf, nur mit unterschiedlichem Prefix aus den Einstellungen
    const REFILL_JOBS = [
        {
            id: 'direct-storage-refill',
            order: 15,
            icon: '🏬',
            label: 'Direct-Storage',
            checkStorageFill: true, // Kachel zeigt Lagerfüllstand -> vor dem Betreten prüfen
            getPrefix: () => LEA_CONFIG.settings.limitedStoragePrefix || '(LMS)',
            getTitle: (prefix) => `Automatischen Nachschub für alle ${prefix} Zwischenlager starten`
        },
        {
            id: 'supply-refill',
            order: 20,
            icon: '🏭',
            label: 'Supply',
            getPrefix: () => LEA_CONFIG.settings.buildingPrefix || '(AF)',
            getTitle: (prefix) => `Automatischen Rohstoff-Nachschub für alle ${prefix} Gebäude starten`
        }
    ];
    const FLOATING_STOP_BTN_ID = 'lea-supply-floating-stop-btn';

    let isAutoRunning = false;
    let stopRequested = false;

    // =========================================================================
    // INITIALISIERUNG & ENTRY POINT
    // =========================================================================

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    /**
     * Initialisiert das Userscript und meldet die Funktion im LEA Auto-Menü an.
     */
    function init() {
        console.log('[LEA Auto Supply Refill] Initialisiert (Auto-Menü: Supply, Direct-Storage)');
        REFILL_JOBS.forEach(job => {
            LEA_AUTO_MENU.register({
                id: job.id,
                order: job.order,
                icon: job.icon,
                label: job.label,
                title: () => job.getTitle(job.getPrefix()),
                onClick: () => handleMenuClick(job)
            });
        });
    }

    // =========================================================================
    // MENÜ-EINTRAG & UI CONTROL
    // =========================================================================

    /**
     * Klick auf einen Menü-Eintrag: startet den Ablauf bzw. fordert den Stopp an, falls er läuft.
     * @param {object} job - Der angeklickte Refill-Job (siehe REFILL_JOBS).
     */
    function handleMenuClick(job) {
        if (isAutoRunning) {
            stopRequested = true;
        } else {
            executeAutoRefill(job);
        }
    }

    /**
     * Aktualisiert den Laufzustand im Auto-Menü und den Floating-Stop-Button.
     * @param {boolean} running - Ob der Prozess aktuell läuft.
     * @param {object} job - Der laufende Refill-Job.
     */
    function updateStartButtonState(running, job) {
        LEA_AUTO_MENU.setRunning(job.id, running);
        updateFloatingStopButton(running, job);
    }

    /**
     * Erstellt oder entfernt den schwebenden Stop-Button.
     * @param {boolean} running - Ob der Prozess aktuell läuft.
     * @param {object} job - Der laufende Refill-Job.
     */
    function updateFloatingStopButton(running, job) {
        let btn = document.getElementById(FLOATING_STOP_BTN_ID);

        if (!running) {
            if (btn) btn.remove();
            return;
        }

        if (!btn) {
            btn = document.createElement('button');
            btn.id = FLOATING_STOP_BTN_ID;
            btn.className = 'lea-floating-stop-btn';
            btn.textContent = `🛑 STOP ${job.label}`;

            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                console.log('[LEA Supply Refill] Stop angefordert über Floating Button!');
                showToast('Ablauf wird abgebrochen...');
                stopRequested = true;
                btn.textContent = 'Stoppt...';
                btn.classList.add('lea-btn-disabled');
            });

            document.body.appendChild(btn);
        }
    }

    // =========================================================================
    // HAUPT-AUTOMATIONSLOOP
    // =========================================================================

    /**
     * Hauptfunktion zur Durchführung des automatischen Auffüllens.
     * @param {object} job - Der Refill-Job (Supply oder Direct-Storage), bestimmt Prefix und Beschriftung.
     * @returns {Promise<void>}
     */
    async function executeAutoRefill(job) {
        if (isAutoRunning) return;
        isAutoRunning = true;
        stopRequested = false;
        updateStartButtonState(true, job);
        showToast(`${job.label} gestartet...`);
        const prefix = job.getPrefix();
        const minEmpty = LEA_CONFIG.settings.minEmptyPercentage ?? 30;

        const stats = {
            total: 0,
            refilled: 0,
            alreadyFull: 0,
            skippedTime: 0,
            skippedTimeNames: [],
            failed: 0
        };

        try {
            // Suche einmalig am Start ausführen
            const searchSuccess = await triggerSearch(prefix);
            if (!searchSuccess) {
                showToast('Fehler: Suche konnte nicht gestartet werden.');
                return;
            }

            // Warte bis Karten im DOM erscheinen
            await wait(400);

            let lastProcessedIndex = -1;
            let consecutiveFailures = 0;

            while (true) {
                if (stopRequested) break;

                const next = await waitForNextCard(lastProcessedIndex, prefix);
                if (!next) {
                    console.log(`[LEA Supply Refill] Kein höherer Index als ${lastProcessedIndex} gefunden. Ende der Liste.`);
                    break;
                }

                stats.total++;

                // Bei Lagern vor dem Betreten prüfen, ob genug Platz frei ist ("Lager voll" / zu wenig frei)
                if (job.checkStorageFill && !isStorageEmptyEnough(next.card, minEmpty)) {
                    stats.alreadyFull++;
                    consecutiveFailures = 0;
                    lastProcessedIndex = next.index;
                    continue;
                }

                const result = await processBuildingCard(next);

                if (result === 'success') {
                    stats.refilled++;
                    consecutiveFailures = 0;
                } else if (result === 'already_full') {
                    stats.alreadyFull++;
                    consecutiveFailures = 0;
                } else if (result === 'skipped_time') {
                    stats.skippedTime++;
                    consecutiveFailures = 0;
                    const bName = getBuildingName(next.card, prefix);
                    stats.skippedTimeNames.push(bName);
                } else if (result === 'failed') {
                    stats.failed++;
                    consecutiveFailures = 0;
                } else if (result === 'load_error') {
                    stats.failed++;
                    consecutiveFailures++;
                    if (consecutiveFailures > 3) {
                        showToast('Fehler: Zu viele Ladefehler. Stoppe.');
                        break;
                    }
                } else if (result === 'stopped') {
                    stats.total--; // Nicht komplett bearbeitet
                    break;
                }

                lastProcessedIndex = next.index;
            }

            // Suchfilter zurücksetzen, bevor Toasts und Report-Modal angezeigt werden
            await clearSearch();

            if (stopRequested) {
                showToast(`${job.label} gestoppt.`);
            } else {
                showToast(`${job.label} abgeschlossen!`);
            }

            if (stats.total > 0) {
                showRefillReportModal(stats, job.label);
            }

        } catch (e) {
            console.error('[LEA Supply Refill] Fehler im Hauptablauf:', e);
            showToast('Kritischer Fehler im Ablauf.');
        } finally {
            isAutoRunning = false;
            stopRequested = false;
            updateStartButtonState(false, job);
        }
    }

    // =========================================================================
    // ASSISTENTEN-KLICK-LOGIK
    // =========================================================================

    /**
     * Führt die Assistenten-Durchklick-Logik zum automatischen Bestellen von Ressourcen aus.
     * @returns {Promise<{status: string}>} Das Resultat der Aktion ('success', 'failed', 'skipped_time', 'stopped').
     */
    async function runTransportAssistantRefill() {
        console.log('[LEA Supply Refill] Starte Assistenten-Durchklick-Logik...');
        let stepCount = 0;

        while (stepCount < 15) {
            if (stopRequested) return { status: 'stopped' };

            const currentBtn = document.querySelector(LEA_CONFIG.ASSISTANT_BTN_SELECTOR);
            if (!currentBtn) {
                return { status: 'success' };
            }

            const src = currentBtn.querySelector('img')?.getAttribute('src') || '';
            const pageText = document.body.textContent || '';
            const isVehicleWindow = pageText.match(/Transportkosten|Ausgewählte Kapazität/);

            const continueSelector = LEA_CONFIG.IMG_CONTINUE.map(img => `${LEA_CONFIG.ASSISTANT_BTN_SELECTOR} img[src*="${img}"]`).join(', ');
            if (!isVehicleWindow) {
                // Phase 1: Produktauswahl
                if (src.includes(LEA_CONFIG.IMG_AUTO_SELECT)) {
                    console.log('[LEA Supply Refill] Phase 1: Klicke Frau (Produkte automatisch wählen)...');
                    simulateClick(currentBtn);
                    await waitForElementToAppear(continueSelector, 2000);
                } else if (LEA_CONFIG.IMG_CONTINUE.some(img => src.includes(img))) {
                    console.log('[LEA Supply Refill] Phase 1: Klicke Doppelpfeil (Weiter)...');
                    simulateClick(currentBtn);
                    await waitForElementToAppear(`${LEA_CONFIG.ASSISTANT_BTN_SELECTOR} img[src*="${LEA_CONFIG.IMG_AUTO_SELECT}"]`, 2000);
                }
            } else {
                // Phase 2: Fahrzeugauswahl (inklusive Zeit-Check!)
                if (src.includes(LEA_CONFIG.IMG_AUTO_SELECT)) {
                    console.log('[LEA Supply Refill] Phase 2: Klicke Frau (Fahrzeuge automatisch wählen)...');
                    simulateClick(currentBtn);
                    await waitForElementToAppear(continueSelector, 2000);
                } else if (LEA_CONFIG.IMG_CONTINUE.some(img => src.includes(img))) {
                    let timeResult = getDeliveryTimeSeconds();
                    let waitTime = 0;
                    while (!timeResult && waitTime < 2000) {
                        await wait(50);
                        waitTime += 50;
                        timeResult = getDeliveryTimeSeconds();
                    }

                    if (!timeResult) {
                        console.log('[LEA Supply Refill] Lieferzeit konnte nicht gelesen werden, starte Transport...');
                    } else if (timeResult.seconds > LEA_CONFIG.settings.maxSupplyDeliveryTimeMinutes * 60) {
                        console.warn(`[LEA Supply Refill] Lieferzeit zu lang (${timeResult.timeString} > ${LEA_CONFIG.settings.maxSupplyDeliveryTimeMinutes} Min). Breche ab!`);
                        showToast(`Zeit zu lang (${timeResult.timeString}). Übersprungen!`);
                        return { status: 'skipped_time' };
                    } else {
                        console.log(`[LEA Supply Refill] Lieferzeit OK (${timeResult.timeString}). Starte Transport...`);
                    }

                    simulateClick(currentBtn);
                    await waitForElementToDisappear(LEA_CONFIG.ASSISTANT_BTN_SELECTOR, 3000);
                    return { status: 'success' };
                }
            }

            await wait(200);
            stepCount++;
        }

        return { status: 'failed' };
    }

    // =========================================================================
    // HILFSFUNKTIONEN FÜR EINZELSCHRITTE (NAVIGATION & DOM)
    // =========================================================================

    /**
     * Verarbeitet ein einzelnes Gebäude (betritt es, prüft Bedarf, fordert ggf. Rohstoffe an).
     * @param {object} next - Das zu verarbeitende Gebäude ({ index, card }).
     * @returns {Promise<string>} Der Status der Verarbeitung ('success', 'already_full', 'skipped_time', 'failed', 'load_error', 'stopped').
     */
    async function processBuildingCard(next) {
        console.log(`[LEA Supply Refill] Betrete Gebäude #${next.index}...`);

        // Pfeil-Button finden
        const arrowBtn = next.card.querySelector(LEA_CONFIG.ARROW_BTN_SELECTOR)?.closest('button');
        if (!arrowBtn) {
            console.warn(`[LEA Supply Refill] Kein Pfeil-Button für Index ${next.index}. Überspringe...`);
            return 'failed';
        }

        simulateClick(arrowBtn);

        // Warten auf Laden der Fabrikübersicht
        const loaded = await waitForFactoryToLoad(4000);
        if (!loaded) {
            console.error('[LEA Supply Refill] Ladezeit der Fabrik überschritten.');
            await goBack();
            return 'load_error';
        }
        await wait(400); // Kurzer Rendering-Puffer

        // "Intern anfordern" Button suchen
        const internBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Intern anfordern'));

        if (!internBtn) {
            console.log('[LEA Supply Refill] Kein "Intern anfordern" Button. Gehe zurück.');
            await goBack();
            return 'already_full';
        }

        const isDisabled = internBtn.disabled || internBtn.getAttribute('disabled') !== null || internBtn.classList.contains('is-disabled');

        if (isDisabled) {
            console.log('[LEA Supply Refill] Gebäude benötigt keinen Nachschub (ausgegraut).');
            await goBack();
            return 'already_full';
        }

        // Wenn aktiv, klicke "Intern anfordern"
        console.log('[LEA Supply Refill] Nachschub benötigt! Klicke Intern anfordern...');
        simulateClick(internBtn);

        // Warten auf Assistent
        const assistantOpened = await waitForElementToAppear(LEA_CONFIG.ASSISTANT_BTN_SELECTOR, 4000);
        if (!assistantOpened) {
            console.warn('[LEA Supply Refill] Transport-Assistent nicht erschienen.');
            await goBack();
            return 'failed';
        }

        // Transport-Assistent Klick-Logik ausführen
        const refillResult = await runTransportAssistantRefill();

        if (refillResult.status === 'success') {
            console.log('[LEA Supply Refill] Transport erfolgreich gestartet!');
            await wait(600);
            await goBack();
            await wait(500);
            return 'success';
        } else {
            console.log('[LEA Supply Refill] Transport abgebrochen.');
            const status = refillResult.status; // 'skipped_time', 'stopped', oder 'failed'

            await navigateBackToBuildingOverview();

            return status;
        }
    }



    /**
     * Wartet darauf, dass die Fabrikübersichtsseite vollständig geladen wird.
     * @param {number} [timeoutMs=4000] - Maximales Timeout in Millisekunden.
     * @returns {Promise<boolean>} Gibt true zurück, wenn die Seite geladen wurde.
     */
    async function waitForFactoryToLoad(timeoutMs = 4000) {
        const startTime = Date.now();
        while (Date.now() - startTime < timeoutMs) {
            const hasInternBtn = Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('Intern anfordern') || b.textContent.includes('Extern kaufen'));
            const backBtn = document.querySelector('.bottom-navigation button[show-divider]') || document.querySelector('.bottom-navigation button:first-child');
            if (hasInternBtn && backBtn) {
                return true;
            }
            await wait(50);
        }
        return false;
    }



    // =========================================================================
    // UI: REPORT / STATISTIK MODAL
    // =========================================================================

    /**
     * Zeigt das Statistik-Modal am Ende des Durchlaufs an.
     * @param {object} stats - Statistiken des Durchlaufs.
     * @param {number} stats.total - Gesamt geprüfte Gebäude.
     * @param {number} stats.refilled - Erfolgreich aufgefüllte Gebäude.
     * @param {number} stats.alreadyFull - Bereits volle Gebäude.
     * @param {number} stats.skippedTime - Aufgrund zu langer Lieferzeit übersprungene Gebäude.
     * @param {number} stats.failed - Fehlerhafte Gebäude.
     * @param {string} jobLabel - Name des Refill-Jobs für den Titel.
     */
    function showRefillReportModal(stats, jobLabel) {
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
        title.textContent = `🔄 ${jobLabel} Report`;
        modal.appendChild(title);

        const list = document.createElement('div');
        list.className = 'lea-modal-list';

        const items = [
            { label: 'Gesamt geprüfte Gebäude', value: stats.total, color: '#f7fafc', icon: '🏢' },
            { label: 'Erfolgreich aufgefüllt', value: stats.refilled, color: '#4ade80', icon: '✅' },
            { label: 'Bereits voll / kein Bedarf', value: stats.alreadyFull, color: '#94a3b8', icon: '⚪' },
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
            detailsTitle.textContent = '⏳ Übersprungene Gebäude (Zeit zu lang):';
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

})();
