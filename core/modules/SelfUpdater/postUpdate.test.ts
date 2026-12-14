import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const env = vi.hoisted(() => ({ txaVersion: '1.0.0', profileSubPath: (..._parts: string[]): string => '' }));
vi.mock('@core/globalData', () => ({ txEnv: env }));

const { detectVersionChange, getRecentUpdate, LAST_UPDATE_NOTICE_MS } = await import('./postUpdate');

describe('detectVersionChange', () => {
    let dir: string;
    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sxpanel-postupdate-'));
        env.profileSubPath = (...parts: string[]) => path.join(dir, ...parts);
    });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    it('records the first boot without reporting an update', () => {
        env.txaVersion = '1.0.0';
        expect(detectVersionChange()).toEqual({ lastUpdate: undefined, isNew: false });
        expect(detectVersionChange().isNew).toBe(false);
    });

    it('reports an update once, then keeps it as the last update', () => {
        env.txaVersion = '1.0.0';
        detectVersionChange();
        env.txaVersion = '1.1.0';
        const first = detectVersionChange();
        expect(first.isNew).toBe(true);
        expect(first.lastUpdate).toMatchObject({ from: '1.0.0', to: '1.1.0', isRollback: false });

        const second = detectVersionChange();
        expect(second.isNew).toBe(false);
        expect(second.lastUpdate).toEqual(first.lastUpdate);
    });

    it('flags a downgrade as a rollback', () => {
        env.txaVersion = '1.1.0';
        detectVersionChange();
        env.txaVersion = '1.0.0';
        expect(detectVersionChange().lastUpdate?.isRollback).toBe(true);
    });

    it('only shows recent updates', () => {
        const update = { from: '1.0.0', to: '1.1.0', isRollback: false, ts: Date.now() };
        expect(getRecentUpdate(update)).toBe(update);
        expect(getRecentUpdate({ ...update, ts: Date.now() - LAST_UPDATE_NOTICE_MS - 1 })).toBeUndefined();
    });
});
