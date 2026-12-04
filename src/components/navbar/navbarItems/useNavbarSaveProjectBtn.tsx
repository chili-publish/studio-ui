import { useMemo } from 'react';
import { AvailableIcons, Button, ButtonVariant, Icon, useMobileSize } from '@chili-publish/grafx-shared-components';
import { useUITranslations } from '../../../core/hooks/useUITranslations';
import { VisuallyHiddenLabel } from '../Navbar.styles';
import { SaveProjectNavbarAction } from '../Navbar.types';

const useNavbarSaveProjectBtn = (saveProject: SaveProjectNavbarAction | undefined) => {
    const isMobile = useMobileSize();
    const { getUITranslation } = useUITranslations();

    const label = getUITranslation(['modals', 'createProject', 'saveProjectBtnLabel'], 'Save project');

    const navbarItem = useMemo(
        () =>
            saveProject
                ? {
                      label,
                      content: (
                          <Button
                              dataId="navbar-save-project-btn"
                              dataTestId="navbar-save-project-btn"
                              dataIntercomId="Save project button"
                              icon={isMobile ? <Icon icon={AvailableIcons.faCheck} /> : undefined}
                              label={isMobile ? <VisuallyHiddenLabel>{label}</VisuallyHiddenLabel> : label}
                              variant={ButtonVariant.primary}
                              onClick={saveProject.onClick}
                              disabled={saveProject.disabled}
                          />
                      ),
                  }
                : null,
        [isMobile, label, saveProject],
    );

    return {
        saveProjectNavbarItem: navbarItem,
    };
};

export default useNavbarSaveProjectBtn;
