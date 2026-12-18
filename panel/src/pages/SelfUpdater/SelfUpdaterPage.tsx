import { useState, useEffect, useCallback, useRef } from 'react';
import { useBackendApi, ApiTimeout } from '@/hooks/fetch';
import { useOpenConfirmDialog } from '@/hooks/dialogs';
import { useLocale } from '@/hooks/locale';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import MarkdownProse from '@/components/MarkdownProse';
import { cn } from '@/lib/utils';
import {
    Loader2Icon,
    DownloadIcon,
    RotateCwIcon,
    AlertTriangleIcon,
    ExternalLinkIcon,
    SparklesIcon,
    HistoryIcon,
    ChevronDownIcon,
    ChevronUpIcon,
} from 'lucide-react';
import type { PanelUpdateApplyReq, PanelUpdateListResp } from '@shared/otherTypes';
import type { ApiToastResp } from '@shared/genericApiTypes';
import { emsg } from '@shared/emsg';
import InstallUpdateCard from './InstallUpdateCard';
import LastUpdateCard from './LastUpdateCard';

type TFn = ReturnType<typeof useLocale>['t'];

//Release notes longer than this get a "show more" toggle
const NOTES_PREVIEW_CHARS = 700;

function HeaderBand({
    currentVersion,
    isBusy,
    isRefreshing,
    onRefresh,
}: {
    currentVersion?: string;
    isBusy: boolean;
    isRefreshing: boolean;
    onRefresh: () => void;
}) {
    const { t } = useLocale();
    return (
        <div className="border-border/60 bg-background rounded-xl border">
            <div className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="bg-secondary/50 text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
                        <SparklesIcon className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-foreground text-lg font-semibold tracking-tight">
                            {t('panel.panel_update.header_title')}
                        </h1>
                        <p className="text-muted-foreground mt-0.5 text-xs">{t('panel.panel_update.header_desc')}</p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="border-border/50 bg-secondary/40 inline-flex items-center gap-2 rounded-full border px-3 py-1.5">
                        <span className="text-muted-foreground/70 text-[11px] font-semibold tracking-wider uppercase">
                            {t('panel.panel_update.current')}
                        </span>
                        <span className="text-foreground font-mono text-sm font-semibold">{currentVersion ?? '—'}</span>
                    </div>
                    <div
                        className={cn(
                            'inline-flex items-center gap-2 rounded-full border px-3 py-1.5',
                            isBusy ? 'border-warning/40 bg-warning/10' : 'border-success/40 bg-success/10',
                        )}
                    >
                        <span
                            className={cn(
                                'inline-flex size-1.5 rounded-full',
                                isBusy ? 'bg-warning animate-pulse' : 'bg-success',
                            )}
                            aria-hidden="true"
                        />
                        <span className="text-muted-foreground/70 text-[11px] font-semibold tracking-wider uppercase">
                            {isBusy ? t('panel.panel_update.status_updating') : t('panel.panel_update.status_ready')}
                        </span>
                    </div>
                    <div className="bg-border/60 mx-1 hidden h-6 w-px sm:block" aria-hidden="true" />
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onRefresh}
                        disabled={isRefreshing}
                        aria-label={t('panel.panel_update.refresh')}
                    >
                        {isRefreshing ? (
                            <Loader2Icon className="size-4 animate-spin" />
                        ) : (
                            <RotateCwIcon className="size-4" />
                        )}
                    </Button>
                </div>
            </div>
        </div>
    );
}

const phaseLabel = (t: TFn, phase: PanelUpdateListResp['updateStatus']['phase']) => {
    if (phase === 'downloading') return t('panel.panel_update.phase_downloading');
    if (phase === 'extracting') return t('panel.panel_update.phase_extracting');
    if (phase === 'applying') return t('panel.panel_update.phase_applying');
    return t('panel.panel_update.phase_failed');
};

function StatusSection({ data, onReset }: { data: PanelUpdateListResp; onReset: () => void }) {
    const { t } = useLocale();
    const updateStatus = data.updateStatus ?? { phase: 'idle' as const };
    if (updateStatus.phase === 'idle' || updateStatus.phase === 'extracted') return null;

    return (
        <Card className="border-border/60 bg-background rounded-xl shadow-none">
            <CardHeader className="pb-3">
                <CardTitle className="text-lg">{t('panel.panel_update.progress_title')}</CardTitle>
                <CardDescription className="flex items-center gap-2">
                    <span
                        className={cn(
                            'inline-flex size-2 rounded-full',
                            updateStatus.phase === 'error' ? 'bg-destructive' : 'bg-primary animate-pulse',
                        )}
                    />
                    {phaseLabel(t, updateStatus.phase)}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-0">
                {updateStatus.phase === 'downloading' && (
                    <div className="space-y-2.5">
                        <div className="text-muted-foreground flex items-center gap-2 text-sm">
                            <Loader2Icon className="size-4 animate-spin" />
                            {t('panel.panel_update.downloading_pct', { percent: updateStatus.percentage })}
                        </div>
                        <div
                            className="bg-muted/70 border-border/40 h-2.5 w-full overflow-hidden rounded-full border"
                            role="progressbar"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={updateStatus.percentage}
                            aria-label={t('panel.panel_update.downloading_pct', { percent: updateStatus.percentage })}
                        >
                            <div
                                className="bg-primary h-full rounded-full transition-all duration-300"
                                style={{ width: `${updateStatus.percentage}%` }}
                            />
                        </div>
                    </div>
                )}
                {updateStatus.phase === 'extracting' && (
                    <div className="text-muted-foreground flex items-center gap-2 text-sm">
                        <Loader2Icon className="size-4 animate-spin" />
                        {t('panel.panel_update.extracting_desc')}
                    </div>
                )}
                {updateStatus.phase === 'applying' && (
                    <Alert>
                        <Loader2Icon className="size-4 animate-spin" />
                        <AlertTitle>{t('panel.panel_update.applying_title')}</AlertTitle>
                        <AlertDescription>{t('panel.panel_update.applying_desc')}</AlertDescription>
                    </Alert>
                )}
                {updateStatus.phase === 'error' && (
                    <>
                        <Alert variant="destructive">
                            <AlertTriangleIcon className="size-4" />
                            <AlertTitle>{t('panel.panel_update.failed_title')}</AlertTitle>
                            <AlertDescription>{updateStatus.message}</AlertDescription>
                        </Alert>
                        <Button variant="outline" className="w-full sm:w-auto" onClick={onReset}>
                            {t('panel.panel_update.dismiss')}
                        </Button>
                    </>
                )}
            </CardContent>
        </Card>
    );
}

function ReleaseNotes({ notes, publishedAt }: { notes?: string; publishedAt?: string }) {
    const { t } = useLocale();
    const [expanded, setExpanded] = useState(false);
    const trimmed = notes?.trim();
    if (!trimmed) return null;

    const isLong = trimmed.length > NOTES_PREVIEW_CHARS;
    const shown = isLong && !expanded ? trimmed.slice(0, NOTES_PREVIEW_CHARS).replace(/\s+\S*$/, '') + '…' : trimmed;
    const publishedDate = publishedAt ? new Date(publishedAt) : undefined;

    return (
        <div className="border-border/60 bg-secondary/20 space-y-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">{t('panel.panel_update.whats_new')}</h3>
                {publishedDate && !Number.isNaN(publishedDate.getTime()) && (
                    <span className="text-muted-foreground text-xs">
                        {t('panel.panel_update.published', { date: publishedDate.toLocaleDateString() })}
                    </span>
                )}
            </div>
            <div className={cn('max-w-none', isLong && expanded && 'max-h-[28rem] overflow-y-auto pr-1')}>
                <MarkdownProse md={shown} isSmall />
            </div>
            {isLong && (
                <Button variant="ghost" size="xs" onClick={() => setExpanded((x) => !x)}>
                    {expanded ? (
                        <ChevronUpIcon className="mr-1 size-3.5" />
                    ) : (
                        <ChevronDownIcon className="mr-1 size-3.5" />
                    )}
                    {expanded ? t('panel.panel_update.show_less') : t('panel.panel_update.show_more')}
                </Button>
            )}
        </div>
    );
}

export function AvailableUpdateCard({
    data,
    isBusy,
    onDownload,
}: {
    data: PanelUpdateListResp;
    isBusy: boolean;
    onDownload: () => void;
}) {
    const { t } = useLocale();
    const { currentVersion, latestRelease } = data;

    if (!latestRelease) {
        return (
            <Card className="border-border/60 bg-background rounded-xl shadow-none">
                <CardHeader>
                    <CardTitle className="text-lg">{t('panel.panel_update.latest_title')}</CardTitle>
                    <CardDescription>{t('panel.panel_update.latest_desc_unknown')}</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="text-muted-foreground flex flex-col items-center gap-3 py-8">
                        <div className="bg-secondary/50 flex size-12 items-center justify-center rounded-xl">
                            <SparklesIcon className="size-6" />
                        </div>
                        <p className="text-sm font-medium">{t('panel.panel_update.fetch_failed_title')}</p>
                        <p className="text-muted-foreground/70 text-xs">{t('panel.panel_update.fetch_failed_desc')}</p>
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="border-border/60 bg-background rounded-xl shadow-none">
            <CardHeader>
                <CardTitle className="text-lg">{t('panel.panel_update.latest_title')}</CardTitle>
                <CardDescription>
                    {latestRelease.isOutdated
                        ? t('panel.panel_update.latest_desc_outdated')
                        : t('panel.panel_update.latest_desc_current')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-3xl leading-none font-bold tabular-nums">
                        {latestRelease.version}
                    </span>
                    {latestRelease.isPrerelease && (
                        <Badge variant="outline" className="text-xs">
                            {t('panel.panel_update.badge_prerelease')}
                        </Badge>
                    )}
                    {latestRelease.version === currentVersion ? (
                        <Badge variant="secondary" className="text-xs">
                            {t('panel.panel_update.badge_installed')}
                        </Badge>
                    ) : latestRelease.isOutdated ? (
                        <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning text-xs">
                            {t('panel.panel_update.badge_update')}
                        </Badge>
                    ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button disabled={isBusy || !latestRelease.isOutdated} onClick={onDownload}>
                        <DownloadIcon className="mr-2 size-4" />
                        {t('panel.panel_update.download_btn')}
                    </Button>
                    <a
                        href={latestRelease.releaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent inline-flex items-center gap-1 text-xs hover:underline"
                    >
                        {t('panel.panel_update.release_notes_link')} <ExternalLinkIcon className="size-3" />
                    </a>
                </div>
                <ReleaseNotes notes={latestRelease.notes} publishedAt={latestRelease.publishedAt} />
            </CardContent>
        </Card>
    );
}

export function RollbackCard({
    previousVersion,
    disabled,
    onRollback,
}: {
    previousVersion: string;
    disabled: boolean;
    onRollback: () => void;
}) {
    const { t } = useLocale();
    return (
        <Card className="border-border/60 bg-background rounded-xl shadow-none">
            <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                    <HistoryIcon className="text-muted-foreground size-5" />
                    {t('panel.panel_update.rollback_title')}
                </CardTitle>
                <CardDescription>{t('panel.panel_update.rollback_desc', { version: previousVersion })}</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
                <Button variant="outline" disabled={disabled} onClick={onRollback}>
                    <HistoryIcon className="mr-2 size-4" />
                    {t('panel.panel_update.rollback_btn', { version: previousVersion })}
                </Button>
            </CardContent>
        </Card>
    );
}

export default function SelfUpdaterPage() {
    const { t } = useLocale();
    const [data, setData] = useState<PanelUpdateListResp | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [fetchError, setFetchError] = useState<string | null>(null);
    const openConfirmDialog = useOpenConfirmDialog();

    const statusApi = useBackendApi<PanelUpdateListResp>({ method: 'GET', path: '/panel/update' });
    const downloadApi = useBackendApi<ApiToastResp>({ method: 'POST', path: '/panel/update/download' });
    const applyApi = useBackendApi<ApiToastResp>({ method: 'POST', path: '/panel/update/apply' });
    const cancelApi = useBackendApi<ApiToastResp>({ method: 'POST', path: '/panel/update/cancel' });
    const rollbackApi = useBackendApi<ApiToastResp>({ method: 'POST', path: '/panel/update/rollback' });
    const resetApi = useBackendApi<ApiToastResp>({ method: 'POST', path: '/panel/update/reset' });

    const fetchStatus = useCallback(
        async (forceRefresh = false) => {
            try {
                const resp = await statusApi({
                    timeout: ApiTimeout.LONG,
                    queryParams: forceRefresh ? { refresh: 'true' } : undefined,
                });
                if (resp) {
                    setData(resp);
                    setFetchError(null);
                }
            } catch (e) {
                setFetchError(emsg(e));
            } finally {
                setIsLoading(false);
            }
        },
        [statusApi],
    );

    const handleManualRefresh = useCallback(async () => {
        setIsRefreshing(true);
        await fetchStatus(true);
        setIsRefreshing(false);
    }, [fetchStatus]);

    //Poll every 2s while downloading/applying, 10s while a restart is pending, 30s otherwise
    const hasInitialFetchRef = useRef(true);
    useEffect(() => {
        const currentPhase = data?.updateStatus.phase;

        if (hasInitialFetchRef.current) {
            hasInitialFetchRef.current = false;
            fetchStatus();
        }

        const interval = setInterval(
            () => {
                fetchStatus();
            },
            currentPhase === 'downloading' || currentPhase === 'extracting' || currentPhase === 'applying'
                ? 2000
                : data?.restartPlan
                  ? 10000
                  : 30000,
        );
        return () => clearInterval(interval);
    }, [fetchStatus, data?.updateStatus.phase, data?.restartPlan]);

    const handleDownload = () => {
        downloadApi({ toastLoadingMessage: t('panel.panel_update.toast_starting_download') });
        setData((prev) => (prev ? { ...prev, updateStatus: { phase: 'downloading', percentage: 0 } } : prev));
    };

    const sendApply = async (req: PanelUpdateApplyReq) => {
        await applyApi({
            data: req,
            toastLoadingMessage:
                req.mode === 'now' ? t('panel.panel_update.toast_installing') : t('panel.panel_update.toast_saving'),
            timeout: ApiTimeout.REALLY_REALLY_LONG,
        });
        fetchStatus();
    };

    const handleApply = (req: PanelUpdateApplyReq) => {
        if (req.mode !== 'now') {
            sendApply(req);
            return;
        }
        openConfirmDialog({
            title: t('panel.panel_update.confirm_now_title'),
            message: t('panel.panel_update.confirm_now_msg'),
            actionLabel: t('panel.panel_update.confirm_now_action'),
            confirmBtnVariant: 'warning',
            onConfirm: () => {
                sendApply(req);
            },
        });
    };

    const handleCancelPlan = async () => {
        await cancelApi({ toastLoadingMessage: t('panel.panel_update.toast_cancelling') });
        fetchStatus();
    };

    const handleRollback = () => {
        const version = data?.previousVersion;
        if (!version) return;
        openConfirmDialog({
            title: t('panel.panel_update.rollback_confirm_title', { version }),
            message: t('panel.panel_update.rollback_confirm_msg', { version }),
            actionLabel: t('panel.panel_update.rollback_confirm_action'),
            confirmBtnVariant: 'warning',
            onConfirm: async () => {
                await rollbackApi({ toastLoadingMessage: t('panel.panel_update.toast_preparing_rollback') });
                fetchStatus();
            },
        });
    };

    const handleReset = async () => {
        setData((prev) => (prev ? { ...prev, updateStatus: { phase: 'idle' } } : prev));
        await resetApi({});
        fetchStatus();
    };

    if (!data) {
        return (
            <div className="mx-auto w-full max-w-5xl space-y-4">
                <HeaderBand isBusy={false} isRefreshing={isRefreshing} onRefresh={handleManualRefresh} />
                {isLoading ? (
                    <div className="border-border/60 bg-background flex h-48 flex-col items-center justify-center gap-3 rounded-xl border">
                        <Loader2Icon className="text-muted-foreground size-6 animate-spin" />
                        <p className="text-muted-foreground text-sm">{t('panel.panel_update.loading')}</p>
                    </div>
                ) : fetchError ? (
                    <div className="border-destructive/30 bg-destructive/5 flex h-48 flex-col items-center justify-center gap-3 rounded-xl border">
                        <AlertTriangleIcon className="text-destructive-inline size-6" />
                        <p className="text-foreground text-sm font-medium">{t('panel.panel_update.load_failed')}</p>
                        <p className="text-muted-foreground max-w-md text-center text-xs">{fetchError}</p>
                        <Button variant="outline" size="sm" onClick={handleManualRefresh}>
                            <RotateCwIcon className="mr-1.5 size-4" />
                            {t('panel.panel_update.retry')}
                        </Button>
                    </div>
                ) : null}
            </div>
        );
    }

    const { currentVersion, previousVersion, restartPlan } = data;
    const updateStatus = data.updateStatus ?? { phase: 'idle' as const };
    const isBusy =
        updateStatus.phase !== 'idle' && updateStatus.phase !== 'error' && updateStatus.phase !== 'extracted';

    return (
        <div className="mx-auto w-full max-w-5xl space-y-4">
            <HeaderBand
                currentVersion={currentVersion}
                isBusy={isBusy}
                isRefreshing={isRefreshing}
                onRefresh={handleManualRefresh}
            />

            {data.lastUpdate && <LastUpdateCard lastUpdate={data.lastUpdate} health={data.health} />}

            <StatusSection data={data} onReset={handleReset} />

            {updateStatus.phase === 'extracted' && (
                <InstallUpdateCard data={data} onApply={handleApply} onCancelPlan={handleCancelPlan} />
            )}

            <AvailableUpdateCard data={data} isBusy={isBusy || !!restartPlan} onDownload={handleDownload} />

            {previousVersion && (
                <RollbackCard
                    previousVersion={previousVersion}
                    disabled={isBusy || !!restartPlan}
                    onRollback={handleRollback}
                />
            )}
        </div>
    );
}
