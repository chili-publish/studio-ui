import { LayoutIntent } from '@chili-publish/studio-sdk';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import MainContent from '../MainContent';
import AppProvider from '../contexts/AppProvider';
import { SubscriberContextProvider } from '../contexts/Subscriber';
import { ProjectConfig } from '../types/types';
import { Subscriber } from '../utils/subscriber';
import { renderWithProviders } from './mocks/Provider';

const documentJson = '{"document":"current"}';

const sdkMocks = {
    load: jest.fn(),
    loadAndCreateProject: jest.fn(),
    getCurrentState: jest.fn(),
    setValue: jest.fn(),
    undoStackCallbacks: [] as Array<(stack: { canUndo: boolean; canRedo: boolean }) => void>,
    sdkConfig: undefined as undefined | { onVariableListChanged: (variables: unknown[]) => void },
};

jest.mock('@chili-publish/studio-sdk', () => {
    const originalModule = jest.requireActual('@chili-publish/studio-sdk');
    return {
        __esModule: true,
        ...originalModule,
        /* eslint-disable */
        default: function (config: any) {
            sdkMocks.sdkConfig = config;
            const sdk = new originalModule.default(config);
            Object.defineProperty(sdk.config.events, 'onUndoStackStateChanged', {
                configurable: true,
                value: {
                    registerCallback: (callback: (stack: { canUndo: boolean; canRedo: boolean }) => void) => {
                        sdkMocks.undoStackCallbacks.push(callback);
                        return jest.fn();
                    },
                },
            });
            /* eslint-enable */
            return {
                ...sdk,
                loadEditor: () => '',
                configuration: { setValue: sdkMocks.setValue },
                next: {
                    connector: {
                        getAllByType: jest.fn().mockResolvedValue({ success: true, parsedData: [] }),
                    },
                },
                layout: {
                    getSelected: jest.fn().mockResolvedValue({ parsedData: { intent: { value: LayoutIntent.print } } }),
                },
                variable: { setRichTextRules: jest.fn().mockResolvedValue({ parsedData: null }) },
                document: {
                    load: sdkMocks.load,
                    loadAndCreateProject: sdkMocks.loadAndCreateProject,
                    getCurrentState: sdkMocks.getCurrentState,
                },
                tool: { setHand: jest.fn() },
                canvas: { zoomToPage: jest.fn() },
                animation: { pause: jest.fn() },
                dataSource: { getDataSource: jest.fn().mockResolvedValue({ parsedData: null }) },
            };
        },
    };
});

const onBackMock = jest.fn();
const onSaveMock = jest.fn();
const onProjectSaveMock = jest.fn();

const createProjectConfig = (overrides: Partial<ProjectConfig> = {}) =>
    ({
        projectId: undefined,
        projectName: 'Template name',
        isNewProject: true,
        onSave: onSaveMock,
        onProjectInfoRequested: () =>
            Promise.resolve({ id: '', name: 'Template name', template: { id: 'template-1' } }),
        onProjectDocumentRequested: () => Promise.resolve('{"template":"document"}'),
        onProjectLoaded: () => null,
        onProjectSave: onProjectSaveMock,
        onBack: onBackMock,
        onLogInfoRequested: () => null,
        onEngineInitialized: () => null,
        outputSettings: {},
        uiOptions: { widgets: { backButton: { visible: true } } },
        ...overrides,
    }) as unknown as ProjectConfig;

const renderMainContent = async (projectConfig: ProjectConfig) => {
    await act(async () => {
        renderWithProviders(
            <AppProvider isDocumentLoaded>
                <SubscriberContextProvider subscriber={new Subscriber()}>
                    <MainContent projectConfig={projectConfig} />
                </SubscriberContextProvider>
            </AppProvider>,
        );
    });
};

const openSaveProjectDialog = async (user: ReturnType<typeof userEvent.setup>) => {
    const saveProjectButton = await screen.findByRole('button', { name: 'Save project' });
    await waitFor(() => expect(saveProjectButton).toBeEnabled());
    await user.click(saveProjectButton);
};

describe('New project from template', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        sdkMocks.undoStackCallbacks = [];
        sdkMocks.load.mockResolvedValue({ success: true });
        sdkMocks.loadAndCreateProject.mockResolvedValue({ success: true });
        sdkMocks.getCurrentState.mockResolvedValue({ data: documentJson });
        onSaveMock.mockResolvedValue(undefined);
    });

    describe('loading', () => {
        it('sets the template id and loads the template with loadAndCreateProject', async () => {
            await renderMainContent(createProjectConfig());

            await waitFor(() => expect(sdkMocks.loadAndCreateProject).toHaveBeenCalledWith('{"template":"document"}'));
            expect(sdkMocks.setValue).toHaveBeenCalledWith(expect.any(String), 'template-1');
            expect(sdkMocks.load).not.toHaveBeenCalled();
        });

        it('keeps using document.load for existing projects', async () => {
            await renderMainContent(
                createProjectConfig({
                    isNewProject: undefined,
                    projectId: 'project-1',
                    onSave: undefined,
                }),
            );

            await waitFor(() => expect(sdkMocks.load).toHaveBeenCalledWith('{"template":"document"}'));
            expect(sdkMocks.loadAndCreateProject).not.toHaveBeenCalled();
            expect(screen.queryByText('Create project')).not.toBeInTheDocument();
        });

        it.each([
            ['403110', /no document to create a project from/i],
            ['403197', /has no saved versions/i],
            ['404075', /versions of a component used in this template could not be retrieved/i],
            ['401021', /components connector used by this template is not running or not ready/i],
            ['401022', /components connector used by this template is not running or not ready/i],
        ])('shows a message for engine error %s and hides the create dialog', async (code, message) => {
            sdkMocks.loadAndCreateProject.mockRejectedValue({ cause: { name: code } });

            await renderMainContent(createProjectConfig());

            expect(await screen.findByText(message)).toBeInTheDocument();
            expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument();
        });
    });

    describe('loading failures', () => {
        it('shows the project error dialog when the template info request fails', async () => {
            await renderMainContent(
                createProjectConfig({ onProjectInfoRequested: () => Promise.reject(new Error('info failed')) }),
            );

            expect(await screen.findByText('Project error')).toBeInTheDocument();
            expect(sdkMocks.loadAndCreateProject).not.toHaveBeenCalled();
            expect(screen.queryByRole('button', { name: 'Create' })).not.toBeInTheDocument();
        });

        it('shows the project error dialog when the template info resolves without a template id', async () => {
            await renderMainContent(
                createProjectConfig({
                    onProjectInfoRequested: () =>
                        Promise.resolve({ id: '', name: 'Template name', template: { id: '' } }),
                }),
            );

            expect(await screen.findByText('Project error')).toBeInTheDocument();
            expect(sdkMocks.loadAndCreateProject).not.toHaveBeenCalled();
        });

        it('keeps waiting without an error while the template info is pending', async () => {
            await renderMainContent(createProjectConfig({ onProjectInfoRequested: () => new Promise(jest.fn()) }));

            await waitFor(() => expect(screen.getByRole('button', { name: 'Save project' })).toBeDisabled());
            expect(screen.queryByText('Project error')).not.toBeInTheDocument();
            expect(sdkMocks.loadAndCreateProject).not.toHaveBeenCalled();
        });

        it('goes back directly when back is clicked before the template has loaded', async () => {
            const user = userEvent.setup();
            sdkMocks.loadAndCreateProject.mockReturnValue(new Promise(jest.fn()));
            await renderMainContent(createProjectConfig());

            await user.click(await screen.findByTestId(/back-btn/i));

            expect(onBackMock).toHaveBeenCalled();
            expect(screen.queryByText(/hasn't been saved yet/i)).not.toBeInTheDocument();
        });
    });

    describe('create project dialog', () => {
        it('prefills the template name and confirms with the trimmed name and the document loaded from the template', async () => {
            const user = userEvent.setup();
            await renderMainContent(createProjectConfig());
            await openSaveProjectDialog(user);

            const nameInput = await screen.findByDisplayValue('Template name');
            await user.clear(nameInput);
            await user.type(nameInput, '  My project  ');
            await user.click(screen.getByRole('button', { name: 'Create' }));

            await waitFor(() => expect(onSaveMock).toHaveBeenCalledWith('My project', documentJson));
        });

        it('saves the current document state including edits made before naming', async () => {
            const user = userEvent.setup();
            await renderMainContent(createProjectConfig());

            const editedDocumentJson = '{"document":"edited"}';
            sdkMocks.getCurrentState.mockResolvedValue({ data: editedDocumentJson });
            await openSaveProjectDialog(user);
            await user.click(await screen.findByRole('button', { name: 'Create' }));

            await waitFor(() => expect(onSaveMock).toHaveBeenCalledWith('Template name', editedDocumentJson));
        });

        it('does not call onSave for an empty name', async () => {
            const user = userEvent.setup();
            await renderMainContent(createProjectConfig());
            await openSaveProjectDialog(user);

            const nameInput = await screen.findByDisplayValue('Template name');
            await user.clear(nameInput);
            await user.type(nameInput, '   ');
            await user.click(screen.getByRole('button', { name: 'Create' }));

            expect(await screen.findByText('Enter a project name')).toBeInTheDocument();
            expect(onSaveMock).not.toHaveBeenCalled();
        });

        it.each(['\\', '/', ':', '*', '?', '"', '<', '>', '|'])(
            'does not call onSave for a name containing %s',
            async (character) => {
                const user = userEvent.setup();
                await renderMainContent(createProjectConfig());
                await openSaveProjectDialog(user);

                const nameInput = await screen.findByDisplayValue('Template name');
                await user.clear(nameInput);
                await user.type(nameInput, `bad${character}name`, { skipAutoClose: true });
                await user.click(screen.getByRole('button', { name: 'Create' }));

                expect(await screen.findByText(/cannot contain any of the following characters/i)).toBeInTheDocument();
                expect(onSaveMock).not.toHaveBeenCalled();
            },
        );

        it('disables the actions and shows loading while onSave is pending', async () => {
            const user = userEvent.setup();
            let resolveSave: () => void = () => undefined;
            onSaveMock.mockReturnValue(
                new Promise<void>((resolve) => {
                    resolveSave = resolve;
                }),
            );
            await renderMainContent(createProjectConfig());
            await openSaveProjectDialog(user);

            await screen.findByDisplayValue('Template name');
            await user.click(screen.getByRole('button', { name: 'Create' }));

            await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled());
            expect(screen.getByTestId(/create-project-btn/i)).toBeDisabled();

            await act(async () => resolveSave());
            await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument());
        });

        it('stays on the dialog and shows the error when onSave rejects', async () => {
            const user = userEvent.setup();
            onSaveMock.mockRejectedValue(new Error('Maximum amount of projects reached'));
            await renderMainContent(createProjectConfig());
            await openSaveProjectDialog(user);

            await screen.findByDisplayValue('Template name');
            await user.click(screen.getByRole('button', { name: 'Create' }));

            expect(await screen.findByText('Maximum amount of projects reached')).toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled();
            expect(onBackMock).not.toHaveBeenCalled();
        });

        it('closes the dialog without leaving or saving when cancelling', async () => {
            const user = userEvent.setup();
            await renderMainContent(createProjectConfig());
            await openSaveProjectDialog(user);

            await user.click(await screen.findByRole('button', { name: 'Cancel' }));

            await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument());
            expect(onBackMock).not.toHaveBeenCalled();
            expect(onSaveMock).not.toHaveBeenCalled();
        });

        it('does not open the dialog automatically after loading', async () => {
            await renderMainContent(createProjectConfig());

            await waitFor(() => expect(screen.getByRole('button', { name: 'Save project' })).toBeEnabled());
            expect(screen.queryByDisplayValue('Template name')).not.toBeInTheDocument();
        });
    });

    describe('leaving before saving', () => {
        it('shows the same dialog with the unsaved explanation when back is clicked', async () => {
            const user = userEvent.setup();
            await renderMainContent(createProjectConfig());

            await user.click(await screen.findByTestId(/back-btn/i));

            expect(await screen.findByText('Create project')).toBeInTheDocument();
            expect(screen.getByText(/hasn't been saved yet/i)).toBeInTheDocument();
            expect(screen.getByRole('button', { name: "Don't save" })).toBeInTheDocument();
            expect(screen.getByTestId(/create-project-btn/i)).toBeInTheDocument();
            expect(onBackMock).not.toHaveBeenCalled();
            expect(onSaveMock).not.toHaveBeenCalled();
        });

        it('leaves without saving when "Don\'t save" is clicked from the back dialog', async () => {
            const user = userEvent.setup();
            await renderMainContent(createProjectConfig());

            await user.click(await screen.findByTestId(/back-btn/i));
            await user.click(await screen.findByRole('button', { name: "Don't save" }));

            expect(onBackMock).toHaveBeenCalled();
            expect(onSaveMock).not.toHaveBeenCalled();
        });

        it('does not show the unsaved explanation when opened from the Save project button', async () => {
            const user = userEvent.setup();
            await renderMainContent(createProjectConfig());
            await openSaveProjectDialog(user);

            expect(await screen.findByText('Create project')).toBeInTheDocument();
            expect(screen.queryByText(/hasn't been saved yet/i)).not.toBeInTheDocument();
        });

        it('saves the project from the leave dialog without leaving', async () => {
            const user = userEvent.setup();
            await renderMainContent(createProjectConfig());

            await user.click(await screen.findByTestId(/back-btn/i));
            await user.click(await screen.findByTestId(/create-project-btn/i));

            await waitFor(() => expect(onSaveMock).toHaveBeenCalledWith('Template name', documentJson));
            expect(onBackMock).not.toHaveBeenCalled();
        });
    });

    describe('existing projects', () => {
        it('goes back directly and shows no save project button', async () => {
            const user = userEvent.setup();
            await renderMainContent(
                createProjectConfig({ isNewProject: undefined, projectId: 'project-1', onSave: undefined }),
            );

            await user.click(await screen.findByTestId(/back-btn/i));

            expect(onBackMock).toHaveBeenCalled();
            expect(screen.queryByRole('button', { name: 'Save project' })).not.toBeInTheDocument();
        });
    });

    describe('autosave', () => {
        const triggerUndoStackChange = async () => {
            await waitFor(() => expect(sdkMocks.undoStackCallbacks.length).toBeGreaterThan(0));
            await act(async () => {
                sdkMocks.sdkConfig?.onVariableListChanged([]);
                sdkMocks.undoStackCallbacks.forEach((callback) => callback({ canUndo: true, canRedo: false }));
                sdkMocks.undoStackCallbacks.forEach((callback) => callback({ canUndo: false, canRedo: true }));
                await new Promise((resolve) => {
                    setTimeout(resolve, 800);
                });
            });
        };

        it('does not autosave when the undo stack changes for a new project', async () => {
            await renderMainContent(createProjectConfig());

            await triggerUndoStackChange();

            expect(onProjectSaveMock).not.toHaveBeenCalled();
        });

        it('still autosaves existing projects', async () => {
            await renderMainContent(
                createProjectConfig({ isNewProject: undefined, projectId: 'project-1', onSave: undefined }),
            );

            await triggerUndoStackChange();

            expect(onProjectSaveMock).toHaveBeenCalled();
        });
    });
});
