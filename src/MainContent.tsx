import {
    ToastVariant,
    UiThemeProvider,
    useDebounce,
    useMobileSize,
    useTabletSize,
    useTheme,
} from '@chili-publish/grafx-shared-components';
import StudioSDK, {
    ConnectorEvent,
    DocumentType,
    Layout,
    LayoutIntent,
    LayoutListItemType,
    LayoutPropertiesType,
    Page,
    PageSize,
    Variable,
    WellKnownConfigurationKeys,
    FrameEditingMode,
} from '@chili-publish/studio-sdk';
import { ConnectorInstance } from '@chili-publish/studio-sdk/lib/src/next';
import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import packageInfo from '../package.json';
import { CanvasContainer, Container, MainContentContainer } from './App.styles';
import AnimationTimeline from './components/animationTimeline/AnimationTimeline';
import {
    ConnectorAuthenticationModal,
    useConnectorAuthentication,
    useConnectorAuthenticationResult,
} from './components/connector-authentication';
import HtmlRenderer from './components/htmlRenderer/HtmlRenderer';
import LeftPanel from './components/layout-panels/leftPanel/LeftPanel';
import LoadDocumentErrorDialog from './components/load-document-error/LoadDocumentErrorDialog';
import Navbar from './components/navbar/Navbar';
import StudioNavbar from './components/navbar/studioNavbar/StudioNavbar';
import { UserInterfaceDetailsContextProvider } from './components/navbar/UserInterfaceDetailsContext';
import Pages from './components/pagesPanel/Pages';
import MobileVariables from './components/variables/mobileVariables/MobileVariables';
import AppProvider from './contexts/AppProvider';
import ShortcutProvider from './contexts/ShortcutManager/ShortcutProvider';
import { useSubscriberContext } from './contexts/Subscriber';
import { UiConfigContextProvider } from './contexts/UiConfigContext';
import { useEditorAuthExpired } from './core/hooks/useEditorAuthExpired';
import { useMediaConnectors } from './editor/useMediaConnectors';
import { useAppDispatch, useAppSelector } from './store';
import { incrementDocumentRefreshCount, setConfiguration } from './store/reducers/documentReducer';
import { LoadDocumentError, Project, ProjectConfig } from './types/types';
import CreateProjectModal, { CreateProjectModalMode } from './components/createProjectModal/CreateProjectModal';
import { getLoadDocumentError } from './utils/loadDocumentErrorMapper';
import { useDataRowExceptionHandler } from './hooks/useDataRowExceptionHandler';
import { APP_WRAPPER_ID } from './utils/constants';
import { useDirection } from './hooks/useDirection';
import { setVariables } from './store/reducers/variableReducer';
import { TokenService } from './services/TokenService';
import { useNotificationManager } from './contexts/NotificantionManager/NotificationManagerContext';
import { useDocumentTools } from './hooks/useDocumentTools';
import Canvas from './Canvas';
import {
    selectedTextProperties,
    setSelectedFrameContent,
    setSelectedFrameLayouts,
    setSelectedTextProperties,
} from './store/reducers/frameReducer';
import InlineTextEditingToolbar from './components/inlineTextEditingToolbar/desktop/InlineTextEditingToolbar';
import MobileInlineTextEditingToolbar from './components/inlineTextEditingToolbar/mobile/MobileInlineTextEditingToolbar';
import { useRichTextInjection } from './hooks/useRichTextInjection';
import { selectIsIntegration } from './store/reducers/appConfigReducer';

const EDITOR_ID = 'studio-ui-chili-editor';

const generateDocumentJson = async (): Promise<string> => {
    const { data } = await window.StudioUISDK.document.getCurrentState();

    if (!data) {
        throw new Error('Document data is empty');
    }

    return data;
};

interface MainContentProps {
    projectConfig: ProjectConfig;
}

const MainContent = ({ projectConfig }: MainContentProps) => {
    const dispatch = useAppDispatch();
    const { addNotification } = useNotificationManager();

    const [fetchedDocument, setFetchedDocument] = useState<string | null>(null);

    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);
    const [animationLength, setAnimationLength] = useState<number | undefined>();
    const [scrubberTimeMs, setScrubberTimeMs] = useState(0);
    const [animationStatus, setAnimationStatus] = useState(false);
    const [currentZoom, setCurrentZoom] = useState<number>(100);
    const [currentProject, setCurrentProject] = useState<Project>();
    const [isDocumentLoaded, setIsDocumentLoaded] = useState(false);
    const [layoutIntent, setLayoutIntent] = useState<LayoutIntent | null>(null);
    const [dataSource, setDataSource] = useState<ConnectorInstance>();

    const [currentSelectedLayout, setSelectedLayout] = useState<Layout | null>(null);
    const [pageSize, setPageSize] = useState<PageSize | null>(null);
    const [layoutPropertiesState, setSelectedPropertiesState] = useState<LayoutPropertiesType>(null);
    const [layouts, setLayouts] = useState<LayoutListItemType[]>([]);

    const [multiLayoutMode, setMultiLayoutMode] = useState(false);

    const [pages, setPages] = useState<Page[]>([]);
    const [activePageId, setActivePageId] = useState<string | null>(null);
    const [loadDocumentError, setLoadDocumentError] = useState<{ isOpen: boolean; error: LoadDocumentError }>();

    const undoStackState = useMemo(() => ({ canUndo, canRedo }), [canUndo, canRedo]);
    const { subscriber: eventSubscriber } = useSubscriberContext();

    const enableAutoSaveRef = useRef(false);
    const newProjectDocumentJsonRef = useRef<string | null>(null);
    const isMobileSize = useMobileSize();
    const isTabletSize = useTabletSize();

    const { canvas } = useTheme();
    const { loadConnectors } = useMediaConnectors();
    const isIntegration = useAppSelector(selectIsIntegration);

    const textProperties = useAppSelector(selectedTextProperties);
    const mobileOrTabletSize = isMobileSize || isTabletSize;
    const mobileInlineTextEditingMode = mobileOrTabletSize && !!textProperties;
    const { injectRichTextRules } = useRichTextInjection();
    const [sdkRef, setSDKRef] = useState<StudioSDK>();
    useDataRowExceptionHandler(sdkRef);
    useDocumentTools(sdkRef, activePageId);

    const { direction, updateDirection } = useDirection();

    // Initialize direction from projectConfig
    useEffect(() => {
        const initialDirection = projectConfig.uiOptions.uiDirection || 'ltr';
        updateDirection(initialDirection);
    }, [projectConfig.uiOptions.uiDirection, updateDirection]);

    const saveDocumentDebounced = useDebounce(() => projectConfig.onProjectSave(generateDocumentJson));

    const { onSave: onSaveNewProject, onBack, isNewProject } = projectConfig;
    const [createProjectDialogMode, setCreateProjectDialogMode] = useState<CreateProjectModalMode | null>(null);

    const handleCreateProject = useCallback(
        async (name: string) => {
            if (!onSaveNewProject) {
                throw new Error('onSave callback was not provided');
            }
            const documentJson = newProjectDocumentJsonRef.current;
            if (!documentJson) {
                throw new Error('The template has not finished loading');
            }
            await onSaveNewProject(name, documentJson);
            setCreateProjectDialogMode(null);
        },
        [onSaveNewProject],
    );

    const handleOpenSaveProjectDialog = useCallback(() => {
        setCreateProjectDialogMode((currentMode) => currentMode ?? 'create');
    }, []);

    const handleCloseCreateProjectDialog = useCallback(() => {
        setCreateProjectDialogMode(null);
    }, []);

    const handleBackClick = useCallback(() => {
        if (isNewProject && isDocumentLoaded) {
            setCreateProjectDialogMode('leave');
            return;
        }
        onBack();
    }, [isDocumentLoaded, isNewProject, onBack]);

    const handleLeaveWithoutSaving = useCallback(() => {
        setCreateProjectDialogMode(null);
        onBack();
    }, [onBack]);

    const {
        pendingAuthentications,
        authResults,
        getProcess: getConnectorAuthenticationProcess,
        createProcess: createAuthenticationProcess,
    } = useConnectorAuthentication();

    useConnectorAuthenticationResult(authResults);

    const handleAuthExpired = useEditorAuthExpired(
        projectConfig?.onConnectorAuthenticationRequested,
        createAuthenticationProcess,
    );

    const zoomToPage = useCallback(async (pageId: string | null = null) => {
        const iframe = document.getElementById(EDITOR_ID)?.getElementsByTagName('iframe')?.[0]?.getBoundingClientRect();
        const zoomParams = {
            pageId,
            left: 0,
            top: 0,
            width: iframe?.width,
            height: iframe?.height,
        };
        await window.StudioUISDK.canvas.zoomToPage(
            zoomParams.pageId,
            zoomParams.left,
            zoomParams.top,
            zoomParams.width,
            zoomParams.height,
        );
    }, []);

    useEffect(() => {
        if (projectConfig.onSetMultiLayout) {
            projectConfig.onSetMultiLayout(setMultiLayoutMode);
        }
    }, [projectConfig, projectConfig.onSetMultiLayout]);

    useEffect(() => {
        const unsubscriber = sdkRef?.config.events.onUndoStackStateChanged.registerCallback(async (stack) => {
            const shouldSaveDocument =
                enableAutoSaveRef.current === true && !projectConfig.sandboxMode && !projectConfig.isNewProject;
            if ((stack.canUndo || stack.canRedo) && shouldSaveDocument) {
                saveDocumentDebounced();
            }
        });
        return () => {
            unsubscriber?.();
        };
    }, [sdkRef]);

    useEffect(() => {
        projectConfig
            .onProjectInfoRequested(projectConfig.projectId)
            .then((project) => {
                setCurrentProject(project);
            })
            .catch((err: Error) => {
                // eslint-disable-next-line no-console
                console.log(`[${MainContent.name}]`, err);
                if (projectConfig.isNewProject) {
                    setLoadDocumentError({ isOpen: true, error: getLoadDocumentError(err) });
                }
                return err;
            });
    }, [projectConfig.onProjectInfoRequested, projectConfig.projectId, projectConfig]);

    useEffect(() => {
        if (!eventSubscriber) {
            return;
        }
        const sdk = new StudioSDK({
            editorId: EDITOR_ID,
            enableNextSubscribers: {
                onVariableListChanged: true,
            },
            onAuthExpired: handleAuthExpired,
            onVariableListChanged: (variableList: Variable[]) => {
                eventSubscriber.emit('onVariableListChanged', variableList);
                dispatch(setVariables(variableList));

                // if (shouldSaveDocument()) {
                //     saveDocumentDebounced();
                // }

                if (enableAutoSaveRef.current === false) {
                    enableAutoSaveRef.current = true;
                }
            },
            onConnectorEvent: (event: ConnectorEvent) => {
                eventSubscriber.emit('onConnectorEvent', event);
            },
            onSelectedLayoutPropertiesChanged: (layoutProperties) => {
                if (layoutProperties) {
                    setSelectedPropertiesState(layoutProperties);
                    setAnimationLength(layoutProperties.timelineLengthMs.value);
                    setLayoutIntent(layoutProperties.intent.value);
                }
            },
            onSelectedLayoutIdChanged: async () => {
                const layout = (await window.StudioUISDK.layout.getSelected()).parsedData;
                const layoutIntentData = layout?.intent.value ?? null;

                setSelectedLayout(layout);
                setLayoutIntent(layoutIntentData);

                if (!multiLayoutMode) {
                    startTransition(() => {
                        zoomToPage();
                    });
                }
                // if (shouldSaveDocument()) {
                //     saveDocumentDebounced();
                // }
            },
            onSelectedFramesLayoutChanged: (frameLayout) => {
                dispatch(setSelectedFrameLayouts(frameLayout ?? null));
            },
            onSelectedFrameContentChanged: (frameContent) => {
                dispatch(setSelectedFrameContent(frameContent));
            },
            onSelectedTextStyleChanged: (textStyle) => {
                dispatch(setSelectedTextProperties(textStyle));
            },
            onScrubberPositionChanged: (animationPlayback) => {
                setAnimationStatus(animationPlayback?.animationIsPlaying || false);
                setScrubberTimeMs(animationPlayback?.currentAnimationTimeMs || 0);
            },
            onUndoStackStateChanged: (undoStackStateValue) => {
                setCanUndo(undoStackStateValue.canUndo);
                setCanRedo(undoStackStateValue.canRedo);
            },
            onZoomChanged: (zoom) => {
                setCurrentZoom(zoom);
            },

            onPagesChanged: (changedPages) => {
                const visiblePages = changedPages?.filter((i) => i.isVisible);
                setPages(visiblePages);
            },
            onSelectedPageIdChanged: (pageId) => {
                setActivePageId(pageId);
                if (!multiLayoutMode) {
                    zoomToPage(pageId);
                }
            },

            onPageSizeChanged: (size) => {
                if (!multiLayoutMode) {
                    zoomToPage(size.id);
                }
                setPageSize(size);
                // if (shouldSaveDocument()) {
                //     saveDocumentDebounced();
                // }
            },
            onCustomUndoDataChanged: (customData: Record<string, string>) => {
                eventSubscriber.emit('onCustomUndoDataChanged', customData);
            },
            onLayoutsChanged: (layoutList) => {
                setLayouts(layoutList);
            },
            onFramesLayoutChanged: () => {
                // if (shouldSaveDocument()) {
                //     saveDocumentDebounced();
                // }
            },
            studioStyling: { uiBackgroundColorHex: canvas.backgroundColor },
            documentType: DocumentType.project,
            studioOptions: {
                shortcutOptions: {
                    debugPanel: { enabled: false },
                    ellipse: { enabled: false },
                    hand: { enabled: true },
                    image: { enabled: false },
                    polygon: { enabled: false },
                    rectangle: { enabled: false },
                    select: { enabled: false },
                    text: { enabled: false },
                    zoom: { enabled: false },
                    viewMode: { enabled: false },
                },
                frameEditingMode: FrameEditingMode.followConstraints,
            },
            editorLink: projectConfig.editorLink,
            isIntegration,
            enableQueryCallCache: true,
            onConnectionError: (error) => {
                addNotification({
                    id: 'init-error',
                    message: 'Something went wrong with loading the components, please try again later.',
                    type: ToastVariant.NEGATIVE,
                    duration: 5000,
                });
                projectConfig.onLoadError?.(error);
            },
        });

        // call onProjectLoaded when the document is loaded
        const onDocumentLoadedUnsubscribe = sdk.config.events.onDocumentLoaded.registerCallback(() => {
            dispatch(incrementDocumentRefreshCount());
            projectConfig.onProjectLoaded?.();
        });

        // Connect to ths SDK
        window.StudioUISDK = sdk;
        window.SDK = sdk;

        setSDKRef(sdk);
        window.StudioUISDK.loadEditor();

        projectConfig.onEngineInitialized(currentProject as Project);

        projectConfig
            .onProjectDocumentRequested(projectConfig.projectId)
            .then((template) => {
                setFetchedDocument(template);
            })
            .catch((err: Error) => {
                // eslint-disable-next-line no-console
                console.log(`[${MainContent.name}]`, err);
                return err;
            });

        // eslint-disable-next-line no-console
        console.table({
            'SDK version': packageInfo.dependencies['@chili-publish/studio-sdk'],
            'Studio UI version': packageInfo.version,
        });
        // eslint-disable-next-line consistent-return
        return () => {
            // Prevent loading multiple iframes
            const iframeContainer = document.getElementsByTagName('iframe')[0];
            iframeContainer?.remove();
            enableAutoSaveRef.current = false;
            onDocumentLoadedUnsubscribe();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eventSubscriber, isIntegration]);

    useEffect(() => {
        if (currentProject?.template?.id) {
            window.StudioUISDK.configuration.setValue(
                WellKnownConfigurationKeys.GraFxStudioTemplateId,
                currentProject.template.id,
            );
        }
    }, [currentProject?.template?.id]);

    useEffect(() => {
        (async () => {
            await TokenService.getInstance().updateEditorToken();
        })();
    }, []);

    useEffect(() => {
        (async () => {
            await window.StudioUISDK.tool.setHand();
        })();
    }, []);

    useEffect(() => {
        dispatch(
            setConfiguration({ graFxStudioEnvironmentApiBaseUrl: projectConfig.graFxStudioEnvironmentApiBaseUrl }),
        );
    }, [dispatch, projectConfig.graFxStudioEnvironmentApiBaseUrl]);

    const newProjectTemplateId = projectConfig.isNewProject ? currentProject?.template?.id : undefined;
    const isProjectInfoResolved = !!currentProject;

    useEffect(() => {
        const loadDocument = async () => {
            if (projectConfig.isNewProject && isProjectInfoResolved && !newProjectTemplateId) {
                setLoadDocumentError({ isOpen: true, error: LoadDocumentError.TECHNICAL_ERROR });
                return;
            }
            if (!fetchedDocument) return;
            if (projectConfig.isNewProject && !newProjectTemplateId) return;

            try {
                await injectRichTextRules();

                if (projectConfig.isNewProject && newProjectTemplateId) {
                    await window.StudioUISDK.configuration.setValue(
                        WellKnownConfigurationKeys.GraFxStudioTemplateId,
                        newProjectTemplateId,
                    );
                }

                const result = projectConfig.isNewProject
                    ? await window.StudioUISDK.document.loadAndCreateProject(fetchedDocument)
                    : await window.StudioUISDK.document.load(fetchedDocument);

                if (projectConfig.isNewProject && result.success) {
                    newProjectDocumentJsonRef.current = await generateDocumentJson();
                }
                setIsDocumentLoaded(result.success);

                loadConnectors();

                window.StudioUISDK.dataSource.getDataSource().then((res) => {
                    setDataSource(res.parsedData ?? undefined);
                });
            } catch (err: unknown) {
                setLoadDocumentError({ isOpen: true, error: getLoadDocumentError(err) });
            }
        };

        loadDocument();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fetchedDocument, isProjectInfoResolved, loadConnectors, newProjectTemplateId]);

    useEffect(() => {
        if (!multiLayoutMode && isDocumentLoaded) zoomToPage();
    }, [isDocumentLoaded, multiLayoutMode, zoomToPage]);

    const isSaveProjectDisabled = !isDocumentLoaded || !!loadDocumentError?.isOpen;

    const navbarProps = useMemo(
        () => ({
            projectName: currentProject?.name || projectConfig.projectName || '',
            goBack: handleBackClick,
            projectConfig,
            undoStackState,
            zoom: currentZoom,
            selectedLayoutId: currentSelectedLayout?.id ?? null,
            saveProject: isNewProject
                ? { onClick: handleOpenSaveProjectDialog, disabled: isSaveProjectDisabled }
                : undefined,
        }),
        [
            currentProject?.name,
            projectConfig,
            undoStackState,
            currentZoom,
            currentSelectedLayout?.id,
            handleBackClick,
            handleOpenSaveProjectDialog,
            isNewProject,
            isSaveProjectDisabled,
        ],
    );

    const layoutSectionUIOptions = {
        visible: !multiLayoutMode,
        layoutSwitcherVisible: projectConfig.uiOptions.layoutSection?.layoutSwitcherVisible,
        title: projectConfig.uiOptions.layoutSection?.title,
    };
    return (
        <AppProvider isDocumentLoaded={isDocumentLoaded} isAnimationPlaying={animationStatus} dataSource={dataSource}>
            <ShortcutProvider projectConfig={projectConfig} undoStackState={undoStackState} zoom={currentZoom}>
                <UiConfigContextProvider projectConfig={projectConfig}>
                    <Container id={APP_WRAPPER_ID} dir={direction}>
                        <UserInterfaceDetailsContextProvider projectConfig={projectConfig} layoutIntent={layoutIntent}>
                            {/* eslint-disable-next-line no-nested-ternary */}
                            {projectConfig.uiOptions.widgets?.navBar?.visible ===
                            false ? null : projectConfig.sandboxMode ? (
                                <UiThemeProvider theme="studio" mode="dark">
                                    {}
                                    <StudioNavbar {...navbarProps} />
                                </UiThemeProvider>
                            ) : (
                                <Navbar {...navbarProps} />
                            )}

                            <MainContentContainer
                                sandboxMode={projectConfig.sandboxMode}
                                fullHeight={projectConfig.uiOptions.widgets?.navBar?.visible === false}
                            >
                                {!isMobileSize && (
                                    <LeftPanel
                                        selectedLayout={currentSelectedLayout}
                                        layouts={layouts}
                                        layoutPropertiesState={layoutPropertiesState}
                                        pageSize={pageSize ?? undefined}
                                        layoutSectionUIOptions={layoutSectionUIOptions}
                                    />
                                )}
                                <CanvasContainer>
                                    {!mobileOrTabletSize && <InlineTextEditingToolbar />}
                                    {isMobileSize && (
                                        <MobileVariables
                                            selectedLayout={currentSelectedLayout}
                                            layouts={layouts}
                                            layoutPropertiesState={layoutPropertiesState}
                                            pageSize={pageSize ?? undefined}
                                            layoutSectionUIOptions={layoutSectionUIOptions}
                                            isTimelineDisplayed={layoutIntent === LayoutIntent.digitalAnimated}
                                            isPagesPanelDisplayed={
                                                layoutIntent === LayoutIntent.print && pages?.length > 1
                                            }
                                        />
                                    )}
                                    {projectConfig.customElement && (
                                        <HtmlRenderer
                                            content={projectConfig.customElement}
                                            isVisible={multiLayoutMode}
                                        />
                                    )}
                                    <Canvas
                                        layoutIntent={layoutIntent}
                                        pages={pages}
                                        projectConfig={projectConfig}
                                        multiLayoutMode={multiLayoutMode}
                                        editorId={EDITOR_ID}
                                    />

                                    {!mobileInlineTextEditingMode &&
                                    layoutIntent === LayoutIntent.digitalAnimated &&
                                    typeof animationLength === 'number' ? (
                                        <AnimationTimeline
                                            scrubberTimeMs={scrubberTimeMs}
                                            animationLength={animationLength}
                                            isAnimationPlaying={animationStatus}
                                        />
                                    ) : null}
                                    {!mobileInlineTextEditingMode &&
                                    layoutIntent === LayoutIntent.print &&
                                    pages?.length > 1 ? (
                                        <Pages
                                            pages={pages}
                                            activePageId={activePageId}
                                            layoutDetails={{
                                                selectedLayout: currentSelectedLayout,
                                                layouts,
                                                layoutSectionUIOptions,
                                            }}
                                        />
                                    ) : null}
                                    {mobileInlineTextEditingMode && <MobileInlineTextEditingToolbar />}
                                </CanvasContainer>
                            </MainContentContainer>
                        </UserInterfaceDetailsContextProvider>
                        <LoadDocumentErrorDialog loadDocumentError={loadDocumentError} goBack={projectConfig?.onBack} />
                        {projectConfig.isNewProject &&
                        isDocumentLoaded &&
                        !loadDocumentError?.isOpen &&
                        createProjectDialogMode ? (
                            <CreateProjectModal
                                defaultName={projectConfig.projectName || currentProject?.name || ''}
                                mode={createProjectDialogMode}
                                onCreate={handleCreateProject}
                                onClose={handleCloseCreateProjectDialog}
                                onLeaveWithoutSaving={handleLeaveWithoutSaving}
                            />
                        ) : null}
                        {pendingAuthentications.length > 0 &&
                            pendingAuthentications.map((authFlow) => (
                                <ConnectorAuthenticationModal
                                    key={authFlow.remoteConnectorId}
                                    name={authFlow.connectorName}
                                    onConfirm={() =>
                                        getConnectorAuthenticationProcess(authFlow.remoteConnectorId)?.start()
                                    }
                                    onCancel={() =>
                                        getConnectorAuthenticationProcess(authFlow.remoteConnectorId)?.cancel()
                                    }
                                />
                            ))}
                    </Container>
                </UiConfigContextProvider>
            </ShortcutProvider>
        </AppProvider>
    );
};

export default React.memo(MainContent);
