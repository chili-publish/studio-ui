import { UiThemeProvider } from '@chili-publish/grafx-shared-components';

import { act, screen, waitFor, within } from '@testing-library/react';
import selectEvent from 'react-select-event';
import { mockUserInterface, mockUserInterface2 } from '@mocks/mockUserinterface';
import EditorSDK, { LayoutIntent, ViewMode } from '@chili-publish/studio-sdk';
import { mock } from 'jest-mock-extended';
import { mockSdkMethod } from '@tests/utils/mockSdkMethod';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@tests/mocks/Provider';
import { EnvironmentApiService } from 'src/services/EnvironmentApiService';
import { defaultOutputSettings, defaultPlatformUiOptions, FormBuilderType, ProjectConfig } from '../../types/types';
import { getDataTestIdForSUI } from '../../utils/dataIds';
import { APP_WRAPPER_ID } from '../../utils/constants';
import StudioNavbar from '../../components/navbar/studioNavbar/StudioNavbar';
import { UserInterfaceDetailsContextProvider } from '../../components/navbar/UserInterfaceDetailsContext';
import { UiConfigContextProvider } from '../../contexts/UiConfigContext';

const getPrjConfig = (projectConfig: Partial<ProjectConfig>): ProjectConfig =>
    ({
        projectId: '1111-111-0000-0000-1111',
        projectName: '',
        uiOptions: { ...defaultPlatformUiOptions, uiTheme: 'dark' },
        outputSettings: defaultOutputSettings,
        graFxStudioEnvironmentApiBaseUrl: '',
        sandboxMode: true,
        onProjectInfoRequested: async () => {
            return { name: '', id: '', template: { id: '1111-111-0000-0000-1111' } };
        },
        onProjectDocumentRequested: async () => {
            return '';
        },
        onProjectLoaded: () => {
            // ignored
        },
        onProjectSave: async () => {
            return {
                name: '',
                id: '1111-111-0000-0000-1111',
                template: { id: '1111-111-0000-0000-1111' },
            };
        },
        onBack: () => {
            // ignored
        },
        onLogInfoRequested: () => {
            // ignored
        },
        onEngineInitialized: () => {
            // ignored
        },
        onGenerateOutput: async () => {
            return { extensionType: 'pdf', outputData: new Blob() };
        },
        onFetchUserInterfaces: async () => {
            return {
                data: [mockUserInterface, mockUserInterface2],
                pageSize: 10,
            };
        },

        environmentApiService: {
            getProjectById: jest.fn().mockResolvedValue({
                id: '00000000-0000-0000-0000-000000000000',
                name: 'mockProjectName',
                template: { id: 'dddddd' },
            }),
            getProjectDocument: jest.fn().mockResolvedValue({ data: { mock: 'data' } }),
            saveProjectDocument: jest.fn().mockResolvedValue({ success: true }),
        } as unknown as EnvironmentApiService,
        ...projectConfig,
    }) as ProjectConfig;

const renderTemplate = (prjConfig: Partial<ProjectConfig>) => {
    const projectConfig = getPrjConfig(prjConfig);

    const navbarProps = {
        projectName: 'test project',
        goBack: jest.fn(),
        zoom: 100,
        undoStackState: { canRedo: true, canUndo: true },
        projectConfig,
        layoutIntent: LayoutIntent.digitalAnimated,
        selectedLayoutId: '123',
    };
    renderWithProviders(
        <UiConfigContextProvider projectConfig={projectConfig}>
            <UserInterfaceDetailsContextProvider
                projectConfig={projectConfig}
                layoutIntent={LayoutIntent.digitalAnimated}
            >
                <UiThemeProvider theme="studio" mode="dark">
                    <div id={APP_WRAPPER_ID}>
                        <StudioNavbar {...navbarProps} />
                    </div>
                </UiThemeProvider>
            </UserInterfaceDetailsContextProvider>
        </UiConfigContextProvider>,
    );
};

const fetchOutputSettings = jest.fn(() =>
    Promise.resolve({
        userInterface: { id: mockUserInterface.id, name: mockUserInterface.name },
        outputSettings: [],
        formBuilder: mockUserInterface.formBuilder as unknown as FormBuilderType,
        outputSettingsFullList: [],
    }),
);
describe('StudioNavbar', () => {
    const user = userEvent.setup();
    it('should be able to select an user interface', async () => {
        renderTemplate({
            onFetchOutputSettings: fetchOutputSettings,
            onFetchUserInterfaceDetails: fetchOutputSettings,
        });

        expect(screen.getByTestId(getDataTestIdForSUI(`studio-navbar-item-user-interface`))).toBeInTheDocument();

        const selectIndicator = within(screen.getByTestId(getDataTestIdForSUI(`dropdown-user-interface`))).getByRole(
            'combobox',
        );
        expect(selectIndicator).toBeInTheDocument();

        act(() => {
            selectEvent.openMenu(selectIndicator as unknown as HTMLElement);
        });

        await waitFor(() => {
            expect(screen.getByText(mockUserInterface.name)).toBeInTheDocument();
            expect(screen.getByText(mockUserInterface2.name)).toBeInTheDocument();
        });

        const userInterfaceOption = screen.getByText(mockUserInterface2.name);

        await act(async () => {
            await user.click(userInterfaceOption);
        });

        expect(fetchOutputSettings).toHaveBeenCalledWith(mockUserInterface2.id);
    });

    it('should not show download button and user interface selector when in component mode', async () => {
        renderTemplate({
            onFetchUserInterfaceDetails: fetchOutputSettings,
            onFetchOutputSettings: fetchOutputSettings,
            componentMode: true,
        });

        await waitFor(() => {
            const downloadButton = screen.queryByRole('button', { name: /download/i });
            expect(downloadButton).not.toBeInTheDocument();

            expect(
                screen.queryByTestId(getDataTestIdForSUI(`studio-navbar-item-user-interface`)),
            ).not.toBeInTheDocument();
        });
    });

    it('should toggle preview mode from the hamburger menu', async () => {
        const mockSDK = mock<EditorSDK>();
        mockSDK.canvas.setViewMode = mockSdkMethod()
            .mockImplementation()
            .mockResolvedValue({ success: true, status: 200, parsedData: null });
        window.StudioUISDK = mockSDK;

        renderTemplate({
            onFetchUserInterfaceDetails: fetchOutputSettings,
            onFetchOutputSettings: fetchOutputSettings,
        });

        const menuButton = within(screen.getByTestId(getDataTestIdForSUI('studio-navbar-item-Menu'))).getByRole(
            'button',
        );
        await user.click(menuButton);

        const viewMenuItem = await screen.findByText('View');
        await user.hover(viewMenuItem);

        const previewModeOption = await screen.findByText('Preview mode');
        await user.click(previewModeOption);

        await waitFor(() => {
            expect(mockSDK.canvas.setViewMode).toHaveBeenCalledWith(ViewMode.normal);
        });
    });
});
