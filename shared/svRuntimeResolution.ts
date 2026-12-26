const minutesMs = 60 * 1000;
const hoursMs = 60 * minutesMs;

/**
 * How the server runtime stats log is downsampled as it ages.
 * Shared because the panel must know how far apart two consecutive snapshots can legitimately be,
 * otherwise it mistakes downsampled history for server downtime.
 */
export const STATS_INITIAL_RESOLUTION = 5 * minutesMs;
export const STATS_RESOLUTION_TABLE = [
    //00~12h =  5min = 12/h = 144 snaps
    //12~24h = 15min =  4/h =  48 snaps
    //24~96h = 30min =  2/h = 144 snaps
    { maxAge: 12 * hoursMs, resolution: STATS_INITIAL_RESOLUTION },
    { maxAge: 24 * hoursMs, resolution: 15 * minutesMs },
    { maxAge: 96 * hoursMs, resolution: 30 * minutesMs },
];
