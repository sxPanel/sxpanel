import fs from 'node:fs';
import path from 'node:path';
import semver from 'semver';
import { z } from 'zod';
import { txEnv } from '@core/globalData';
import consoleFactory from '@lib/console';
import { DiscordBotStatus, FxMonitorHealth } from '@shared/enums';
import type { PanelLastUpdate, PanelUpdateHealth } from '@shared/otherTypes';
const console = consoleFactory('SelfUpdater');

//How long the "sxPanel was updated" notice stays up in the panel
export const LAST_UPDATE_NOTICE_MS = 24 * 60 * 60 * 1000;
//How long to wait for the Discord bot before giving up on the announcement
const DISCORD_ANNOUNCE_TIMEOUT_MS = 10 * 60_000;
const DISCORD_ANNOUNCE_POLL_MS = 15_000;

const versionFileSchema = z.object({
    lastBootVersion: z.string(),
    lastUpdate: z
        .object({
            from: z.string(),
            to: z.string(),
            ts: z.number(),
            isRollback: z.boolean(),
        })
        .optional(),
});
type VersionFile = z.infer<typeof versionFileSchema>;

const getVersionFilePath = () => txEnv.profileSubPath('data', 'sxpanelVersion.json');

/**
 * Compares the running version with the one from the last boot, and records the change.
 * Returns the last update (if any) and whether it happened on this boot.
 */
export const detectVersionChange = (): { lastUpdate?: PanelLastUpdate; isNew: boolean } => {
    let filePath: string;
    try {
        filePath = getVersionFilePath();
    } catch {
        return { isNew: false };
    }
    let stored: VersionFile | undefined;
    try {
        stored = versionFileSchema.parse(JSON.parse(fs.readFileSync(filePath, 'utf8')));
    } catch {
        //first boot with this feature, or unreadable file
    }

    const current = txEnv.txaVersion;
    let lastUpdate = stored?.lastUpdate;
    let isNew = false;
    if (stored && stored.lastBootVersion !== current) {
        const isRollback =
            !!semver.valid(current) &&
            !!semver.valid(stored.lastBootVersion) &&
            semver.lt(current, stored.lastBootVersion);
        lastUpdate = { from: stored.lastBootVersion, to: current, ts: Date.now(), isRollback };
        isNew = true;
    }

    if (!stored || isNew) {
        try {
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            const out: VersionFile = { lastBootVersion: current, lastUpdate };
            fs.writeFileSync(filePath, JSON.stringify(out));
        } catch (error) {
            console.verbose.warn(`Failed to save the sxPanel version file: ${emsg(error)}`);
        }
    }

    return { lastUpdate, isNew };
};

/**
 * The last update, if it's recent enough to still be shown.
 */
export const getRecentUpdate = (lastUpdate?: PanelLastUpdate) => {
    if (!lastUpdate) return;
    return Date.now() - lastUpdate.ts <= LAST_UPDATE_NOTICE_MS ? lastUpdate : undefined;
};

/**
 * Posts a one-time Discord announcement once the bot is up (if it's enabled at all).
 */
export const announceUpdateOnDiscord = (lastUpdate: PanelLastUpdate) => {
    const verb = lastUpdate.isRollback ? 'rolled back' : 'updated';
    console.ok(`sxPanel ${verb} from v${lastUpdate.from} to v${lastUpdate.to}.`);

    const startedAt = Date.now();
    const attempt = async () => {
        const bot = txCore.discordBot;
        if (bot.status === DiscordBotStatus.Disabled) return;
        if (!bot.isClientReady) {
            if (Date.now() - startedAt < DISCORD_ANNOUNCE_TIMEOUT_MS) {
                setTimeout(attempt, DISCORD_ANNOUNCE_POLL_MS).unref?.();
            }
            return;
        }
        await bot.sendAnnouncement({
            type: lastUpdate.isRollback ? 'warning' : 'success',
            title: `sxPanel ${verb}`,
            description: `**${txConfig.general.serverName}** is now running sxPanel v${lastUpdate.to} (was v${lastUpdate.from}).`,
        });
    };
    //wait for the rest of the boot before checking the bot
    setTimeout(attempt, DISCORD_ANNOUNCE_POLL_MS).unref?.();
};

/**
 * Quick post-update checklist for the Panel Update page.
 */
export const getUpdateHealth = (): PanelUpdateHealth => {
    let gameServer: PanelUpdateHealth['gameServer'] = 'stopped';
    if (!txCore.fxRunner.isIdle) {
        const health = txCore.fxMonitor.status.health;
        gameServer =
            health === FxMonitorHealth.ONLINE ? 'online' : health === FxMonitorHealth.PARTIAL ? 'partial' : 'offline';
    }

    const botStatus = txCore.discordBot.status;
    const discordBot: PanelUpdateHealth['discordBot'] =
        botStatus === DiscordBotStatus.Disabled
            ? 'disabled'
            : botStatus === DiscordBotStatus.Ready
              ? 'ready'
              : botStatus === DiscordBotStatus.Starting
                ? 'starting'
                : 'error';

    return { panel: 'online', gameServer, discordBot };
};
