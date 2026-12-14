import { suite, it, expect } from 'vitest';
import banlist from './banlist';
import { BAN_REJECTION_MESSAGE_MAX_LENGTH } from '@shared/consts';

const { validator, fixer, default: defaultMessage } = banlist.rejectionMessage as any;

suite('banlist.rejectionMessage', () => {
    it('accepts a message exactly at the limit', () => {
        const msg = 'a'.repeat(BAN_REJECTION_MESSAGE_MAX_LENGTH);
        expect(validator.safeParse(msg).success).toBe(true);
    });

    it('rejects a message one character over the limit', () => {
        const msg = 'a'.repeat(BAN_REJECTION_MESSAGE_MAX_LENGTH + 1);
        expect(validator.safeParse(msg).success).toBe(false);
    });

    it('fixer truncates over-length text instead of discarding it', () => {
        const msg = 'x'.repeat(BAN_REJECTION_MESSAGE_MAX_LENGTH + 50);
        const fixed = fixer(msg);
        expect(fixed).toHaveLength(BAN_REJECTION_MESSAGE_MAX_LENGTH);
        expect(fixed).toBe(msg.slice(0, BAN_REJECTION_MESSAGE_MAX_LENGTH));
    });

    it('fixer keeps short text unchanged', () => {
        expect(fixer('appeal here')).toBe('appeal here');
    });

    it('fixer falls back to the default for non-string input', () => {
        expect(fixer(12345)).toBe(defaultMessage);
        expect(fixer(undefined)).toBe(defaultMessage);
    });
});
