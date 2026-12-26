import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import lodash from 'lodash';
import WhitelistDao from '@modules/Database/dao/whitelist';
import type { DatabaseWhitelistApplicationType, DatabaseWhitelistEntryType } from '@modules/Database/databaseTypes';
import { approveApplicationsByIdentifier, approveWhitelistRequest, denyWhitelistRequest } from './requestActions';

vi.mock('./webhooks', () => ({ dispatchWhitelistWebhooks: vi.fn().mockResolvedValue(undefined) }));
vi.mock('./WhitelistService', () => ({ getActiveWorkflow: () => ({ id: 'default' }) }));

const license = 'a'.repeat(40);
const makeApp = (over: Partial<DatabaseWhitelistApplicationType>): DatabaseWhitelistApplicationType => ({
    id: 'R0001',
    license,
    status: 'pending',
    workflowId: 'default',
    playerDisplayName: 'Tester',
    playerPureName: 'tester',
    tsCreated: 1,
    tsLastAttempt: 1,
    ...over,
});

describe('whitelist request actions', () => {
    let data: {
        whitelistEntries: DatabaseWhitelistEntryType[];
        whitelistApplications: DatabaseWhitelistApplicationType[];
        whitelistEvents: unknown[];
    };
    let dao: WhitelistDao;
    const statusOf = (id: string) => data.whitelistApplications.find((a) => a.id === id)?.status;

    beforeEach(() => {
        data = { whitelistEntries: [], whitelistApplications: [], whitelistEvents: [] };
        const obj = { data, chain: lodash.chain(data) };
        dao = new WhitelistDao({ obj, isReady: true, writeFlag: vi.fn() } as any);
        vi.stubGlobal('txCore', { database: { whitelist: dao }, fxRunner: { sendEvent: vi.fn() } });
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('approves the pending request when the player has an older decided one', () => {
        data.whitelistApplications.push(makeApp({ status: 'denied' }), makeApp({ id: 'R0002' }));
        expect(approveWhitelistRequest('R0002', 'Admin')).toEqual({ success: true });
        expect(statusOf('R0001')).toBe('denied');
        expect(statusOf('R0002')).toBe('approved');
        expect(dao.findManyRequests()).toHaveLength(0);
    });

    it('denies the pending request when the player has an older decided one', () => {
        data.whitelistApplications.push(makeApp({ status: 'approved' }), makeApp({ id: 'R0002' }));
        expect(denyWhitelistRequest('R0002', 'Admin')).toEqual({ success: true });
        expect(statusOf('R0001')).toBe('approved');
        expect(statusOf('R0002')).toBe('denied');
    });

    it('approves the request when the license is already whitelisted', () => {
        data.whitelistApplications.push(makeApp({}));
        dao.registerApproval({
            identifier: `license:${license}`,
            playerName: 'Tester',
            playerAvatar: null,
            tsApproved: 1,
            approvedBy: 'Admin',
        });
        expect(approveWhitelistRequest('R0001', 'Admin')).toEqual({ success: true });
        expect(statusOf('R0001')).toBe('approved');
        expect(data.whitelistEntries).toHaveLength(1);
    });

    it.each([`license:${license}`, 'discord:123'])('settles pending requests matching %s', (identifier) => {
        data.whitelistApplications.push(
            makeApp({ discordId: '123' }),
            makeApp({ id: 'R0002', license: 'b'.repeat(40) }),
        );
        approveApplicationsByIdentifier(identifier, 'Admin');
        expect(statusOf('R0001')).toBe('approved');
        expect(statusOf('R0002')).toBe('pending');
    });
});
