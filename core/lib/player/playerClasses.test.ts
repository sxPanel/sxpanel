import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServerPlayer } from './playerClasses';
import type FxPlayerlist from '@modules/FxPlayerlist';
import type { DatabasePlayerType } from '@modules/Database/databaseTypes';

const LICENSE = 'a'.repeat(40);
const makeDbPlayer = (): DatabasePlayerType => ({
    license: LICENSE as DatabasePlayerType['license'],
    ids: [`license:${LICENSE}`],
    hwids: [],
    displayName: 'Tester',
    pureName: 'tester',
    playTime: 10,
    tsLastConnection: 1,
    tsJoined: 1,
    nameHistory: ['Tester'],
});

describe('ServerPlayer offline dbData cache', () => {
    let findOne: ReturnType<typeof vi.fn>;
    let update: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        vi.useFakeTimers();
        findOne = vi.fn(() => makeDbPlayer());
        update = vi.fn((_license: string, src: object) => ({ ...makeDbPlayer(), ...src }));
        vi.stubGlobal('txCore', {
            database: {
                isReady: true,
                players: { findOne, update, register: vi.fn() },
                actions: { findMany: vi.fn(() => []) },
            },
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    const connect = () => {
        const fxPlayerlist = { dispatchInitialPlayerData: vi.fn() } as unknown as FxPlayerlist;
        return new ServerPlayer(
            1,
            { name: 'Tester', ids: [`license:${LICENSE}`], hwids: [] },
            fxPlayerlist,
            'MUTEX',
            0,
        );
    };

    it('keeps dbData while connected, wipes it on disconnect', () => {
        const player = connect();
        expect(player.isRegistered).toBe(true);
        expect(player.dbData).not.toBe(false);
        player.disconnect();
        expect(player.dbData).toBe(false);
    });

    it('drops reloaded dbData of a disconnected player after the cache period', () => {
        const player = connect();
        player.disconnect();

        expect(player.getDbData()).toMatchObject({ license: LICENSE });
        expect(player.dbData).not.toBe(false);
        vi.advanceTimersByTime(120_000);
        expect(player.dbData).toBe(false);

        //and it still reloads on demand
        expect(player.getDbData()).toMatchObject({ license: LICENSE });
    });

    it('drops dbData written to a disconnected player after the cache period', () => {
        const player = connect();
        player.disconnect();
        player.mutateDbData({ notes: { text: 'hi', lastAdmin: 'a', tsLastEdit: 1 } });
        expect(player.dbData).not.toBe(false);
        vi.advanceTimersByTime(120_000);
        expect(player.dbData).toBe(false);
    });

    it('does not copy upstream syncs into disconnected instances', () => {
        const player = connect();
        player.disconnect();
        player.syncUpstreamDbData(makeDbPlayer());
        expect(player.dbData).toBe(false);
    });

    it('never expires a connected player', () => {
        const player = connect();
        player.mutateDbData({ notes: { text: 'kept', lastAdmin: 'a', tsLastEdit: 1 } });
        vi.advanceTimersByTime(10 * 60_000);
        expect(player.dbData).toMatchObject({ notes: { text: 'kept' } });
    });
});
