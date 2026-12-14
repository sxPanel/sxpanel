import { z } from 'zod';

// Configs
const daysMs = 24 * 60 * 60 * 1000;
export const CCLOG_SIZE_LIMIT = 300;
export const CCLOG_RETENTION = 365 * daysMs;
//Back-to-back saves by the same admin within this window are merged into one entry
export const CCLOG_MERGE_WINDOW = 10 * 60 * 1000;
export const CCLOG_VERSION = 1;

//Schemas
const ConfigChangelogEntrySchema = z.object({
    author: z.string().min(1),
    ts: z.number().int().nonnegative(),
    keys: z.string().array(),
});
export const ConfigChangelogFileSchema = z.object({
    version: z.literal(1),
    log: z.array(ConfigChangelogEntrySchema),
});
export type ConfigChangelogEntry = z.infer<typeof ConfigChangelogEntrySchema>;
export type ConfigChangelogFile = z.infer<typeof ConfigChangelogFileSchema>;

/**
 * Adds an entry, merging it into the previous one when the same admin saved again shortly after
 * (e.g. editing ban templates one at a time), so the log isn't flooded with near-duplicates.
 */
export const appendConfigChangelog = (
    log: ConfigChangelogEntry[],
    entry: ConfigChangelogEntry,
): ConfigChangelogEntry[] => {
    const last = log.at(-1);
    if (last && last.author === entry.author && entry.ts - last.ts >= 0 && entry.ts - last.ts <= CCLOG_MERGE_WINDOW) {
        const merged = { ...last, ts: entry.ts, keys: [...new Set([...last.keys, ...entry.keys])] };
        return truncateConfigChangelog([...log.slice(0, -1), merged]);
    }
    return truncateConfigChangelog([...log, entry]);
};

//Optimizer
export const truncateConfigChangelog = (log: ConfigChangelogEntry[]): ConfigChangelogEntry[] => {
    if (!log.length) return [];

    const now = Date.now();
    return log.filter((entry) => now - entry.ts <= CCLOG_RETENTION).slice(-CCLOG_SIZE_LIMIT);
};
