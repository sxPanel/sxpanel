import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLocale } from '@/hooks/locale';
import { cn } from '@/lib/utils';
import {
    CalendarClockIcon,
    CheckCircle2Icon,
    HandIcon,
    HistoryIcon,
    RotateCcwIcon,
    XIcon,
    ZapIcon,
} from 'lucide-react';
import type { PanelUpdateApplyReq, PanelUpdateListResp } from '@shared/otherTypes';

type ApplyMode = PanelUpdateApplyReq['mode'];
type SchedulePreset = '5' | '15' | '30' | '60' | '120' | 'custom';
type TFn = ReturnType<typeof useLocale>['t'];

const PRESET_MINUTES: Exclude<SchedulePreset, 'custom'>[] = ['5', '15', '30', '60', '120'];

/**
 * Minutes from now until the next occurrence of a HH:MM time (today, or tomorrow if it already passed).
 */
const minutesUntilTime = (hhmm: string) => {
    const [hours, minutes] = hhmm.split(':').map((x) => parseInt(x, 10));
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
    const now = new Date();
    const target = new Date();
    target.setHours(hours, minutes, 0, 0);
    if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
    return Math.max(1, Math.round((target.getTime() - now.getTime()) / 60_000));
};

//The panel locale uses `<key>_one` / `<key>_other` instead of a plural syntax
const plural = (t: TFn, key: string, count: number) => t(`${key}_${count === 1 ? 'one' : 'other'}`, { count });

const formatClock = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const formatRelative = (t: TFn, msLeft: number) => {
    if (msLeft <= 0) return t('panel.panel_update.relative_now');
    const mins = Math.ceil(msLeft / 60_000);
    if (mins < 60) return plural(t, 'panel.panel_update.relative_minutes', mins);
    return t('panel.panel_update.relative_hours', { hours: Math.floor(mins / 60), minutes: mins % 60 });
};

const presetLabel = (t: TFn, preset: SchedulePreset) => {
    if (preset === 'custom') return t('panel.panel_update.preset_custom');
    const mins = parseInt(preset, 10);
    return mins >= 60
        ? plural(t, 'panel.panel_update.preset_hours', mins / 60)
        : plural(t, 'panel.panel_update.preset_minutes', mins);
};

const useNow = (intervalMs: number) => {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const interval = setInterval(() => setNow(Date.now()), intervalMs);
        return () => clearInterval(interval);
    }, [intervalMs]);
    return now;
};

function ModeOption({
    value,
    selected,
    icon,
    title,
    description,
}: {
    value: ApplyMode;
    selected: boolean;
    icon: React.ReactNode;
    title: string;
    description: string;
}) {
    return (
        <Label
            htmlFor={`update-mode-${value}`}
            className={cn(
                'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                selected ? 'border-primary bg-primary/5' : 'border-border/60 hover:bg-secondary/30',
            )}
        >
            <RadioGroupItem value={value} id={`update-mode-${value}`} className="mt-0.5" />
            <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-sm font-medium">
                    {icon}
                    {title}
                </div>
                <p className="text-muted-foreground text-xs leading-relaxed font-normal">{description}</p>
            </div>
        </Label>
    );
}

/**
 * Shown once an update (or rollback) is staged: what's pending, or the three install options.
 */
export default function InstallUpdateCard({
    data,
    onApply,
    onCancelPlan,
}: {
    data: PanelUpdateListResp;
    onApply: (req: PanelUpdateApplyReq) => void;
    onCancelPlan: () => void;
}) {
    const { t } = useLocale();
    const { stagedVersion, stagedIsRollback, restartPlan, isWindows } = data;
    const versionLabel = stagedVersion ? `v${stagedVersion}` : t('panel.panel_update.the_update');
    const [mode, setMode] = useState<ApplyMode>('now');
    const [preset, setPreset] = useState<SchedulePreset>('15');
    const [customTime, setCustomTime] = useState('');
    const now = useNow(15_000);

    //MARK: Pending plan
    if (restartPlan?.mode === 'scheduled') {
        return (
            <Card className="border-warning/40 bg-background rounded-xl shadow-none">
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-lg">
                        <CalendarClockIcon className="text-warning size-5" />
                        {t('panel.panel_update.scheduled_title')}
                    </CardTitle>
                    <CardDescription>
                        {t('panel.panel_update.scheduled_desc', {
                            time: formatClock(restartPlan.scheduledTs),
                            relative: formatRelative(t, restartPlan.scheduledTs - now),
                            version: versionLabel,
                        })}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                    <p className="text-muted-foreground text-sm">{t('panel.panel_update.scheduled_warnings')}</p>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="warning" onClick={() => onApply({ mode: 'now' })}>
                            <ZapIcon className="mr-2 size-4" />
                            {t('panel.panel_update.restart_now_instead')}
                        </Button>
                        <Button variant="outline" onClick={onCancelPlan}>
                            <XIcon className="mr-2 size-4" />
                            {t('panel.panel_update.cancel_schedule')}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (restartPlan?.mode === 'manual') {
        return (
            <Card className="border-info/40 bg-background rounded-xl shadow-none">
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-lg">
                        <HandIcon className="text-info size-5" />
                        {t('panel.panel_update.manual_title')}
                    </CardTitle>
                    <CardDescription>{t('panel.panel_update.manual_desc', { version: versionLabel })}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-0">
                    <ol className="text-muted-foreground list-decimal space-y-1.5 pl-5 text-sm">
                        <li>{t('panel.panel_update.manual_step1')}</li>
                        <li>
                            {isWindows
                                ? t('panel.panel_update.manual_step2_windows')
                                : t('panel.panel_update.manual_step2_linux')}
                        </li>
                        <li>{t('panel.panel_update.manual_step3')}</li>
                    </ol>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="warning" onClick={() => onApply({ mode: 'now' })}>
                            <ZapIcon className="mr-2 size-4" />
                            {t('panel.panel_update.restart_now_instead')}
                        </Button>
                        <Button variant="outline" onClick={onCancelPlan}>
                            <XIcon className="mr-2 size-4" />
                            {t('panel.panel_update.cancel')}
                        </Button>
                    </div>
                </CardContent>
            </Card>
        );
    }

    //MARK: Pick an option
    const customMinutes = preset === 'custom' && customTime ? minutesUntilTime(customTime) : null;
    const delayMinutes = preset === 'custom' ? customMinutes : parseInt(preset, 10);
    const scheduleInvalid = mode === 'scheduled' && !delayMinutes;

    const submit = () => {
        if (mode === 'scheduled') {
            if (!delayMinutes) return;
            onApply({ mode, delayMinutes });
        } else {
            onApply({ mode });
        }
    };

    const submitLabel =
        mode === 'now'
            ? t('panel.panel_update.submit_now')
            : mode === 'scheduled'
              ? t('panel.panel_update.submit_scheduled')
              : t('panel.panel_update.submit_manual');

    return (
        <Card
            className={cn(
                'bg-background rounded-xl shadow-none',
                stagedIsRollback ? 'border-warning/40' : 'border-success/40',
            )}
        >
            <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-lg">
                    {stagedIsRollback ? (
                        <HistoryIcon className="text-warning size-5" />
                    ) : (
                        <CheckCircle2Icon className="text-success size-5" />
                    )}
                    {stagedIsRollback
                        ? t('panel.panel_update.rollback_ready_title', { version: versionLabel })
                        : t('panel.panel_update.ready_title', { version: versionLabel })}
                </CardTitle>
                <CardDescription>
                    {stagedIsRollback
                        ? t('panel.panel_update.rollback_ready_desc')
                        : t('panel.panel_update.ready_desc')}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-0">
                <RadioGroup value={mode} onValueChange={(v) => setMode(v as ApplyMode)} className="gap-2">
                    <ModeOption
                        value="now"
                        selected={mode === 'now'}
                        icon={<ZapIcon className="size-4" />}
                        title={t('panel.panel_update.mode_now_title')}
                        description={t('panel.panel_update.mode_now_desc')}
                    />
                    <ModeOption
                        value="scheduled"
                        selected={mode === 'scheduled'}
                        icon={<CalendarClockIcon className="size-4" />}
                        title={t('panel.panel_update.mode_scheduled_title')}
                        description={t('panel.panel_update.mode_scheduled_desc')}
                    />
                    <ModeOption
                        value="manual"
                        selected={mode === 'manual'}
                        icon={<HandIcon className="size-4" />}
                        title={t('panel.panel_update.mode_manual_title')}
                        description={t('panel.panel_update.mode_manual_desc')}
                    />
                </RadioGroup>

                {mode === 'scheduled' && (
                    <div className="border-border/60 bg-secondary/20 flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-end">
                        <div className="space-y-1.5">
                            <Label className="text-xs">{t('panel.panel_update.when')}</Label>
                            <Select value={preset} onValueChange={(v) => setPreset(v as SchedulePreset)}>
                                <SelectTrigger className="w-52" aria-label={t('panel.panel_update.when_aria')}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {[...PRESET_MINUTES, 'custom' as const].map((p) => (
                                        <SelectItem key={p} value={p}>
                                            {presetLabel(t, p)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        {preset === 'custom' && (
                            <div className="space-y-1.5">
                                <Label htmlFor="update-custom-time" className="text-xs">
                                    {t('panel.panel_update.custom_time')}
                                </Label>
                                <Input
                                    id="update-custom-time"
                                    type="time"
                                    value={customTime}
                                    onChange={(e) => setCustomTime(e.target.value)}
                                    className="w-36"
                                />
                            </div>
                        )}
                        {delayMinutes ? (
                            <p className="text-muted-foreground pb-2 text-xs">
                                {t('panel.panel_update.restarts_at', {
                                    time: formatClock(now + delayMinutes * 60_000),
                                    relative: formatRelative(t, delayMinutes * 60_000),
                                })}
                            </p>
                        ) : null}
                    </div>
                )}

                <Button
                    variant={mode === 'now' ? 'warning' : 'default'}
                    className="w-full sm:w-auto"
                    disabled={scheduleInvalid}
                    onClick={submit}
                >
                    <RotateCcwIcon className="mr-2 size-4" />
                    {submitLabel}
                </Button>
            </CardContent>
        </Card>
    );
}
