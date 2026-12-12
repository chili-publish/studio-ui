import { AvailableIcons, Icon } from '@chili-publish/grafx-shared-components';
import { useUiConfigContext } from '../../../contexts/UiConfigContext';
import { useUITranslations } from '../../../core/hooks/useUITranslations';
import { getDataIdForSUI, getDataTestIdForSUI } from '../../../utils/dataIds';
import { Badge, BadgeWrapper, Separator, VersionTitle } from './VersionPreviewBadge.styles';

// Read-only hint shown next to the project name while a saved version of the template is previewed in run mode.
// Run mode is sandbox mode inside Studio Workspace, so the hint only shows in sandbox mode.
const VersionPreviewBadge = () => {
    const { projectConfig } = useUiConfigContext();
    const { getUITranslation } = useUITranslations();

    if (!projectConfig.sandboxMode || !projectConfig.pinnedVersion?.title) return null;

    return (
        <BadgeWrapper
            data-id={getDataIdForSUI('version-preview-badge')}
            data-testid={getDataTestIdForSUI('version-preview-badge')}
        >
            <Separator />
            <Badge>
                <Icon icon={AvailableIcons.faEye} height="0.75rem" />
                {getUITranslation(['toolBar', 'versionPreview', 'label'], 'Preview')}
                <span>•</span>
                <VersionTitle title={projectConfig.pinnedVersion?.title}>
                    {projectConfig.pinnedVersion?.title}
                </VersionTitle>
            </Badge>
        </BadgeWrapper>
    );
};

export default VersionPreviewBadge;
