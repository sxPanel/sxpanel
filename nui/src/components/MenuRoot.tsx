import React, { lazy, Suspense } from 'react';
import { Box, styled, Typography } from '@mui/material';
import { txAdminMenuPage, usePageValue } from '../state/page.state';
import { useHudListenersService } from '../hooks/useHudListenersService';
import { usePlayerListListener } from '../hooks/usePlayerListListener';
import { useStaffToolsListeners } from '../hooks/useStaffToolsListeners';
import { useServerCtxValue } from '../state/server.state';
import { MenuRootContent } from '@nui/src/components/MenuRootContent';
import { PageTabs } from '@nui/src/components/misc/PageTabs';
import { PlayerModeIndicators } from '@nui/src/components/misc/PlayerModeIndicators';
import { MENU_MAIN_COLUMN_WIDTH } from '@nui/src/styles/theme';

const PlayersPage = lazy(() => import('./PlayersPage/PlayersPage').then((module) => ({ default: module.PlayersPage })));
const StatsPage = lazy(() => import('./StatsPage/StatsPage').then((module) => ({ default: module.StatsPage })));
const ResourcesPage = lazy(() =>
    import('./ResourcesPage/ResourcesPage').then((module) => ({ default: module.ResourcesPage })),
);
const ReportsTab = lazy(() => import('./ReportsTab/ReportsTab').then((module) => ({ default: module.ReportsTab })));

//Standalone wordmark banner above the tab strip — always visible regardless
//of which page is open, so branding/version aren't tied to the Main card.
const Banner = styled(Box)(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: '10px 14px',
    marginBottom: 8,
    backgroundColor: theme.tokens.surface,
    border: `1px solid ${theme.tokens.border}`,
    borderRadius: theme.tokens.radiusRow + 2,
    boxShadow: theme.tokens.shadowCard,
}));

const VersionPill = styled(Typography)(({ theme }) => ({
    fontWeight: 600,
    fontSize: 10,
    lineHeight: 1,
    color: theme.tokens.textMuted,
    backgroundColor: theme.tokens.surfaceRaised,
    border: `1px solid ${theme.tokens.border}`,
    borderRadius: theme.tokens.radiusPill,
    padding: '3px 8px',
    flexShrink: 0,
}));

const MenuRoot: React.FC = () => {
    useHudListenersService();
    useStaffToolsListeners();
    usePlayerListListener();
    const curPage = usePageValue();
    const serverCtx = useServerCtxValue();

    if (curPage === txAdminMenuPage.PlayerModalOnly) return null;
    return (
        <>
            <Box
                style={{
                    width: MENU_MAIN_COLUMN_WIDTH,
                    flexShrink: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignSelf: serverCtx.alignRight ? 'flex-end' : 'auto',
                }}
            >
                <Banner>
                    <img
                        src="images/sxPanel.png"
                        alt="sxPanel"
                        style={{ height: 22, width: 'auto', display: 'block' }}
                    />
                    <VersionPill>v{serverCtx.sxPanelVersion}</VersionPill>
                </Banner>
                <PlayerModeIndicators />
                <PageTabs />
                <MenuRootContent />
            </Box>
            <Suspense fallback={null}>{curPage === txAdminMenuPage.Players && <PlayersPage visible />}</Suspense>
            <Suspense fallback={null}>{curPage === txAdminMenuPage.Stats && <StatsPage visible />}</Suspense>
            <Suspense fallback={null}>{curPage === txAdminMenuPage.Resources && <ResourcesPage visible />}</Suspense>
            {serverCtx.reportsEnabled && (
                <Suspense fallback={null}>{curPage === txAdminMenuPage.Reports && <ReportsTab visible />}</Suspense>
            )}
        </>
    );
};

export default MenuRoot;
