import { suite, it, expect } from 'vitest';
import { getOverlongRejectionMessageLength } from '.';
import { BAN_REJECTION_MESSAGE_MAX_LENGTH } from '@shared/consts';

suite('getOverlongRejectionMessageLength', () => {
    const item = (value: unknown) => ({ scope: 'banlist', key: 'rejectionMessage', value });

    it('returns null when the message is at the limit', () => {
        expect(getOverlongRejectionMessageLength([item('a'.repeat(BAN_REJECTION_MESSAGE_MAX_LENGTH))])).toBeNull();
    });

    it('returns the raw length when the message is over the limit', () => {
        const len = BAN_REJECTION_MESSAGE_MAX_LENGTH + 7;
        expect(getOverlongRejectionMessageLength([item('a'.repeat(len))])).toBe(len);
    });

    it('returns null when the message is missing or not a string', () => {
        expect(getOverlongRejectionMessageLength([])).toBeNull();
        expect(getOverlongRejectionMessageLength([item(12345)])).toBeNull();
    });

    it('ignores other config keys', () => {
        const other = { scope: 'banlist', key: 'enabled', value: 'x'.repeat(99999) };
        expect(getOverlongRejectionMessageLength([other])).toBeNull();
    });
});
