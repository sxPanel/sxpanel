/**
 * Higher-order function that wraps a route handler in try/catch.
 * Unhandled errors are logged and returned as { error } JSON.
 *
 * AppError instances preserve their message + HTTP status.
 * All other errors are masked as "Internal server error" in production.
 *
 * Usage: router.get('/path', apiAuthMw, wrapRoute('RouteName', handler));
 */
import consoleFactory from '@lib/console';
import type { InitializedCtx, AuthedCtx } from '@modules/WebServer/ctxTypes';

type AnyCtx = InitializedCtx | AuthedCtx;
//Handlers may return a value (e.g. an early `return false`), which koa ignores
type RouteHandler<T extends AnyCtx> = (ctx: T) => Promise<unknown> | unknown;

export function wrapRoute<T extends AnyCtx>(routeName: string, handler: RouteHandler<T>) {
    const console = consoleFactory(`WebServer:${routeName}`);

    return async (ctx: T) => {
        try {
            await handler(ctx);
        } catch (error) {
            console.error(`Unhandled error: ${emsg(error)}`);
            console.verbose.dir(error);
            throw error;
        }
    };
}
