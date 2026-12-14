const modulename = 'WebServer:SelfUpdateStatus';
import { AuthedCtx } from '@modules/WebServer/ctxTypes';
import { txEnv } from '@core/globalData';
import type { PanelUpdateListResp } from '@shared/otherTypes';
import { getUpdateHealth } from '@modules/SelfUpdater/postUpdate';

/**
 * Checks for the latest sxPanel release and returns it alongside the current updater status.
 */
export default async function SelfUpdateStatus(ctx: AuthedCtx) {
    if (!ctx.admin.testPermission('all_permissions', modulename)) {
        return ctx.utils.error(403, 'Only admins with all permissions can manage sxPanel updates.');
    }

    const forceRefresh = ctx.query?.refresh === 'true';
    const latestRelease = await txCore.selfUpdater.checkForUpdate(forceRefresh);

    const resp: PanelUpdateListResp = {
        currentVersion: txEnv.txaVersion,
        latestRelease,
        updateStatus: txCore.selfUpdater.status,
        stagedVersion: txCore.selfUpdater.staged,
        stagedIsRollback: txCore.selfUpdater.stagedIsRollback,
        previousVersion: txCore.selfUpdater.previousVersion,
        restartPlan: txCore.selfUpdater.plan,
        isWindows: txEnv.isWindows,
        lastUpdate: txCore.selfUpdater.recentUpdate,
        health: getUpdateHealth(),
    };
    return ctx.send(resp);
}
