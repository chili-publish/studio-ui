import EditorSDK, { ViewMode } from '@chili-publish/studio-sdk';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mock } from 'jest-mock-extended';
import { renderWithProviders } from '@tests/mocks/Provider';
import AppProvider from '../../contexts/AppProvider';
import ShortcutProvider from '../../contexts/ShortcutManager/ShortcutProvider';
import { ProjectConfig } from '../../types/types';
import { mockSdkMethod } from '@tests/utils/mockSdkMethod';

describe('ShortcutProvider', () => {
    const mockSDK = mock<EditorSDK>();

    mockSDK.undoManager.undo = mockSdkMethod().mockImplementation().mockReturnValue({ success: true, code: 200 });

    mockSDK.undoManager.redo = mockSdkMethod().mockImplementation().mockReturnValue({ success: true, code: 200 });

    mockSDK.canvas.setZoomPercentage = mockSdkMethod()
        .mockImplementation()
        .mockReturnValue({ success: true, code: 200 });

    mockSDK.canvas.setViewMode = mockSdkMethod()
        .mockImplementation()
        .mockResolvedValue({ success: true, status: 200, parsedData: null });

    window.StudioUISDK = mockSDK;

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('triggers the sandbox toggle shortcut', async () => {
        const user = userEvent.setup();
        const onSandboxModeToggleFn = mockSdkMethod();
        const projectConfig = { onSandboxModeToggle: onSandboxModeToggleFn } as unknown as ProjectConfig;
        renderWithProviders(
            <AppProvider isDocumentLoaded>
                <ShortcutProvider
                    projectConfig={projectConfig}
                    zoom={100}
                    undoStackState={{ canRedo: true, canUndo: true }}
                >
                    <h1>This is a test</h1>
                </ShortcutProvider>
            </AppProvider>,
        );
        expect(onSandboxModeToggleFn).not.toHaveBeenCalled();
        await user.keyboard('m');
        expect(onSandboxModeToggleFn).toHaveBeenCalled();
    });

    it('triggers undo shortcut', async () => {
        const onSandboxModeToggleFn = mockSdkMethod();
        const projectConfig = { onSandboxModeToggle: onSandboxModeToggleFn } as unknown as ProjectConfig;
        renderWithProviders(
            <AppProvider isDocumentLoaded>
                <ShortcutProvider
                    projectConfig={projectConfig}
                    zoom={100}
                    undoStackState={{ canRedo: true, canUndo: true }}
                >
                    <h1>This is a test</h1>
                </ShortcutProvider>
            </AppProvider>,
        );
        expect(mockSDK.undoManager.undo).not.toHaveBeenCalled();
        fireEvent.keyDown(screen.getByText('This is a test'), { key: 'z', ctrlKey: true });
        expect(mockSDK.undoManager.undo).toHaveBeenCalled();
    });

    it('triggers redo shortcut', async () => {
        const projectConfig = {} as unknown as ProjectConfig;
        renderWithProviders(
            <AppProvider isDocumentLoaded>
                <ShortcutProvider
                    projectConfig={projectConfig}
                    zoom={100}
                    undoStackState={{ canRedo: true, canUndo: true }}
                >
                    <h1>This is a test</h1>
                </ShortcutProvider>
            </AppProvider>,
        );
        expect(mockSDK.undoManager.redo).not.toHaveBeenCalled();
        fireEvent.keyDown(screen.getByText('This is a test'), { ctrlKey: true, shiftKey: true, key: 'Z' });
        expect(mockSDK.undoManager.redo).toHaveBeenCalled();
    });

    it('triggers zoom in shortcut', async () => {
        const projectConfig = {} as unknown as ProjectConfig;
        const zoom = 150;
        renderWithProviders(
            <AppProvider isDocumentLoaded>
                <ShortcutProvider
                    projectConfig={projectConfig}
                    zoom={zoom}
                    undoStackState={{ canRedo: true, canUndo: true }}
                >
                    <h1>This is a test</h1>
                </ShortcutProvider>
            </AppProvider>,
        );
        fireEvent.keyDown(screen.getByText('This is a test'), { key: '+', ctrlKey: true });
        expect(mockSDK.canvas.setZoomPercentage).toHaveBeenCalledWith(zoom * 1.142);
    });

    it('triggers zoom out shortcut', async () => {
        const projectConfig = {} as unknown as ProjectConfig;
        const zoom = 120;
        renderWithProviders(
            <AppProvider isDocumentLoaded>
                <ShortcutProvider
                    projectConfig={projectConfig}
                    zoom={zoom}
                    undoStackState={{ canRedo: true, canUndo: true }}
                >
                    <h1>This is a test</h1>
                </ShortcutProvider>
            </AppProvider>,
        );
        fireEvent.keyDown(screen.getByText('This is a test'), { key: '-', ctrlKey: true });
        expect(mockSDK.canvas.setZoomPercentage).toHaveBeenCalledWith(zoom * 0.875);
    });

    it('triggers view mode toggle shortcut in sandbox mode when document is loaded', async () => {
        const user = userEvent.setup();
        const projectConfig = { sandboxMode: true } as unknown as ProjectConfig;
        renderWithProviders(
            <AppProvider isDocumentLoaded>
                <ShortcutProvider
                    projectConfig={projectConfig}
                    zoom={100}
                    undoStackState={{ canRedo: true, canUndo: true }}
                >
                    <h1>This is a test</h1>
                </ShortcutProvider>
            </AppProvider>,
        );

        await user.keyboard('w');
        await waitFor(() => {
            expect(mockSDK.canvas.setViewMode).toHaveBeenCalledWith(ViewMode.normal);
        });

        await user.keyboard('w');
        await waitFor(() => {
            expect(mockSDK.canvas.setViewMode).toHaveBeenCalledWith(ViewMode.preview);
        });
    });

    it('does not trigger view mode toggle shortcut when not in sandbox mode', async () => {
        const user = userEvent.setup();
        const projectConfig = { sandboxMode: false } as unknown as ProjectConfig;
        renderWithProviders(
            <AppProvider isDocumentLoaded>
                <ShortcutProvider
                    projectConfig={projectConfig}
                    zoom={100}
                    undoStackState={{ canRedo: true, canUndo: true }}
                >
                    <h1>This is a test</h1>
                </ShortcutProvider>
            </AppProvider>,
        );

        await user.keyboard('w');
        expect(mockSDK.canvas.setViewMode).not.toHaveBeenCalled();
    });

    it('does not trigger view mode toggle shortcut when document is not loaded', async () => {
        const user = userEvent.setup();
        const projectConfig = { sandboxMode: true } as unknown as ProjectConfig;
        renderWithProviders(
            <AppProvider isDocumentLoaded={false}>
                <ShortcutProvider
                    projectConfig={projectConfig}
                    zoom={100}
                    undoStackState={{ canRedo: true, canUndo: true }}
                >
                    <h1>This is a test</h1>
                </ShortcutProvider>
            </AppProvider>,
        );

        await user.keyboard('w');
        expect(mockSDK.canvas.setViewMode).not.toHaveBeenCalled();
    });
});
