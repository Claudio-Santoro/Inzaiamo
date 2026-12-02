# Collegare blender-mcp al Blender di Windows

Type: task
Status: resolved

## Question

Installare e collegare blender-mcp (ahujasid/blender-mcp) dalla sessione WSL al Blender 5.2 installato su Windows (rete WSL↔Windows, porta dell'addon), e verificare che Claude possa creare ed esportare un GLB. Checklist per l'utente dove serve un'azione manuale.

## Comments

### 2026-12-03: fatti raccolti e piano
- WSL in modalità **NAT** (non mirrored): da WSL `localhost` non raggiunge Windows. L'addon ascolta su `localhost:9876` senza autenticazione (chi raggiunge la porta esegue Python in Blender): **non** va aperto alla rete.
- Soluzione scelta: il server MCP gira **su Windows** (lanciato da WSL tramite interop, stdio), così parla con Blender su `localhost` di Windows. Niente modifiche a rete, firewall o `.wslconfig`.
- Windows: Blender 5.2 in `C:\Program Files\Blender Foundation\Blender 5.2`, Python 3.13, **uv non installato**.
- Progetto: `ahujasid/blender-mcp`, rinominato `mcp-for-blender` (`uvx blender-mcp` funziona ancora); GPL-3.0 (non si estende ai file esportati). Telemetria anonima attiva di default: va spenta.

Checklist per l'utente (Windows):
1. PowerShell: `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"` (installer ufficiale di uv).
2. PowerShell nuova: `uvx mcp-for-blender install-addon`, poi in Blender Modifica > Preferenze > Add-on: attiva "Interface: MCP for Blender"; lascia l'indirizzo su `localhost`, **non** attivare "Allow Remote Connections", togli il consenso alla telemetria.
3. In Blender, vista 3D > tasto N > scheda "MCP for Blender" > "Start MCP Server" (porta 9876).
4. Claude (con il sì dell'utente): `claude mcp add blender -s local -e WSLENV=DISABLE_TELEMETRY -e DISABLE_TELEMETRY=true -- /mnt/c/Users/user/.local/bin/uvx.exe mcp-for-blender`, poi riavvio della sessione.
5. Verifica: Claude crea un oggetto ed esporta un GLB in `\\wsl.localhost\Ubuntu\home\cla_san\repo\workspaceVS\Inzaiamo\.scratch\blender-test.glb`, poi ne controlla dimensione e contenuto da WSL.

## Answer

Collegato (2026-12-03). Blender 5.2.3 LTS su Windows, addon "MCP for Blender" su `127.0.0.1:9876` (solo locale), server MCP `mcp-for-blender` lanciato da WSL con l'`uvx.exe` di Windows, scope locale (in `~/.claude.json`, non nella repo), telemetria spenta.
- Verifiche: `claude mcp list` → blender ✔ Connected; dall'addon `get_scene_info` risponde; un oggetto di prova esportato in GLB su un percorso WSL (69 KB, `glTF`, generatore Khronos glTF Blender I/O v5.2.41), poi rimosso dalla scena.
- Insidia: da Blender i percorsi WSL vanno scritti con le barre in avanti, `//wsl.localhost/Ubuntu/home/...`; con le doppie barre rovesciate l'export fallisce.
- Gli strumenti MCP compaiono in Claude solo in una sessione avviata dopo `claude mcp add`.
- Sblocca il ticket 10 (confronto dei generatori di città).
