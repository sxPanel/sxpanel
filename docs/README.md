<p align="center">
  <a href="https://sxpanel.org"><img src="monitor.svg" width="100%" alt="sxPanel — Your server, in real time. FiveM + RedM"></a>
</p>

<p align="center">
  <a href="https://github.com/sxPanel/sxpanel/blob/main/LICENSE"><img src="https://img.shields.io/github/license/sxPanel/sxpanel?style=flat-square&color=blue&cacheSeconds=3600" alt="License"></a>
  <a href="https://github.com/sxPanel/sxpanel/releases"><img src="https://img.shields.io/github/v/release/sxPanel/sxpanel?style=flat-square&color=green" alt="Release"></a>
  <a href="https://github.com/sxPanel/sxpanel/stargazers"><img src="https://img.shields.io/github/stars/sxPanel/sxpanel?style=flat-square" alt="Stars"></a>
  <a href="https://discord.gg/hUM3pQeGFc"><img src="https://img.shields.io/badge/Discord-Join-5865F2?style=flat-square&logo=discord&logoColor=white" alt="Discord"></a>
  <a href="https://sxpanel.org/docs"><img src="https://img.shields.io/badge/docs-sxpanel.org-blue?style=flat-square" alt="Docs"></a>
</p>

<p align="center">
  <strong>Manage your FiveM or RedM server from the web and in game.</strong><br>
  Run commands and track player activity in your browser. Handle reports in game.
</p>

<p align="center">
  <a href="https://github.com/sxPanel/sxpanel/releases"><img src="buttons/download.svg" alt="Download sxPanel" height="42"></a>
  <a href="https://sxpanel.org/docs/quick-start"><img src="buttons/quick-start.svg" alt="Quick start" height="42"></a>
  <a href="https://sxpanel.org/docs"><img src="buttons/docs.svg" alt="Documentation" height="42"></a>
  <a href="https://discord.gg/hUM3pQeGFc"><img src="buttons/discord.svg" alt="Discord" height="42"></a>
  <a href="CONTRIBUTING.md"><img src="buttons/contribute.svg" alt="Contribute" height="42"></a>
</p>

[![sxPanel Insights showing player activity and memory usage over time](insights.webp)](insights.webp)

> **Migrating from txAdmin?** Keep your existing `txData` directory and server configuration. Replace only the bundled admin resource, `monitor` on standard FXServer or `txadmin` on FiveM Enhanced. [See the installation steps](#get-started).

## Highlights

<table>
<tr>
<td width="50%" valign="top">

### Web Panel

- Live console with block-based buffer & lazy-loading
- Server performance charts (CPU, memory, threads)
- CFG editor & validator with dark mode UI
- Real-time playerlist with fuzzy search & tag filtering

</td>
<td width="50%" valign="top">

### In-Game Menu

- Player Mode: NoClip, God, SuperJump
- Teleport, Vehicle, Heal, Announcements
- Live Spectate from the web panel
- Built-in screenshot capture (no `screenshot-basic`)
- Ban/Warn/DM with editable durations

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Insights & Analytics

- Player count & memory timeline (up to 96h)
- Retention metrics (1d / 7d / 30d)
- Peak hours heatmap & playtime distribution
- Admin actions timeline & session stats
- Server uptime and disconnect reasons

</td>
<td width="50%" valign="top">

### Player Management

- Warning & Ban system with full history
- Whitelist (Discord, License, Role, Admin-only)
- Auto-tags + up to 20 custom tags via resource exports
- Activity heatmap, risk assessment, name history
- Self-contained database — no MySQL required

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Access Control

- Login via Cfx.re or password
- 40+ granular permissions with presets
- Per-admin statistics & action logging
- Structured JSONL system logger

</td>
<td width="50%" valign="top">

### Discord Integration

- Auto-updated status embed with custom footer
- `/status`, `/whitelist`, `/info`, `/admininfo`, `/warn`, `/kick`, `/ban`, `/unban`, `/notes`, `/history` commands
- Notifications for reports, bans, crashes, whitelist

</td>
</tr>
</table>

### Deployment and automation

- Deploy a server from a recipe using the web panel or headless CLI, with GitHub token support.
- Manage FXServer artifacts and schedule restarts. Postpone a restart or set a temporary schedule.
- Route player reports to Discord and choose from 30+ interface languages.

<p align="center">
  <a href="https://sxpanel.org/docs/features"><img src="buttons/features.svg" alt="All features" height="42"></a>
  <a href="https://sxpanel.org/docs/configuration"><img src="buttons/config.svg" alt="Configuration" height="42"></a>
  <a href="https://sxpanel.org/docs/events-api"><img src="buttons/events.svg" alt="Events API" height="42"></a>
  <a href="security.md"><img src="buttons/security.svg" alt="Security and telemetry" height="42"></a>
</p>

## Get started

Stop FXServer and back up your existing data before replacing the admin resource.

Choose the [release archive](https://github.com/sxPanel/sxpanel/releases) that matches your FXServer build.

| FXServer build | Download | Folder to replace |
| --- | --- | --- |
| Standard (gen8) | `monitor.zip` | `citizen/system_resources/monitor` |
| FiveM Enhanced (gen9, experimental) | `txadmin.zip` | `system_resources/txadmin` |

1. Extract the archive and replace the folder shown above. Keep its name unchanged.
2. Start FXServer **without** `+exec server.cfg`.
3. Open the URL printed in the console. On first launch, follow the prompts to link your account and set up your server.

See the [installation guide](https://sxpanel.org/docs/quick-start) for requirements and platform-specific instructions.

## Contributing

Read the [contributing guide](CONTRIBUTING.md) for local setup and build instructions. Please discuss larger changes in [Discord](https://discord.gg/hUM3pQeGFc) first and target the `dev` branch with pull requests.

## License and credits

sxPanel is a fork of [txAdmin](https://github.com/tabarra/txAdmin), originally created by [tabarra](https://github.com/tabarra). Maintained by [snipz](https://github.com/Snipzil) and [contributors](https://github.com/sxPanel/sxpanel/graphs/contributors) under the [MIT License](../LICENSE).

[![snipz.dev](signature.svg)](https://snipz.dev)
