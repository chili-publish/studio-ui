// This is an entry point when running standalone version of studio workspace in dev mode
// It's not going to be bundled to the main `bundle.js` file

import { ConnectorAuthenticationRequest } from 'src/types/types';
import StudioUI from '../main';
import { TemplateManager } from './template-manager';
import { IntegrationTokenManager } from './token-manager/integration';
import { TokenManager } from './token-manager/user-password';
import { EngineVersionManager } from './version-manager';

(async () => {
    let urlParams = new URLSearchParams(window.location.search);
    const integrationTest = urlParams.get('demo') === 'integration';

    const tokenManager = integrationTest ? new IntegrationTokenManager() : new TokenManager();

    // state after redirection
    if (urlParams.has('code')) {
        const res = await tokenManager.redirectCallback();
        if (res.appState) {
            window.history.replaceState(null, '', res.appState.returnTo);
            urlParams = new URLSearchParams(window.location.search);
        }
    }

    const authToken = await tokenManager.getAccessToken();

    const engineVersionManager = new EngineVersionManager(authToken);
    const engineVersion = urlParams.get('engine') ?? 'main';
    const engineCommitSha =
        urlParams.get('engineCommitSha') ?? (await engineVersionManager.getLatestCommitSha(engineVersion));

    // The following will take released versions in consideration
    const engineRegex = /^\d+\.\d+\.\d+$/;

    const envName = import.meta.env.VITE_ENVIRONMENT_NAME;
    const projectId = import.meta.env.VITE_PROJECT_ID;

    // Sandbox mode environment variables
    const sandboxMode = import.meta.env.VITE_SANDBOX_MODE === 'true';
    const templateId = import.meta.env.VITE_TEMPLATE_ID;

    // New project mode: preview a template and ask for a name before a project exists
    const newProjectMode = import.meta.env.VITE_NEW_PROJECT_MODE === 'true' || urlParams.get('newProject') === 'true';

    const baseUrl =
        import.meta.env.VITE_BASE_ENVIRONMENT_API_URL ??
        `https://${envName}.cpstaging.online/grafx/api/v1/environment/${envName}`; // Or different baseUrl

    const engineSource = engineRegex.test(engineVersion) ? engineVersion : `${engineVersion}-${engineCommitSha}`;

    // Base configuration shared between regular and sandbox modes
    const baseConfig = {
        projectId,
        projectName: 'Dev Run',
        isDev: true,
        uiOptions: {
            widgets: {
                backButton: { visible: true },
                navBar: { visible: true },
                bottomBar: { visible: true },
                downloadButton: { visible: true },
            },
        },
        selector: 'sui-root',
        graFxStudioEnvironmentApiBaseUrl: `${baseUrl}`,
        authToken,
        editorLink: `https://stgrafxstudiodevpublic.blob.core.windows.net/editor/${engineSource}/web`,
        refreshTokenAction: () => tokenManager.refreshToken(),
        onConnectorAuthenticationRequested: (request: ConnectorAuthenticationRequest) => {
            return Promise.reject(new Error(`Authorization failed for ${request.name} (${request.id})`));
        },
        // eslint-disable-next-line no-console
        onVariableFocus: (id: string) => console.log('focused var: ', id),
        // eslint-disable-next-line no-console
        onVariableBlur: (id: string) => console.log('blurred var: ', id),
        // eslint-disable-next-line no-console, @typescript-eslint/no-explicit-any
        onVariableValueChangedCompleted: async (id: string, value: any) => console.log('changed var: ', id, value),
        // eslint-disable-next-line no-console
        onProjectLoaded: () => console.log('project loaded'),
        // eslint-disable-next-line no-underscore-dangle
        ...(window.__PROJECT_CONFIG__ || {}),
    };

    // Validation for regular mode
    if (!engineRegex.test(engineVersion) && !engineCommitSha) {
        let messageString = `Please make sure to specify the`;
        if (!engineCommitSha) {
            messageString += ` engineCommitSha`;
        }
        alert(messageString);

        return;
    }

    if (sandboxMode) {
        const templateManager = new TemplateManager(authToken, baseUrl, templateId);
        // Sandbox mode configuration
        StudioUI.studioUILoaderConfig({
            ...baseConfig,
            projectId: templateId,
            projectName: 'Sandbox mode',
            sandboxMode: true,
            userInterfaceID: undefined,
            uiOptions: {
                uiTheme: 'dark',
                widgets: {
                    downloadButton: { visible: true },
                    backButton: { visible: true },
                },
            },
            onSandboxModeToggle: () => {
                // eslint-disable-next-line no-console
                console.log('Sandbox mode toggle requested');
            },
            onProjectDocumentRequested: async () => {
                return JSON.stringify(await templateManager.getTemplateDocumentAsString());
            },
            onProjectInfoRequested: async () => ({
                id: templateId,
                name: 'Sandbox mode',
                template: {
                    id: templateId,
                },
            }),
        });
    } else if (newProjectMode) {
        const newProjectTemplateId = urlParams.get('templateId') ?? templateId;
        const newProjectTemplateName = urlParams.get('templateName') ?? 'New project';
        const newProjectTemplateManager = new TemplateManager(authToken, baseUrl, newProjectTemplateId);

        StudioUI.studioUILoaderConfig({
            ...baseConfig,
            projectId: undefined,
            projectName: newProjectTemplateName,
            isNewProject: true,
            uiOptions: {
                ...baseConfig.uiOptions,
                widgets: {
                    ...baseConfig.uiOptions.widgets,
                    downloadButton: { visible: false },
                    backButton: {
                        visible: true,
                        // eslint-disable-next-line no-console
                        event: () => console.log('Back requested'),
                    },
                },
            },
            onProjectInfoRequested: async () => ({
                id: '',
                name: newProjectTemplateName,
                template: { id: newProjectTemplateId },
            }),
            onProjectDocumentRequested: async () =>
                JSON.stringify(await newProjectTemplateManager.getTemplateDocumentAsString()),
            onSave: async (name: string, documentJson: string) => {
                // eslint-disable-next-line no-console
                console.log('onSave called', { name, documentLength: documentJson.length, documentJson });
                await new Promise((resolve) => {
                    setTimeout(resolve, 1500);
                });
                if (urlParams.get('saveError') === 'true') {
                    throw new Error('Simulated save error');
                }
            },
        });
    } else {
        // Regular mode configuration + integration tests
        StudioUI.studioUILoaderConfig(baseConfig);
    }
})();
