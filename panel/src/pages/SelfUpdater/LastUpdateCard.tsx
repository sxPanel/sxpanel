import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLocale } from '@/hooks/locale';
import { cn } from '@/lib/utils';
import { CheckCircle2Icon, CircleDashedIcon, HistoryIcon, PartyPopperIcon, XCircleIcon } from 'lucide-react';
import type { PanelLastUpdate, PanelUpdateHealth } from '@shared/otherTypes';

type Tone = 'good' | 'pending' | 'bad' | 'neutral';

const toneIcon = (tone: Tone) => {
    if (tone === 'good') return <CheckCircle2Icon className="text-success size-4 shrink-0" />;
    if (tone === 'bad') return <XCircleIcon className="text-destructive size-4 shrink-0" />;
    if (tone === 'pending') return <CircleDashedIcon className="text-warning size-4 shrink-0 animate-spin" />;
    return <CircleDashedIcon className="text-muted-foreground size-4 shrink-0" />;
};

function HealthRow({ label, value, tone }: { label: string; value: string; tone: Tone }) {
    return (
        <li className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <span className="flex items-center gap-2">
                {toneIcon(tone)}
                {label}
            </span>
            <span
                className={cn(
                    'text-xs font-medium',
                    tone === 'good' && 'text-success',
                    tone === 'bad' && 'text-destructive',
                    tone === 'pending' && 'text-warning',
                    tone === 'neutral' && 'text-muted-foreground',
                )}
            >
                {value}
            </span>
        </li>
    );
}

const formatWhen = (ts: number) => {
    const mins = Math.round((Date.now() - ts) / 60_000);
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
    if (mins < 60) return rtf.format(-mins, 'minute');
    return rtf.format(-Math.round(mins / 60), 'hour');
};

/**
 * Shown for 24h after an update/rollback: what changed, plus a live checklist of what came back up.
 */
export default function LastUpdateCard({
    lastUpdate,
    health,
}: {
    lastUpdate: PanelLastUpdate;
    health: PanelUpdateHealth;
}) {
    const { t } = useLocale();

    const gameTone: Tone =
        health.gameServer === 'online'
            ? 'good'
            : health.gameServer === 'partial'
              ? 'pending'
              : health.gameServer === 'stopped'
                ? 'neutral'
                : 'bad';
    const discordTone: Tone =
        health.discordBot === 'ready'
            ? 'good'
            : health.discordBot === 'starting'
              ? 'pending'
              : health.discordBot === 'disabled'
                ? 'neutral'
                : 'bad';

    return (
        <Card
            className={cn(
                'bg-background rounded-xl shadow-none',
                lastUpdate.isRollback ? 'border-warning/40' : 'border-success/40',
            )}
        >
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-lg">
                    {lastUpdate.isRollback ? (
                        <HistoryIcon className="text-warning size-5" />
                    ) : (
                        <PartyPopperIcon className="text-success size-5" />
                    )}
                    {lastUpdate.isRollback
                        ? t('panel.panel_update.rolled_back_title', { version: lastUpdate.to })
                        : t('panel.panel_update.updated_title', { version: lastUpdate.to })}
                </CardTitle>
                <CardDescription>
                    {t('panel.panel_update.updated_desc', { when: formatWhen(lastUpdate.ts), from: lastUpdate.from })}
                </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
                <ul className="divide-border/50 divide-y">
                    <HealthRow
                        label={t('panel.panel_update.health_panel')}
                        value={t('panel.panel_update.health_online')}
                        tone="good"
                    />
                    <HealthRow
                        label={t('panel.panel_update.health_game')}
                        value={t(`panel.panel_update.health_${health.gameServer}`)}
                        tone={gameTone}
                    />
                    <HealthRow
                        label={t('panel.panel_update.health_discord')}
                        value={t(`panel.panel_update.health_${health.discordBot}`)}
                        tone={discordTone}
                    />
                </ul>
            </CardContent>
        </Card>
    );
}
