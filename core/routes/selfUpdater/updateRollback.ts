const modulename = 'WebServer:SelfUpdateRollback';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { ApiToastResp } from '@shared/genericApiTypes';

/**
 * Stages the previously installed sxPanel version so it can be installed like an update.
 */
export default async function SelfUpdateRollback(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('all_permissions', modulename)) {
        return ctx.send<ApiToastResp>({
            type: 'error',
            msg: 'Only admins with all permissions can manage sxPanel updates.',
        });
    }

    const version = txCore.selfUpdater.previousVersion;
    try {
        await txCore.selfUpdater.rollback();
    } catch (error) {
        return ctx.send<ApiToastResp>({ type: 'error', msg: emsg(error) ?? 'Failed to prepare the rollback.' });
    }
    ctx.admin.logCommand(`sxPanel rollback to v${version} staged`, 'selfUpdate.rollback');
    return ctx.send<ApiToastResp>({
        type: 'success',
        msg: `v${version} is ready. Choose when to restart to finish the rollback.`,
    });
}
