const modulename = 'WebServer:SelfUpdateReset';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { ApiToastResp } from '@shared/genericApiTypes';

/**
 * Clears a failed sxPanel update (error message + leftover files) so a new one can start.
 */
export default async function SelfUpdateReset(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('all_permissions', modulename)) {
        return ctx.send<ApiToastResp>({
            type: 'error',
            msg: 'Only admins with all permissions can manage sxPanel updates.',
        });
    }

    const phase = txCore.selfUpdater.status.phase;
    if (phase !== 'error') {
        return ctx.send<ApiToastResp>({ type: 'info', msg: 'There is no failed update to clear.' });
    }
    await txCore.selfUpdater.reset();
    return ctx.send<ApiToastResp>({ type: 'success', msg: 'Cleared.' });
}
