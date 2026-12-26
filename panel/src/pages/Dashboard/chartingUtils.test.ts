import { expect, suite, it } from 'vitest';
import type { SvRtLogFilteredType, SvRtPerfCountsThreadType } from '@shared/otherTypes';
import {
    formatTickBoundary,
    getBucketTicketsEstimatedTime,
    getLifespanLinePoints,
    getMaxPerfTimeGap,
    getMinTickIntervalMarker,
    getPlayersAxisMax,
    getServerStatsData,
    getSlowTicksAxisMax,
    getSlowTickShare,
    getTimeWeightedHistogram,
    layoutRestartLabels,
    processPerfLog,
    type PerfLifeSpanType,
} from './chartingUtils';

suite('getMinTickIntervalMarker', () => {
    it('should return undefined when boundaries array is empty', () => {
        const result = getMinTickIntervalMarker([], 10);
        expect(result).toBeUndefined();
    });

    it('should return undefined when no boundary is less than or equal to minTickInterval', () => {
        const result = getMinTickIntervalMarker([20, 30, 40], 10);
        expect(result).toBeUndefined();
    });

    it('should return the last boundary that is less than or equal to minTickInterval', () => {
        let result = getMinTickIntervalMarker([5, 10, 15], 10);
        expect(result).toBe(10);

        result = getMinTickIntervalMarker([5, 10, 15], 11);
        expect(result).toBe(10);
    });

    it('should stop at first string', () => {
        const result = getMinTickIntervalMarker([5, '+Inf', 15], 10);
        expect(result).toBeUndefined();
    });

    it('should detect if got to infinite without finding the threshold', () => {
        const result = getMinTickIntervalMarker([5, '+Inf'], 10);
        expect(result).toBeUndefined();
    });

    it('should not find any if above all except infinity', () => {
        const result = getMinTickIntervalMarker([5, 10, 15, '+Inf'], 20);
        expect(result).toBeUndefined();
    });

    it('should handle a real case', () => {
        const boundaries = [
            0.001,
            0.002,
            0.004,
            0.006,
            0.008,
            0.01,
            0.015,
            0.02,
            0.03,
            0.05,
            0.07,
            0.1,
            0.15,
            0.25,
            '+Inf',
        ];
        const minTickInterval = 0.05; // 50 ms - svMain
        const result = getMinTickIntervalMarker(boundaries, minTickInterval);
        expect(result).toBe(0.05);
    });
    it('should return undefined when threshold falls between boundaries', () => {
        const boundaries = [
            0.001,
            0.002,
            0.004,
            0.006,
            0.008,
            0.01,
            0.015,
            0.02,
            0.03,
            0.05,
            0.07,
            0.1,
            0.15,
            0.25,
            '+Inf',
        ];
        const minTickInterval = 0.2; // falls between 0.150 and 0.250
        const result = getMinTickIntervalMarker(boundaries, minTickInterval);
        expect(result).toBeUndefined();
    });
});

suite('formatTickBoundary', () => {
    it('should return "+Inf" when input is "+Inf"', () => {
        const result = formatTickBoundary('+Inf');
        expect(result).toBe('+Inf');
    });

    it('should handle negative numbers', () => {
        const result = formatTickBoundary(-50);
        expect(result).toBe('<0 ms');
    });

    it('should handle 0', () => {
        const result = formatTickBoundary(0);
        expect(result).toBe('0 ms');
    });

    it('should return "???" when input is a string that is not "+Inf"', () => {
        const result = formatTickBoundary('notInf');
        expect(result).toBe('???');
    });

    it('should return "<1 ms" when input is a number less than 0.001', () => {
        const result = formatTickBoundary(0.0009);
        expect(result).toBe('<1 ms');
    });

    it('should return the number in milliseconds when input is a number between 0.001 and 1', () => {
        const result = formatTickBoundary(0.5);
        expect(result).toBe('500 ms');
    });

    it('should deal with values >= 1 second', () => {
        let result = formatTickBoundary(1);
        expect(result).toBe('1.00 s');
        result = formatTickBoundary(7.5);
        expect(result).toBe('7.50 s');
        result = formatTickBoundary(10);
        expect(result).toBe('10.0 s');
        result = formatTickBoundary(100);
        expect(result).toBe('100 s');
        result = formatTickBoundary(100.4);
        expect(result).toBe('100 s');
        result = formatTickBoundary(100.5);
        expect(result).toBe('101 s');

        result = formatTickBoundary(1.234);
        expect(result).toBe('1.23 s');
        result = formatTickBoundary(1.239);
        expect(result).toBe('1.24 s');
        result = formatTickBoundary(150);
        expect(result).toBe('150 s');
    });
});

suite('getBucketTicketsEstimatedTime', () => {
    const fnc = getBucketTicketsEstimatedTime;
    it('should return an empty array when boundaries array is empty', () => {
        const result = fnc([]);
        expect(result).toEqual([]);
    });

    it('should return an array with one element when boundaries array contains only one number', () => {
        const result = fnc([10]);
        expect(result).toEqual([5]);
    });

    it('should return an array with the median values when boundaries array contains multiple numbers', () => {
        const result = fnc([10, 20, 30]);
        expect(result).toEqual([5, 15, 25]);
    });

    it('should throw an error when boundaries array contains a string that is not "+Inf"', () => {
        expect(() => fnc([10, 'notInf', 30])).toThrowError('Invalid current value: notInf');
    });

    it('should handle "+Inf" in boundaries array', () => {
        const result = fnc([10, '+Inf']);
        expect(result).toEqual([5, 12.5]); // 10 * 1.25
    });

    it('should handle real values in boundaries array', () => {
        const boundaries = [
            0.001,
            0.002,
            0.004,
            0.006,
            0.008,
            0.01,
            0.015,
            0.02,
            0.03,
            0.05,
            0.07,
            0.1,
            0.15,
            0.25,
            '+Inf',
        ];
        const expected = [
            0.0005, 0.0015, 0.003, 0.005, 0.007, 0.009, 0.0125, 0.0175, 0.025, 0.04, 0.06, 0.085, 0.125, 0.2, 0.3125,
        ];
        const result = fnc(boundaries);
        for (const [i, value] of result.entries()) {
            expect(Math.abs(value - expected[i])).toBeLessThanOrEqual(Number.EPSILON);
        }
    });
});

suite('getTimeWeightedHistogram', () => {
    const bucketEstimatedAverageTimes = [1, 5, 50];

    it('should return an array of the same length as freqs', () => {
        const bucketCounts = [1, 0, 0];
        const result = getTimeWeightedHistogram(bucketCounts, bucketEstimatedAverageTimes);
        expect(result.length).toEqual(bucketCounts.length);
    });

    it('should correctly calculate the time-weighted histogram', () => {
        let bucketCounts = [1, 0, 0];
        let result = getTimeWeightedHistogram(bucketCounts, bucketEstimatedAverageTimes);
        expect(result).toEqual([1, 0, 0]);

        bucketCounts = [0, 0, 1];
        result = getTimeWeightedHistogram(bucketCounts, bucketEstimatedAverageTimes);
        expect(result).toEqual([0, 0, 1]);

        bucketCounts = [100, 0, 100];
        result = getTimeWeightedHistogram(bucketCounts, bucketEstimatedAverageTimes);
        //For total count of 200, result should be 100x1s + 0*5s + 100x50s = 5100s
        expect(result).toEqual([100 / 5100, 0 / 2550, 5000 / 5100]);

        bucketCounts = [80, 150, 5];
        result = getTimeWeightedHistogram(bucketCounts, bucketEstimatedAverageTimes);
        //For total count of 235, result should be 80x1s + 150*5s + 5x50s = 1080s
        const expected = [(80 * 1) / 1080, (150 * 5) / 1080, (5 * 50) / 1080];
        for (const [i, value] of result.entries()) {
            expect(Math.abs(value - expected[i])).toBeLessThanOrEqual(Number.EPSILON);
        }
    });

    it('the sum of values should be 1', () => {
        const randBucketEstimatedAverageTimes = [
            Math.floor(Math.random() * 100),
            Math.floor(Math.random() * 100),
            Math.floor(Math.random() * 100),
            Math.floor(Math.random() * 100),
            Math.floor(Math.random() * 100),
        ];
        const bucketCounts = [
            Math.floor(Math.random() * 100),
            Math.floor(Math.random() * 100),
            Math.floor(Math.random() * 100),
            Math.floor(Math.random() * 100),
            Math.floor(Math.random() * 100),
        ];
        const result = getTimeWeightedHistogram(bucketCounts, randBucketEstimatedAverageTimes);
        const sum = result.reduce((acc, val) => acc + val, 0);
        expect(Math.abs(sum - 1)).toBeLessThanOrEqual(Number.EPSILON);
    });

    it('should handle freqs with non-number values', () => {
        const bucketCounts = [5, 'notANumber', 5];
        const result = getTimeWeightedHistogram(bucketCounts as any, bucketEstimatedAverageTimes);
        expect(result).toEqual([5 / 255, 0 / 255, 250 / 255]);
    });
});

suite('processPerfLog', () => {
    type PerfProcessorType = (perfLog: SvRtPerfCountsThreadType) => number[];
    const minuteMs = 60 * 1000;
    const perfTestResp = Symbol('perfTestResp');
    const perfProcessor: PerfProcessorType = () => perfTestResp as any as number[];
    const perfData: SvRtPerfCountsThreadType = { count: 9999, sum: 9999, buckets: [1, 2, 3] };
    const initialEpoch = new Date('2024-01-01').getTime();

    it('returns undefined for non-array input', () => {
        expect(processPerfLog(undefined as unknown as SvRtLogFilteredType, perfProcessor)).toBeUndefined();
        expect(processPerfLog({} as unknown as SvRtLogFilteredType, perfProcessor)).toBeUndefined();
        expect(processPerfLog([] as SvRtLogFilteredType, perfProcessor)).toBeUndefined();
    });

    suite('should overall work', () => {
        const perfLog: SvRtLogFilteredType = [
            { type: 'svBoot', ts: initialEpoch, duration: 55 },
            { type: 'data', ts: initialEpoch + minuteMs, players: 10, fxsMemory: 100, nodeMemory: 200, perf: perfData },
            {
                type: 'data',
                ts: initialEpoch + minuteMs * 5,
                players: 20,
                fxsMemory: 200,
                nodeMemory: 300,
                perf: perfData,
            },
            { type: 'svClose', ts: initialEpoch + minuteMs * 6, reason: 'test' },
        ];

        const result = processPerfLog(perfLog, perfProcessor);
        expect(result).toBeDefined();
        const { dataStart, dataEnd, lifespans } = result!;
        it('should have general structure', () => {
            expect(lifespans.length).toBe(1);
            expect(lifespans[0].bootDuration).toBe(55);
            expect(lifespans[0].log.length).toBe(2);
            expect(lifespans[0].closeReason).toBe('test');
        });
        it('should detect the start and stop time', () => {
            expect(dataStart).toEqual(new Date(initialEpoch));
            expect(dataEnd).toEqual(new Date(initialEpoch + minuteMs * 5));
        });
        const firstLifeSpan = lifespans[0];
        const firstSnap = firstLifeSpan.log[0];
        const secondSnap = firstLifeSpan.log[1];
        it('should detect the first snap correctly', () => {
            expect(firstSnap.players).toBe(10);
            expect(firstSnap.fxsMemory).toBe(100);
            expect(firstSnap.nodeMemory).toBe(200);
            expect(firstSnap.weightedPerf).toBe(perfTestResp);
            expect(firstSnap.start).toEqual(new Date(perfLog[0].ts));
            expect(firstSnap.end).toEqual(new Date(perfLog[1].ts));
        });
        it('should detect the second snap correctly', () => {
            expect(secondSnap.players).toBe(20);
            expect(secondSnap.fxsMemory).toBe(200);
            expect(secondSnap.nodeMemory).toBe(300);
            expect(secondSnap.weightedPerf).toBe(perfTestResp);
            expect(secondSnap.start).toEqual(new Date(perfLog[1].ts));
            expect(secondSnap.end).toEqual(new Date(perfLog[2].ts));
        });
    });

    suite('svBoot', () => {
        it('should close pending lifespans', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'data', ts: initialEpoch, players: 10, fxsMemory: 100, nodeMemory: 200, perf: perfData },
                { type: 'svBoot', ts: initialEpoch + minuteMs, duration: 55 },
                {
                    type: 'data',
                    ts: initialEpoch + minuteMs * 5,
                    players: 20,
                    fxsMemory: 200,
                    nodeMemory: 300,
                    perf: perfData,
                },
                { type: 'svClose', ts: initialEpoch + minuteMs * 6, reason: 'test' },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans.length).toBe(2);
            expect(lifespans[0].bootDuration).toBeUndefined();
            expect(lifespans[0].closeReason).toBeUndefined();
            expect(lifespans[1].bootDuration).toBe(55);
            expect(lifespans[1].closeReason).toBe('test');
        });

        it('should ignore duplicated svBoot', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'data', ts: initialEpoch, players: 10, fxsMemory: 100, nodeMemory: 200, perf: perfData },
                { type: 'svBoot', ts: initialEpoch, duration: 44 },
                { type: 'svBoot', ts: initialEpoch + minuteMs, duration: 55 },
                {
                    type: 'data',
                    ts: initialEpoch + minuteMs * 5,
                    players: 20,
                    fxsMemory: 200,
                    nodeMemory: 300,
                    perf: perfData,
                },
                { type: 'svClose', ts: initialEpoch + minuteMs * 6, reason: 'test' },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans.length).toBe(2);
            expect(lifespans[0].bootDuration).toBeUndefined();
            expect(lifespans[0].closeReason).toBeUndefined();
            expect(lifespans[1].bootDuration).toBe(55);
            expect(lifespans[1].closeReason).toBe('test');
        });
    });

    suite('svClose', () => {
        it('should ignore svClose without previous data', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'svClose', ts: initialEpoch, reason: 'test' },
                {
                    type: 'data',
                    ts: initialEpoch + minuteMs * 6,
                    players: 10,
                    fxsMemory: 100,
                    nodeMemory: 200,
                    perf: perfData,
                },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans.length).toBe(1);
            expect(lifespans[0].closeReason).toBeUndefined();
            expect(lifespans[0].log.length).toBe(1);
        });

        it('should ignore duplicated svClose', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'svBoot', ts: initialEpoch, duration: 55 },
                {
                    type: 'data',
                    ts: initialEpoch + minuteMs,
                    players: 10,
                    fxsMemory: 100,
                    nodeMemory: 200,
                    perf: perfData,
                },
                { type: 'svClose', ts: initialEpoch + minuteMs * 6, reason: 'test' },
                { type: 'svClose', ts: initialEpoch + minuteMs * 7, reason: 'test' },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans.length).toBe(1);
            expect(lifespans[0].bootDuration).toBe(55);
            expect(lifespans[0].closeReason).toBe('test');
        });

        it('should close pending lifespans', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'data', ts: initialEpoch, players: 10, fxsMemory: 100, nodeMemory: 200, perf: perfData },
                { type: 'svClose', ts: initialEpoch + minuteMs, reason: 'test' },
                {
                    type: 'data',
                    ts: initialEpoch + minuteMs * 6,
                    players: 10,
                    fxsMemory: 100,
                    nodeMemory: 200,
                    perf: perfData,
                },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans.length).toBe(2);
            expect(lifespans[0].closeReason).toBe('test');
            expect(lifespans[1].log.length).toBe(1);
            expect(lifespans[1].closeReason).toBeUndefined();
        });
    });

    suite('svData', () => {
        it('break lifespan if gap in data above 15 mins', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'data', ts: initialEpoch, players: 10, fxsMemory: 100, nodeMemory: 200, perf: perfData },
                {
                    type: 'data',
                    ts: initialEpoch + minuteMs * 16,
                    players: 20,
                    fxsMemory: 200,
                    nodeMemory: 300,
                    perf: perfData,
                },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans.length).toBe(2);
            expect(lifespans[0].log.length).toBe(1);
            expect(lifespans[1].log.length).toBe(1);
        });

        it('should default start to be 1 min old if svBoot is above 15 mins old', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'svBoot', ts: initialEpoch - minuteMs * 16, duration: 55 },
                { type: 'data', ts: initialEpoch, players: 10, fxsMemory: 100, nodeMemory: 200, perf: perfData },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans.length).toBe(1);
            expect(lifespans[0].log.length).toBe(1);
            expect(lifespans[0].log[0].start).toEqual(new Date(initialEpoch - minuteMs));
        });

        it('should default for the start of data to be 1 min ago', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'data', ts: initialEpoch, players: 10, fxsMemory: 100, nodeMemory: 200, perf: perfData },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans[0].log[0].start).toEqual(new Date(initialEpoch - minuteMs));
        });

        it('should default data start time to svBoot if less than 15 mins old', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'svBoot', ts: initialEpoch, duration: 55 },
                {
                    type: 'data',
                    ts: initialEpoch + minuteMs * 5,
                    players: 10,
                    fxsMemory: 100,
                    nodeMemory: 200,
                    perf: perfData,
                },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans[0].log[0].start).toEqual(new Date(initialEpoch));
        });
    });

    suite('downsampled history', () => {
        const hourMs = 60 * minuteMs;
        const makeData = (ts: number) =>
            ({ type: 'data', ts, players: 1, fxsMemory: 100, nodeMemory: 5, perf: perfData }) as const;

        it('keeps 15 and 30 min snaps in the same lifespan based on their age', () => {
            const now = initialEpoch + 40 * hourMs;
            const perfLog: SvRtLogFilteredType = [
                { type: 'svBoot', ts: now - 30.4 * hourMs, duration: 55 },
                makeData(now - 30 * hourMs),
                makeData(now - 29.5 * hourMs),
                makeData(now - 29 * hourMs + 5 * minuteMs),
                { type: 'svClose', ts: now - 29 * hourMs + 6 * minuteMs, reason: 'test' },
                makeData(now - 20 * hourMs),
                makeData(now - 20 * hourMs + 16 * minuteMs),
            ];
            const { lifespans } = processPerfLog(perfLog, perfProcessor, now)!;
            expect(lifespans.map((l) => l.log.length)).toEqual([3, 2]);
            expect(lifespans[0].log[0].start.getTime()).toBe(now - 30.4 * hourMs);
            expect(lifespans[0].log[1].start.getTime()).toBe(now - 30 * hourMs);
        });

        it('still breaks on gaps bigger than the resolution', () => {
            const now = initialEpoch + 40 * hourMs;
            const perfLog = [makeData(now - 30 * hourMs), makeData(now - 29 * hourMs)];
            expect(processPerfLog(perfLog, perfProcessor, now)!.lifespans.length).toBe(2);
        });

        it('should calculate the full uptime', () => {
            const now = initialEpoch + 40 * hourMs;
            const perfLog: SvRtLogFilteredType = [];
            for (let age = 26 * hourMs; age > 12 * hourMs; age -= 16 * minuteMs) perfLog.push(makeData(now - age));
            for (let age = 12 * hourMs; age >= 0; age -= 5 * minuteMs) perfLog.push(makeData(now - age));
            const { lifespans } = processPerfLog(perfLog, perfProcessor, now)!;
            expect(getServerStatsData(lifespans, 24, now).uptimePct).toBeCloseTo(100, 5);
        });

        it('increases the max gap with age', () => {
            expect(getMaxPerfTimeGap(0)).toBe(15 * minuteMs);
            expect(getMaxPerfTimeGap(13 * hourMs)).toBe(25 * minuteMs);
            expect(getMaxPerfTimeGap(25 * hourMs)).toBe(40 * minuteMs);
            expect(getMaxPerfTimeGap(500 * hourMs)).toBe(40 * minuteMs);
        });
    });

    suite('should handle filtering', () => {
        it('no lifespans if no data', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'svBoot', ts: initialEpoch, duration: 55 },
                { type: 'svClose', ts: initialEpoch + minuteMs * 6, reason: 'test' },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeUndefined();
        });

        it('filters out lifespans with no data', () => {
            const perfLog: SvRtLogFilteredType = [
                { type: 'svBoot', ts: initialEpoch, duration: 55 },
                {
                    type: 'data',
                    ts: initialEpoch + minuteMs,
                    players: 10,
                    fxsMemory: 100,
                    nodeMemory: 200,
                    perf: perfData,
                },
                { type: 'svClose', ts: initialEpoch + minuteMs * 6, reason: 'test' },
                { type: 'svBoot', ts: initialEpoch + minuteMs * 10, duration: 55 },
                { type: 'svClose', ts: initialEpoch + minuteMs * 15, reason: 'test' },
            ];
            const result = processPerfLog(perfLog, perfProcessor);
            expect(result).toBeDefined();
            const { dataStart, dataEnd, lifespans } = result!;
            expect(lifespans.length).toBe(1);
            expect(dataStart).toEqual(new Date(initialEpoch));
            expect(dataEnd).toEqual(new Date(initialEpoch + minuteMs));
        });
    });
});

suite('getServerStatsData', () => {
    const hourMs = 60 * 60 * 1000;
    const minuteMs = 60 * 1000;
    const now = new Date('2024-06-01T12:00:00Z').getTime();

    const makeSnap = (startOffset: number, endOffset: number, players: number) => ({
        start: new Date(now + startOffset),
        end: new Date(now + endOffset),
        players,
        fxsMemory: null,
        nodeMemory: null,
        weightedPerf: [],
        tickCounts: [],
    });

    const makeLifespan = (
        snaps: ReturnType<typeof makeSnap>[],
        opts?: Partial<PerfLifeSpanType>,
    ): PerfLifeSpanType => ({
        bootDuration: undefined,
        closeReason: undefined,
        log: snaps,
        ...opts,
    });

    it('should return 0 median and undefined uptime with empty lifespans', () => {
        const result = getServerStatsData([], 24, 0);
        expect(result.medianPlayerCount).toBe(0);
        expect(result.uptimePct).toBeUndefined();
    });

    it('should return undefined uptime when apiDataAge is 0', () => {
        const lifespans = [makeLifespan([makeSnap(-2 * hourMs, -1 * hourMs, 10)])];
        const result = getServerStatsData(lifespans, 24, 0);
        expect(result.uptimePct).toBeUndefined();
    });

    it('should calculate 100% uptime when server was up the entire window', () => {
        const windowHours = 1;
        const snaps = [makeSnap(-1 * hourMs, 0, 10)];
        const lifespans = [makeLifespan(snaps)];
        const result = getServerStatsData(lifespans, windowHours, now);
        expect(result.uptimePct).toBeCloseTo(100, 0);
    });

    it('should calculate partial uptime correctly', () => {
        const windowHours = 2;
        // Server was only up for the last 1 hour of a 2 hour window
        const snaps = [makeSnap(-1 * hourMs, 0, 10)];
        const lifespans = [makeLifespan(snaps)];
        const result = getServerStatsData(lifespans, windowHours, now);
        expect(result.uptimePct).toBeCloseTo(50, 0);
    });

    it('should calculate median player count across all snaps', () => {
        const snaps = [
            makeSnap(-5 * hourMs, -4 * hourMs, 5),
            makeSnap(-4 * hourMs, -3 * hourMs, 10),
            makeSnap(-3 * hourMs, -2 * hourMs, 15),
            makeSnap(-2 * hourMs, -1 * hourMs, 20),
            makeSnap(-1 * hourMs, 0, 25),
        ];
        const lifespans = [makeLifespan(snaps)];
        const result = getServerStatsData(lifespans, 24, now);
        expect(result.medianPlayerCount).toBe(15);
    });

    it('should handle snap that partially overlaps the window start', () => {
        const windowHours = 1;
        // Snap starts 30min before window, ends at window start
        // So only 0ms of this snap is within the window... but ended at windowStart so 0 contribution
        // Snap from -30min to 0 is fully within the 1h window
        const snaps = [
            makeSnap(-90 * minuteMs, -60 * minuteMs, 5), // entirely before window
            makeSnap(-30 * minuteMs, 0, 10), // fully within window
        ];
        const lifespans = [makeLifespan(snaps)];
        const result = getServerStatsData(lifespans, windowHours, now);
        // window is last 1h, snap[-30m, 0] = 30min out of 60min = 50%
        expect(result.uptimePct).toBeCloseTo(50, 0);
        // both snaps counted for player median
        expect(result.medianPlayerCount).toBe(7.5);
    });

    it('should skip lifespans that ended before the window', () => {
        const windowHours = 1;
        const oldLifespan = makeLifespan([makeSnap(-10 * hourMs, -9 * hourMs, 100)]);
        const recentLifespan = makeLifespan([makeSnap(-30 * minuteMs, 0, 10)]);
        const result = getServerStatsData([oldLifespan, recentLifespan], windowHours, now);
        // only the recent lifespan counts
        expect(result.medianPlayerCount).toBe(10);
        expect(result.uptimePct).toBeCloseTo(50, 0);
    });

    it('should handle multiple lifespans within the window', () => {
        const windowHours = 2;
        const lifespan1 = makeLifespan([makeSnap(-2 * hourMs, -1.5 * hourMs, 10)]);
        const lifespan2 = makeLifespan([makeSnap(-1 * hourMs, -0.5 * hourMs, 20)]);
        const result = getServerStatsData([lifespan1, lifespan2], windowHours, now);
        expect(result.medianPlayerCount).toBe(15);
        // 30min + 30min = 1h out of 2h = 50%
        expect(result.uptimePct).toBeCloseTo(50, 0);
    });

    it('should cap uptime at 100%', () => {
        const windowHours = 1;
        // Two overlapping lifespans that together exceed the window
        const snaps1 = [makeSnap(-1 * hourMs, 0, 10)];
        const snaps2 = [makeSnap(-1 * hourMs, 0, 10)];
        const result = getServerStatsData([makeLifespan(snaps1), makeLifespan(snaps2)], windowHours, now);
        expect(result.uptimePct).toBe(100);
    });

    it('should clamp partial-overlap snap start to window start', () => {
        const windowHours = 1;
        // Snap starts 30min before window (1.5h ago), ends 30min into window (30min ago)
        const snaps = [makeSnap(-90 * minuteMs, -30 * minuteMs, 10)];
        const lifespans = [makeLifespan(snaps)];
        const result = getServerStatsData(lifespans, windowHours, now);
        // windowStart = now - 1h. Snap goes from -90min to -30min.
        // Within window: windowStart(-60min) to -30min = 30min. So 30/60 = 50%
        expect(result.uptimePct).toBeCloseTo(50, 0);
    });
});

suite('getSlowTickShare', () => {
    const bucketTimes = [0.001, 0.06, 0.3];
    const makeSnap = (seconds: number, tickCounts: number[]) => ({
        start: new Date(0),
        end: new Date(seconds * 1000),
        tickCounts,
    });

    it('is relative to real time, not to the time spent processing', () => {
        //single 300ms hitch during 60s of an idle server
        const snap = makeSnap(60, [1199, 0, 1]);
        expect(getSlowTickShare(snap, bucketTimes, 1, 0.05)).toBeCloseTo(0.3 / 60, 5);
    });

    it('shows a fully overloaded server as such', () => {
        const snap = makeSnap(300, [0, 0, 1000]);
        expect(getSlowTickShare(snap, bucketTimes, 1, 0.05)).toBe(1);
    });

    it('only counts from the requested bucket', () => {
        const snap = makeSnap(60, [500, 100, 10]);
        expect(getSlowTickShare(snap, bucketTimes, 1, 0.05)).toBeCloseTo(9 / 60, 5);
        expect(getSlowTickShare(snap, bucketTimes, 2, 0.05)).toBeCloseTo(3 / 60, 5);
    });

    it('is not inflated when the ticks cover more than the snap duration', () => {
        //1h of ticks in a snap with the default start of 1 min ago
        const snap = makeSnap(60, [71_990, 0, 10]);
        expect(getSlowTickShare(snap, bucketTimes, 1, 0.05)).toBeCloseTo(3 / 3600, 5);
    });

    it('handles empty snaps', () => {
        expect(getSlowTickShare(makeSnap(0, []), bucketTimes, 1, 0.05)).toBe(0);
    });
});

suite('axis limits', () => {
    it('should have a minimum players axis but still fit busy servers', () => {
        expect(getPlayersAxisMax(0)).toBe(10);
        expect(getPlayersAxisMax(3)).toBe(10);
        expect(getPlayersAxisMax(10)).toBe(15);
        expect(getPlayersAxisMax(200)).toBe(205);
    });

    it('should have a minimum slow ticks axis but still fit the spikes', () => {
        expect(getSlowTicksAxisMax(0)).toBe(0.05);
        expect(getSlowTicksAxisMax(0.01)).toBe(0.05);
        expect(getSlowTicksAxisMax(0.4)).toBeCloseTo(0.46, 5);
        expect(getSlowTicksAxisMax(1)).toBe(1);
    });
});

suite('getLifespanLinePoints', () => {
    const makeSnap = (start: number, end: number) => ({
        start: new Date(start),
        end: new Date(end),
        players: 2,
        fxsMemory: null,
        nodeMemory: null,
        weightedPerf: [],
        tickCounts: [],
    });

    it('makes sessions with a single snap drawable', () => {
        const points = getLifespanLinePoints([makeSnap(100, 200)]);
        expect(points.map((p) => p.end.getTime())).toEqual([100, 200]);
        expect(points.map((p) => p.players)).toEqual([2, 2]);
    });

    it('does not change the source log', () => {
        const log = [makeSnap(100, 200), makeSnap(200, 300)];
        expect(getLifespanLinePoints(log).length).toBe(3);
        expect(log.length).toBe(2);
        expect(log[0].end.getTime()).toBe(200);
        expect(getLifespanLinePoints([])).toEqual([]);
    });
});

suite('layoutRestartLabels', () => {
    const measureText = (text: string) => text.length * 5;
    const layout = (markers: [number, string][], width = 1000) =>
        layoutRestartLabels(
            markers.map(([x, reason]) => ({ x, reason })),
            width,
            measureText,
        );

    it('keeps labels that fit', () => {
        const result = layout([
            [10, 'admin request'],
            [300, 'scheduled restart'],
        ]);
        expect(result.map((l) => [l.x, l.text])).toEqual([
            [10, 'admin request'],
            [300, 'scheduled restart'],
        ]);
    });

    it('merges the ones that overlap', () => {
        const sameReason = layout([
            [10, 'admin request'],
            [30, 'admin request'],
        ]);
        expect(sameReason.map((l) => l.text)).toEqual(['admin request ×2']);
        const mixed = layout([
            [10, 'admin request'],
            [30, 'crash'],
        ]);
        expect(mixed.map((l) => l.text)).toEqual(['2 restarts']);
    });

    it('never overlaps nor overflows, and accounts for every restart', () => {
        const markers: [number, string][] = [];
        for (let i = 0; i < 60; i++) {
            markers.push([(i * 137) % 600, i % 7 ? 'admin request' : 'scheduled restart at 12:00']);
        }
        const result = layout(markers, 600);
        expect(result.reduce((acc, l) => acc + l.count, 0)).toBe(60);
        for (const [i, label] of result.entries()) {
            expect(label.x).toBeGreaterThanOrEqual(0);
            expect(label.x + label.width).toBeLessThanOrEqual(600);
            if (i > 0) expect(label.x).toBeGreaterThan(result[i - 1].x + result[i - 1].width);
        }
    });

    it('moves labels back inside the chart, merging if required', () => {
        expect(layout([[990, 'admin request']])[0].x).toBe(935);
        const merged = layout([
            [900, 'admin request'],
            [990, 'admin request'],
        ]);
        expect(merged.map((l) => l.count)).toEqual([2]);
    });

    it('handles no restarts', () => {
        expect(layout([])).toEqual([]);
    });
});
