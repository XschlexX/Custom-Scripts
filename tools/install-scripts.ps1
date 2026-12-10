# Öffnet die Installationsseiten aller LEA-Skripte (aus dem Gist) als Browser-Tabs.
# In jedem Tab in Tampermonkey auf "Installieren" klicken, dann Tab mit Strg+W schließen.
# Aufruf: powershell -File tools\install-scripts.ps1
$base = 'https://gist.githubusercontent.com/XschlexX/78f39700e68ad2adac12565ef1014e13/raw/'

# Reihenfolge: zuerst der Style-Loader, dann Einstellungen, dann die Funktionen
$scripts = @(
    'lea-shared-styles',
    'lea-settings',
    'lea-auto-menu',
    'lea-auto-storage-refill',
    'lea-auto-refill',
    'lea-auto-fill-goods',
    'lea-building-filter',
    'lea-rename-prefix',
    'lea-allowed-goods',
    'lea-auto-order',
    'lea-production-change'
)

foreach ($name in $scripts) {
    Start-Process chrome ($base + $name + '.user.js')
}
