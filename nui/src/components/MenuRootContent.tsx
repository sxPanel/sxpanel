import React from 'react';
import { Box, Collapse, styled } from '@mui/material';
import { txAdminMenuPage, usePageValue } from '@nui/src/state/page.state';
import { MainPageList } from '@nui/src/components/MainPage/MainPageList';
import { useDebounce } from '@nui/src/hooks/useDebouce';

const StyledRoot = styled(Box)(({ theme }) => ({
    height: 'fit-content',
    backgroundColor: theme.tokens.surface,
    boxShadow: theme.tokens.shadowCard,
    width: '100%',
    boxSizing: 'border-box',
    //Flat top edge — this card sits flush under PageTabs (see MenuRoot), the
    //two share one continuous silhouette instead of stacking as separate
    //floating pieces.
    borderRadius: `0 0 ${theme.tokens.radiusCard}px ${theme.tokens.radiusCard}px`,
    border: `1px solid ${theme.tokens.border}`,
    borderTop: 'none',
    display: 'flex',
    flexDirection: 'column',
    userSelect: 'none',
}));

/**
 * The menu card: Main page list. Fuses flush under PageTabs (see MenuRoot)
 * into one continuous panel. Only shown on the Main page. Wordmark/version
 * live in the standalone banner above the tabs instead of here.
 */
export const MenuRootContent: React.FC = React.memo(() => {
    const curPage = usePageValue();

    // Hack to prevent collapse transition from breaking
    // In some cases, i.e, when setting target player from playerModal
    // Collapse transition can break due to multiple page updates within a short
    // time frame
    const debouncedCurPage = useDebounce(curPage, 50);

    return (
        <Collapse in={debouncedCurPage === txAdminMenuPage.Main} mountOnEnter>
            <StyledRoot px={1.75} pt={1.25} pb={1.25}>
                <MainPageList />
            </StyledRoot>
        </Collapse>
    );
});
