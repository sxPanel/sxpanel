import { describe, expect, it } from 'vitest';
import cleanPlayerName from './cleanPlayerName';

const display = (name: string) => cleanPlayerName(name).displayName;
const pure = (name: string) => cleanPlayerName(name).pureName;

describe('cleanPlayerName', () => {
    it('keeps normal names as they are', () => {
        for (const name of ['John Doe', "O'Brien", 'Dr. Who?', '[TAG] Player', 'Kebab-case_name', 'Pl@yer#1']) {
            expect(display(name)).toBe(name);
        }
    });

    it('keeps accents and non-latin scripts', () => {
        for (const name of [
            'José Álvarez',
            'Đorđe Č',
            'Müller',
            'Владимир',
            'שלום',
            'こんにちは',
            '王小明',
            '김철수',
        ]) {
            expect(display(name)).toBe(name);
        }
    });

    it('strips game color and formatting codes', () => {
        expect(display('^1Red^7Name')).toBe('RedName');
        expect(display('~r~Red~s~Name')).toBe('RedName');
        expect(display('~HUD_COLOUR_RED~Bob')).toBe('Bob');
        expect(display('Name~with~tilde')).toBe('Name~with~tilde');
    });

    it('keeps emoji intact, including the space after them', () => {
        expect(display('😀 Smile')).toBe('😀 Smile');
        expect(display('❤️ Love')).toBe('❤️ Love');
        expect(display('Love ❤️')).toBe('Love ❤️');
        expect(display('⭐️ Star')).toBe('⭐️ Star');
    });

    it('keeps multi-part emoji (ZWJ sequences) together', () => {
        expect(display('👨‍👩‍👧 Family')).toBe('👨‍👩‍👧 Family');
        expect(display('🏳️‍🌈 Flag')).toBe('🏳️‍🌈 Flag');
        expect(display('❤️‍🔥 Hot')).toBe('❤️‍🔥 Hot');
    });

    it('does not let a joiner survive outside an emoji sequence', () => {
        expect(display('a‍‍b')).toBe('a‍b');
        expect(display('‍Leading')).toBe('Leading');
    });

    it('trims spam, padding and zalgo text', () => {
        expect(display('aaaaaaaaaa')).toBe('aaa');
        expect(display('   leading')).toBe('leading');
        expect(display('trailing   ')).toBe('trailing');
        expect(display('a  b')).toBe('a b');
        expect(display('Zalgo T̸̢̛͎̪̫͙̘̻̤e̴')).toBe('Zalgo T̸̢e̴');
    });

    it('caps names at 36 characters', () => {
        expect([...display('abcdefghij'.repeat(5))]).toHaveLength(36);
    });

    it('never returns an empty or invisible name', () => {
        expect(display('')).toBe('∅​EMPTY NAME');
        expect(display('​​')).toBe('∅​200B');
        expect(display('^1^2^3')).toMatch(/^∅/);
    });

    it('builds a searchable pure name', () => {
        expect(pure('^1John ~r~Doe')).toBe('johndoe');
        expect(pure('𝓕𝓪𝓷𝓬𝔂')).toBe('fancy');
        expect(pure('Ｆｕｌｌｗｉｄｔｈ')).toBe('fullwidth');
        expect(pure('❤️ Love')).toBe('love');
    });

    it('leaves html-like text for the UI to escape', () => {
        expect(display('<script>x</script>')).toBe('<script>x</script>');
    });
});
