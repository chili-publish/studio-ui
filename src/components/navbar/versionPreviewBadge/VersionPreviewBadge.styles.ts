import styled from 'styled-components';
import { FontSizes } from '@chili-publish/grafx-shared-components';

export const BadgeWrapper = styled.div`
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-inline-start: 0.75rem;
`;

export const Separator = styled.span`
    width: 2px;
    height: 1.5rem;
    background-color: ${({ theme }) => theme.panel.borderColor};
`;

export const Badge = styled.span`
    display: flex;
    align-items: center;
    gap: 0.375rem;
    white-space: nowrap;
    font-size: ${FontSizes.studioLabel};
    color: ${({ theme }) => theme.themeColors.secondaryTextColor};
`;

export const VersionTitle = styled.span`
    max-width: 30ch;
    overflow: hidden;
    text-overflow: ellipsis;
`;
