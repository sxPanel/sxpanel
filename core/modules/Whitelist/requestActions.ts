import { DuplicateKeyError } from '@modules/Database/dbUtils';
import { now } from '@lib/misc';
import { dispatchWhitelistWebhooks } from './webhooks';
import { getActiveWorkflow } from './WhitelistService';

export type WhitelistRequestActionResult = { success: true } | { error: string };

type ApprovableApplication = {
    id: string;
    license: string;
    playerDisplayName: string;
    discordTag?: string;
};

/**
 * Marks an application as approved, and notifies the webhooks and the game server.
 */
function markApplicationApproved(app: ApprovableApplication, adminName: string) {
    txCore.database.whitelist.updateApplication(app.id, {
        status: 'approved',
        tsDecided: now(),
        decidedBy: adminName,
        workflowId: getActiveWorkflow()?.id,
    });
    txCore.database.whitelist.recordEvent({
        type: 'application.approved',
        license: app.license,
        applicationId: app.id,
        adminName,
    });
    dispatchWhitelistWebhooks('application.approved', {
        license: app.license,
        applicationId: app.id,
        adminName,
    }).catch(() => {});
    txCore.fxRunner.sendEvent('whitelistRequest', {
        action: 'approved',
        playerName: app.discordTag ?? app.playerDisplayName,
        requestId: app.id,
        license: app.license,
        adminName,
    });
}

/**
 * Approves the pending applications of a player whose identifier was just whitelisted directly,
 * otherwise the request would still be listed as pending until the player connects.
 */
export function approveApplicationsByIdentifier(identifier: string, adminName: string) {
    const pending = txCore.database.whitelist.findManyApplications(
        (app) =>
            app.status === 'pending' &&
            (identifier === `license:${app.license}` ||
                (app.discordId !== undefined && identifier === `discord:${app.discordId}`)),
    );
    for (const app of pending) {
        markApplicationApproved(app, adminName);
    }
}

/**
 * Approves a pending whitelist application by request id.
 */
export function approveWhitelistRequest(requestId: string, adminName: string): WhitelistRequestActionResult {
    const requests = txCore.database.whitelist.findManyRequests({ id: requestId });
    if (!requests.length) {
        return { error: `Whitelist request ID ${requestId} not found.` };
    }

    const req = requests[0];
    try {
        try {
            txCore.database.whitelist.registerApproval({
                identifier: `license:${req.license}`,
                playerName: req.discordTag ?? req.playerDisplayName,
                playerAvatar: req.discordAvatar ? req.discordAvatar : null,
                tsApproved: now(),
                approvedBy: adminName,
            });
        } catch (error) {
            //Already whitelisted, but the application still needs to be marked as approved
            if (!(error instanceof DuplicateKeyError)) throw error;
        }
        markApplicationApproved(req, adminName);
    } catch (error) {
        return { error: `Failed to save wl approval: ${emsg(error)}` };
    }

    return { success: true };
}

/**
 * Denies a pending whitelist application by request id.
 */
export function denyWhitelistRequest(requestId: string, adminName: string): WhitelistRequestActionResult {
    const requests = txCore.database.whitelist.findManyRequests({ id: requestId });
    if (!requests.length) {
        return { error: `Whitelist request ID ${requestId} not found.` };
    }

    const req = requests[0];
    try {
        txCore.database.whitelist.updateApplication(req.id, {
            status: 'denied',
            tsDecided: now(),
            decidedBy: adminName,
        });
        txCore.database.whitelist.recordEvent({
            type: 'application.denied',
            license: req.license,
            applicationId: req.id,
            adminName,
        });
        dispatchWhitelistWebhooks('application.denied', {
            license: req.license,
            applicationId: req.id,
            adminName,
        }).catch(() => {});
        txCore.fxRunner.sendEvent('whitelistRequest', {
            action: 'denied',
            playerName: req.playerDisplayName,
            requestId: req.id,
            license: req.license,
            adminName,
        });
    } catch (error) {
        return { error: `Failed to deny wl request: ${emsg(error)}` };
    }

    return { success: true };
}

/**
 * Approves or denies by Discord review thread id.
 */
export function handleWhitelistThreadReaction(
    threadId: string,
    action: 'approve' | 'deny',
    adminName: string,
): WhitelistRequestActionResult {
    const pending = txCore.database.whitelist.findManyApplications(
        (app) => app.discordThreadId === threadId && app.status === 'pending',
    );
    if (!pending.length) {
        return { error: 'No pending whitelist application linked to this thread.' };
    }

    return action === 'approve'
        ? approveWhitelistRequest(pending[0].id, adminName)
        : denyWhitelistRequest(pending[0].id, adminName);
}
