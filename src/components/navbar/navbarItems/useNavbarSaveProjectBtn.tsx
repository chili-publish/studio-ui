import { useMemo } from 'react';
import { Button, ButtonVariant, useMobileSize } from '@chili-publish/grafx-shared-components';
import { useUITranslations } from '../../../core/hooks/useUITranslations';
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
                              label={!isMobile ? label : undefined}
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
