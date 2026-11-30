import { describe, expect, it } from 'vitest';
import {
    CCLOG_MERGE_WINDOW,
    CCLOG_RETENTION,
    CCLOG_SIZE_LIMIT,
    appendConfigChangelog,
    truncateConfigChangelog,
} from './changelog';

describe('config changelog', () => {
    const now = Date.now();

    it('merges back-to-back saves by the same admin', () => {
        let log = appendConfigChangelog([], { author: 'a', ts: now, keys: ['banlist.templates'] });
        log = appendConfigChangelog(log, { author: 'a', ts: now + 60_000, keys: ['banlist.templates', 'x.y'] });
        expect(log).toEqual([{ author: 'a', ts: now + 60_000, keys: ['banlist.templates', 'x.y'] }]);
    });

    it('keeps separate entries for other admins or after the merge window', () => {
        let log = appendConfigChangelog([], { author: 'a', ts: now, keys: ['k1'] });
        log = appendConfigChangelog(log, { author: 'b', ts: now + 1, keys: ['k2'] });
        log = appendConfigChangelog(log, { author: 'b', ts: now + 2 + CCLOG_MERGE_WINDOW, keys: ['k3'] });
        expect(log.map((e) => e.keys)).toEqual([['k1'], ['k2'], ['k3']]);
    });

    it('drops entries older than the retention and caps the size', () => {
        const old = { author: 'a', ts: now - CCLOG_RETENTION - 1, keys: ['old'] };
        const many = Array.from({ length: CCLOG_SIZE_LIMIT + 5 }, (_, i) => ({ author: `a${i}`, ts: now, keys: [] }));
        const result = truncateConfigChangelog([old, ...many]);
        expect(result).toHaveLength(CCLOG_SIZE_LIMIT);
        expect(result.at(-1)?.author).toBe(`a${CCLOG_SIZE_LIMIT + 4}`);
    });
});
