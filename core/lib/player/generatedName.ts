import got from '@lib/got';

/**
 * FXServer hands out generated names (adjective + animal + 3 digits, e.g. "sleepyturtle724")
 * when it can't resolve a real name for a player, which now happens for Steam-linked accounts.
 */
const generatedNameRegex = /^[a-z]{8,20}\d{3}$/;

export const looksLikeGeneratedName = (name: string) => generatedNameRegex.test(name);

//fivem id -> resolved name (null = lookup failed, retried after the TTL)
const cache = new Map<string, { name: string | null; ts: number }>();
const successTtl = 24 * 60 * 60 * 1000;
const failureTtl = 5 * 60 * 1000;
const maxCacheSize = 2000;

/**
 * Resolves the Cfx.re forum username for a fivem:ID identifier.
 * Returns null on any failure - callers must keep the original name in that case.
 */
export const resolveCfxreName = async (ids: string[]): Promise<string | null> => {
    const fivemId = ids.find((id) => /^fivem:\d{1,10}$/.test(id))?.slice('fivem:'.length);
    if (!fivemId) return null;

    const cached = cache.get(fivemId);
    if (cached && Date.now() - cached.ts < (cached.name ? successTtl : failureTtl)) {
        return cached.name;
    }

    let name: string | null = null;
    try {
        const res = await got(`https://forum.cfx.re/u/by-id/${fivemId}.json`, {
            timeout: { request: 6000 },
        }).json<any>();
        const username = res?.user?.username;
        if (typeof username === 'string' && username.length > 0) name = username;
    } catch {
        //ignored, keeping the original name
    }

    if (cache.size >= maxCacheSize) cache.clear();
    cache.set(fivemId, { name, ts: Date.now() });
    return name;
};
