const v8 = require('node:v8');
const { setInterval } = require('node:timers');

const megabyte = 1024 * 1024;
const reportIntervalMs = 30_000;
const heapCheckIntervalMs = 5_000;
const heapChangeThreshold = 0.1;
let lastReportTime = 0;
let lastHeapSize = 0;
setInterval(() => {
    try {
        const now = Date.now();
        const { used_heap_size, heap_size_limit } = v8.getHeapStatistics();
        //Relative change since the last report. A zero baseline (first run) counts as a change.
        const diffPct = lastHeapSize > 0 ? Math.abs(used_heap_size - lastHeapSize) / lastHeapSize : Infinity;
        if (now - lastReportTime >= reportIntervalMs || diffPct >= heapChangeThreshold) {
            lastReportTime = now;
            lastHeapSize = used_heap_size;
            PrintStructuredTrace(
                JSON.stringify({
                    type: 'txAdminLogNodeHeap',
                    used: parseFloat((used_heap_size / megabyte).toFixed(2)),
                    limit: parseFloat((heap_size_limit / megabyte).toFixed(2)),
                }),
            );
        }
    } catch (error) {
        const msg = `Error reporting heap: ${error.message}`;
        console.log(`^5[sxPanel]^1${msg}^0`);
    }
}, heapCheckIntervalMs);
