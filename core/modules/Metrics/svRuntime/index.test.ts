import { afterEach, beforeEach, expect, it, suite, vi } from 'vitest';

const { fetchRawPerfData } = vi.hoisted(() => ({ fetchRawPerfData: vi.fn() }));
vi.mock('./perfUtils', async (importOriginal) => ({
    ...(await importOriginal<typeof import('./perfUtils')>()),
    fetchRawPerfData,
    fetchFxsMemory: vi.fn(async () => 1234),
}));
vi.mock('@lib/fxserver/httpHealthCheck', () => ({
    getDisplayPlayerCount: () => 2,
    isHttpHealthCheckDisabled: () => false,
}));
vi.mock('node:fs/promises', () => ({ default: { readFile: vi.fn(async () => '{}'), writeFile: vi.fn() } }));

import SvRuntimeMetrics from './index';

suite('SvRuntimeMetrics collectStats', () => {
    const threadPerf = { count: 1000, sum: 1, buckets: Array(15).fill(10) };
    const perfData = {
        perfBoundaries: [...Array(14).keys()].map((i) => i + 1),
        perfMetrics: { svMain: threadPerf, svNetwork: threadPerf, svSync: threadPerf },
    };
    let metrics: any;
    let fxRunner: { child: any };

    beforeEach(() => {
        vi.useFakeTimers();
        fxRunner = { child: { pid: 1, mutex: 'first', isAlive: true, netEndpoint: '127.0.0.1:30120' } };
        vi.stubGlobal('txEnv', { profileSubPath: () => '/fake/stats.json' });
        vi.stubGlobal('txDevEnv', {});
        vi.stubGlobal('txManager', { txRuntime: { perfCollectionTime: { count: vi.fn() } } });
        vi.stubGlobal('txCore', {
            fxRunner,
            fxMonitor: { status: { health: 'ONLINE', uptime: 60_000 } },
            webServer: { webSocket: { pushRefresh: vi.fn() } },
        });
        metrics = new SvRuntimeMetrics();
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    const getLogTypes = () => metrics.getFullStatsLog().map((entry: any) => entry.type);

    it('logs data while the server is running', async () => {
        fetchRawPerfData.mockResolvedValueOnce(perfData);
        await metrics.collectStats();
        expect(getLogTypes()).toEqual(['data']);
    });

    it('discards the data if the server closed during the collection', async () => {
        metrics.logServerBoot(10);
        fetchRawPerfData.mockResolvedValueOnce(perfData);
        await metrics.collectStats();
        fetchRawPerfData.mockImplementationOnce(async () => {
            fxRunner.child = undefined;
            metrics.logServerClose('admin request');
            return perfData;
        });
        await metrics.collectStats();
        expect(getLogTypes()).toEqual(['svBoot', 'data', 'svClose']);
    });

    it('discards the data if the server restarted during the collection', async () => {
        fetchRawPerfData.mockImplementationOnce(async () => {
            fxRunner.child = { ...fxRunner.child, mutex: 'second' };
            return perfData;
        });
        await metrics.collectStats();
        expect(getLogTypes()).toEqual([]);
    });
});
