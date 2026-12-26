import type { SvRtLogFilteredType, SvRtPerfCountsThreadType, SvRtPerfThreadNamesType } from '@shared/otherTypes';
import { quantile } from 'd3-array';
import { interpolateRdYlGn } from 'd3-scale-chromatic';
import { STATS_INITIAL_RESOLUTION, STATS_RESOLUTION_TABLE } from '@shared/svRuntimeResolution';
import type { PerfSnapType } from './dashboardTypes';

export type { PerfSnapType } from './dashboardTypes';

//NOTE: numbers from fivem/code/components/citizen-server-impl/src/GameServer.cpp
export const PERF_MIN_TICK_TIME: Record<SvRtPerfThreadNamesType, number> = {
    //svMain - 20fps, 50ms/tick
    //svNetwork - 100fps, 10ms/tick
    //svSync - 120fps, 8.3ms/tick
    svMain: 1000 / 20 / 1000,
    svNetwork: 1000 / 100 / 1000,
    svSync: 1000 / 120 / 1000,
};

export type PerfChartApiSuccessShape = {
    boundaries: (string | number)[];
    threadPerfLog: SvRtLogFilteredType;
};

export const isPerfChartApiSuccess = (data: unknown): data is PerfChartApiSuccessShape => {
    if (typeof data !== 'object' || data === null) return false;
    if ('fail_reason' in data) return false;
    const candidate = data as PerfChartApiSuccessShape;
    return Array.isArray(candidate.boundaries) && Array.isArray(candidate.threadPerfLog);
};

/**
 * Find which is the last bucket boundary that is less than or equal to the minTickInterval, excluding +Infinity.
 */
export const getMinTickIntervalMarker = (boundaries: (string | number)[], minTickInterval: number) => {
    let found;
    for (const bucketLE of boundaries) {
        if (bucketLE === '+Inf') {
            if (found !== undefined && found < minTickInterval) {
                return undefined; //we reached infinite without finding the threshold
            }
            break;
        } else if (typeof bucketLE !== 'string' && bucketLE <= minTickInterval) {
            found = bucketLE;
        }
    }
    return typeof found === 'number' ? found : undefined;
};

/**
 * Builds a red(bad)->green(good) color-per-bucket-index function, anchored on the thread's
 * "good" tick interval so the color transition lands where performance actually starts degrading.
 * Shared between the histogram bar-list and the timeline streamgraph so both use the same colors.
 */
export const getBucketColorScale = (boundaries: (string | number)[], threadName: SvRtPerfThreadNamesType) => {
    const minTickInterval = PERF_MIN_TICK_TIME[threadName];
    const minTickIntervalMarker = getMinTickIntervalMarker(boundaries, minTickInterval);
    const minTickIntervalIndex = boundaries.findIndex((b) => b === minTickIntervalMarker);

    //RdYlGn: t=1 is green, t=0 is red. Fast ticks are good, so the scale runs
    //green (fastest) -> yellow (at the thread's tick budget) -> red (past it).
    let colorFunc: (bucketIndex: number) => string;
    if (minTickIntervalIndex !== -1) {
        colorFunc = (bucketIndex) => {
            if (bucketIndex <= minTickIntervalIndex) {
                return interpolateRdYlGn(1 - (bucketIndex / (minTickIntervalIndex + 1)) * 0.5);
            } else {
                const badCount = boundaries.length - minTickIntervalIndex - 1;
                return interpolateRdYlGn(0.5 - ((bucketIndex - minTickIntervalIndex) / badCount) * 0.5);
            }
        };
    } else {
        colorFunc = (bucketIndex) => interpolateRdYlGn(1 - (bucketIndex + 1) / boundaries.length);
    }

    return { colorFunc, minTickIntervalMarker };
};

/**
 * Format pewrd tick time buckets boundary values.
 */
export const formatTickBoundary = (value: number | string) => {
    if (value === '+Inf') {
        return '+Inf';
    } else if (typeof value === 'string') {
        return '???';
    } else if (value < 0) {
        return '<0 ms';
    } else if (value === 0) {
        return '0 ms';
    } else if (value < 0.001) {
        return '<1 ms';
    } else if (value >= 0.001 && value < 1) {
        return `${(value * 1000).toFixed(0)} ms`;
    } else if (value < 10) {
        return `${value.toFixed(2)} s`;
    } else if (value < 100) {
        return `${value.toFixed(1)} s`;
    } else {
        return `${value.toFixed(0)} s`;
    }
};

/**
 * Calculates an array of estimated average ticket durations for each bucket, asuming linear distribution,
 * except for the last bucket which is assumed to be 25% higher than the lower boundary.
 * This is inherently wrong, but it's a good enough approximation for coloring the chart.
 * References:
 * https://stackoverflow.com/q/55162093
 * https://stackoverflow.com/q/60962520
 * https://prometheus.io/docs/practices/histograms/#errors-of-quantile-estimation
 */
export const getBucketTicketsEstimatedTime = (boundaries: (string | number)[]) => {
    const estimatedAverageDurations = [];
    for (let i = 0; i < boundaries.length; i++) {
        const prev = boundaries[i - 1] ?? 0;
        if (typeof prev !== 'number') throw new Error(`Invalid prev value: ${prev}`);

        //If last, add a 25% margin as we don't know the actual value
        if (boundaries.length >= 2 && i === boundaries.length - 1) {
            estimatedAverageDurations.push(prev * 1.25);
            break;
        }

        //Otherwise, calculate the median value between the current and the previous
        const curr = boundaries[i];
        if (typeof curr !== 'number') throw new Error(`Invalid current value: ${curr}`);
        estimatedAverageDurations.push((prev + curr) / 2);
    }
    return estimatedAverageDurations;
};

/**
 * Map the performance data from count frequency histogram to time-weighted histogram.
 */
export const getTimeWeightedHistogram = (bucketCounts: number[], bucketEstimatedAverageTimes: number[]) => {
    if (bucketCounts.length !== bucketEstimatedAverageTimes.length) throw new Error('Invalid bucket count');

    //Calculate the total estimated time
    let totalEstimatedTime = 0;
    const bucketEstimatedCumulativeTime = [];
    for (let bucketIndex = 0; bucketIndex < bucketEstimatedAverageTimes.length; bucketIndex++) {
        const bucketTickCount = typeof bucketCounts[bucketIndex] === 'number' ? bucketCounts[bucketIndex] : 0;
        const calculatedTime = bucketTickCount * bucketEstimatedAverageTimes[bucketIndex];
        bucketEstimatedCumulativeTime.push(calculatedTime);
        totalEstimatedTime += calculatedTime;
    }

    //Normalize the values
    return bucketEstimatedCumulativeTime.map((time) => time / totalEstimatedTime);
};

/**
 * Returns the share (0-1) of real time a snapshot spent on ticks from bucket `fromBucketIndex` onwards.
 *
 * NOTE: this is not the same as summing `weightedPerf`, which is relative to the time spent *processing* ticks.
 * An empty server only processes for ~1s per minute, so a single 300ms hitch would show up as a ~30% spike.
 */
export const getSlowTickShare = (
    snap: Pick<PerfSnapType, 'start' | 'end' | 'tickCounts'>,
    bucketEstimatedAverageTimes: number[],
    fromBucketIndex: number,
    minTickInterval: number,
) => {
    let totalTicks = 0;
    let slowTime = 0;
    for (let i = 0; i < bucketEstimatedAverageTimes.length; i++) {
        const tickCount = snap.tickCounts[i] ?? 0;
        totalTicks += tickCount;
        if (i >= fromBucketIndex) slowTime += tickCount * bucketEstimatedAverageTimes[i];
    }

    //The snap start is a guess when there is no previous snap, and the counters can cover way more than that,
    //but each tick takes at least minTickInterval so that's the minimum time the snap could possibly cover.
    const snapDuration = (snap.end.getTime() - snap.start.getTime()) / 1000;
    const coveredTime = Math.max(snapDuration, totalTicks * minTickInterval);
    return coveredTime > 0 ? Math.min(slowTime / coveredTime, 1) : 0;
};

/**
 * Axis limits - the minimums prevent tiny values from being stretched to the full chart height.
 */
const MIN_PLAYERS_AXIS = 10;
const MIN_SLOW_TICKS_AXIS = 0.05;
export const getPlayersAxisMax = (maxPlayers: number) => {
    return Math.max(MIN_PLAYERS_AXIS, Math.ceil((maxPlayers + 1) / 5) * 5);
};
export const getSlowTicksAxisMax = (maxShare: number) => {
    return Math.min(Math.max(maxShare * 1.15, MIN_SLOW_TICKS_AXIS), 1);
};

/**
 * Returns the points required to draw a lifespan as a line.
 * Each snap describes the period between its start and end, so the first one also needs a point at its start,
 * otherwise sessions with a single snap would not be drawn at all.
 */
export const getLifespanLinePoints = (log: PerfSnapType[]): PerfSnapType[] => {
    if (!log.length) return [];
    return [{ ...log[0], end: log[0].start }, ...log];
};

/**
 * Lays out the restart labels in a single row, merging the ones that would overlap.
 */
export type RestartMarkerType = { x: number; reason: string };
export type RestartLabelType = { x: number; width: number; text: string; count: number };
export const layoutRestartLabels = (
    markers: RestartMarkerType[],
    chartWidth: number,
    measureText: (text: string) => number,
    minGap = 8,
): RestartLabelType[] => {
    const buildLabel = (group: RestartMarkerType[]) => {
        const isSameReason = group.every((m) => m.reason === group[0].reason);
        let text = group[0].reason;
        if (group.length > 1) {
            text = isSameReason ? `${text} ×${group.length}` : `${group.length} restarts`;
        }
        const width = measureText(text);
        const x = Math.max(0, Math.min(group[0].x, chartWidth - width));
        return { group, label: { x, width, text, count: group.length } };
    };

    const placed: ReturnType<typeof buildLabel>[] = [];
    for (const marker of [...markers].sort((a, b) => a.x - b.x)) {
        let current = buildLabel([marker]);
        //Merging can change the label width & position, so keep going until it fits
        for (let prev = placed.at(-1); prev; prev = placed.at(-1)) {
            if (prev.label.x + prev.label.width + minGap <= current.label.x) break;
            placed.pop();
            current = buildLabel([...prev.group, ...current.group]);
        }
        placed.push(current);
    }
    return placed.map(({ label }) => label);
};

/**
 * Slicer types
 */
export type PerfLifeSpanType = {
    bootTime?: Date;
    bootDuration?: number;
    closeTime?: Date;
    closeReason?: string;
    log: PerfSnapType[];
};
type PerfProcessorType = (perfLog: SvRtPerfCountsThreadType) => number[];
const minPerfTime = 60 * 1000;
/**
 * Returns the max time between two snaps before considering that there is data missing between them.
 * Old snaps are downsampled, so the time between them depends on their age.
 */
export const getMaxPerfTimeGap = (age: number) => {
    const tier = STATS_RESOLUTION_TABLE.find(({ maxAge }) => age <= maxAge) ?? STATS_RESOLUTION_TABLE.at(-1)!;
    return tier.resolution + 2 * STATS_INITIAL_RESOLUTION; //15 mins for recent data
};
const emptyPerfLifeSpan: PerfLifeSpanType = {
    bootDuration: undefined,
    closeReason: undefined,
    log: [],
};

/**
 * Slices the log into groups representing server lifespan.
 * The `now` is used to know how much the data was downsampled, defaults to the last log entry.
 */
export const processPerfLog = (perfLog: SvRtLogFilteredType, perfProcessor: PerfProcessorType, now?: number) => {
    if (!Array.isArray(perfLog) || perfLog.length === 0) {
        return undefined;
    }

    const refTs = now ?? perfLog.at(-1)!.ts;
    const isGapAcceptable = (fromTs: number, toTs: number) => toTs - fromTs <= getMaxPerfTimeGap(refTs - fromTs);

    let dataStart: Date | undefined;
    let dataEnd: Date | undefined;
    let lifespans: PerfLifeSpanType[] = [];

    let currentLifespan: PerfLifeSpanType = structuredClone(emptyPerfLifeSpan);
    for (const currEntry of perfLog) {
        if (currentLifespan === undefined) {
            currentLifespan = structuredClone(emptyPerfLifeSpan);
        }
        const hasDataLogStarted = currentLifespan?.log?.length;

        if (currEntry.type === 'svBoot') {
            if (hasDataLogStarted) {
                //last lifespan finished without a svClose
                lifespans.push(currentLifespan);
                currentLifespan = structuredClone(emptyPerfLifeSpan);
            }
            //start a new lifespan
            currentLifespan.bootTime = new Date(currEntry.ts);
            currentLifespan.bootDuration = currEntry.duration;
        } else if (currEntry.type === 'svClose') {
            if (hasDataLogStarted) {
                //closing gracefully
                currentLifespan.closeTime = new Date(currEntry.ts);
                currentLifespan.closeReason = currEntry.reason;
                lifespans.push(currentLifespan);
                currentLifespan = structuredClone(emptyPerfLifeSpan);
            }
        } else if (currEntry.type === 'data') {
            if (!currEntry.perf?.buckets?.length) {
                continue;
            }

            const lastData = hasDataLogStarted ? currentLifespan.log.at(-1) : undefined;
            let perfStartTs = currEntry.ts - minPerfTime;
            if (lastData) {
                const lastDataEndTs = lastData.end.getTime();
                //check if the last data entry is too old
                if (isGapAcceptable(lastDataEndTs, currEntry.ts)) {
                    perfStartTs = lastDataEndTs;
                } else {
                    lifespans.push(currentLifespan);
                    currentLifespan = structuredClone(emptyPerfLifeSpan);
                }
            } else if (currentLifespan.bootTime) {
                const currentLifespanBootTs = currentLifespan.bootTime.getTime();
                // if the boot is too old, reset the lifespan
                if (isGapAcceptable(currentLifespanBootTs, currEntry.ts)) {
                    perfStartTs = currentLifespanBootTs;
                } else {
                    currentLifespan = structuredClone(emptyPerfLifeSpan);
                }
            }
            const perfStartTime = new Date(perfStartTs);
            const perfEndTime = new Date(currEntry.ts);
            if (!dataStart) dataStart = perfStartTime;
            dataEnd = perfEndTime;

            currentLifespan.log.push({
                start: perfStartTime,
                end: perfEndTime,
                players: currEntry.players,
                fxsMemory: currEntry.fxsMemory,
                nodeMemory: currEntry.nodeMemory,
                weightedPerf: perfProcessor(currEntry.perf),
                tickCounts: currEntry.perf.buckets,
            });
        }
    }

    //Push the last lifespan if it's not empty
    if (currentLifespan?.log?.length) {
        lifespans.push(currentLifespan);
    }

    //Filter to only lifespans with data
    lifespans = lifespans.filter((lifespan) => lifespan.log.length);

    return dataStart && dataEnd && lifespans.length ? { dataStart, dataEnd, lifespans } : undefined;
};

/**
 * Get thread display name
 */
const getThreadDisplayName = (thread: string) => {
    switch (thread) {
        case 'svSync':
            return 'Sync';
        case 'svNetwork':
            return 'Network';
        case 'svMain':
            return 'Main';
        default:
            return thread;
    }
};

/**
 * Process the data to return the median player count and uptime in the last X hours
 */
export const getServerStatsData = (lifespans: PerfLifeSpanType[], windowHours: number, apiDataAge: number) => {
    const windowMs = windowHours * 60 * 60 * 1000;
    const windowStart = apiDataAge - windowMs;

    let uptime = 0;
    const playerCounts = [];
    for (const lifespan of lifespans) {
        if (!lifespan.log.length) continue;
        const lifespanEnd = lifespan.log.at(-1)!.end.getTime();
        if (lifespanEnd < windowStart) continue;

        for (const snap of lifespan.log) {
            const snapEnd = snap.end.getTime();
            const snapStart = snap.start.getTime();
            playerCounts.push(snap.players);
            if (snapEnd < windowStart) continue;
            if (snapStart < windowStart) {
                uptime += snapEnd - windowStart;
            } else {
                uptime += snapEnd - snapStart;
            }
        }
    }

    return {
        uptimePct: apiDataAge ? Math.min(100, (uptime / windowMs) * 100) : undefined,
        medianPlayerCount: quantile(playerCounts, 0.5) ?? 0,
    };
};

/**
 * Flattens lifespans into a chronological, downsampled {ts, players} series for simple line/sparkline charts.
 */
export const getPlayerHistoryPoints = (lifespans: PerfLifeSpanType[], windowHours: number, maxPoints: number) => {
    const windowMs = windowHours * 60 * 60 * 1000;
    const windowStart = Date.now() - windowMs;

    const points: { ts: number; players: number }[] = [];
    for (const lifespan of lifespans) {
        for (const snap of lifespan.log) {
            const ts = snap.end.getTime();
            if (ts < windowStart) continue;
            points.push({ ts, players: snap.players });
        }
    }
    points.sort((a, b) => a.ts - b.ts);

    if (points.length <= maxPoints) return points;
    const step = points.length / maxPoints;
    const downsampled: { ts: number; players: number }[] = [];
    for (let i = 0; i < maxPoints; i++) {
        downsampled.push(points[Math.floor(i * step)]);
    }
    return downsampled;
};
