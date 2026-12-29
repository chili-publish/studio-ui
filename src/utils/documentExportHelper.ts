import {
    DataItem,
    DataSourceVariable,
    DataSourceVariableSourceType,
    DownloadFormats,
    Id,
    Variable,
    VariableType,
} from '@chili-publish/studio-sdk';
import { FetchError, ResponseError } from '@chili-publish/environment-client-api';
import { DataConnectorConfiguration } from '../types/OutputGenerationTypes';
import { TaskPollingRetryConfig } from '../types/TaskPollingTypes';
import { ApiError, DownloadLinkResult } from '../types/types';
import { getConnectorConfigurationOptions, getEnvId } from './connectors';
import { EnvironmentApiService } from '../services/EnvironmentApiService';

type TaskId = string;

export const TASK_POLL_INTERVAL_MS = 2000;

export const TASK_POLLING_RETRY_CONFIG: TaskPollingRetryConfig = {
    retryableStatusCodes: [502, 503, 504],
    retryDelaysMs: [TASK_POLL_INTERVAL_MS, TASK_POLL_INTERVAL_MS, TASK_POLL_INTERVAL_MS, 10000, 30000],
};

const wait = (delayMs: number) => new Promise<void>((resolve) => setTimeout(resolve, delayMs));

export const isRetryableTaskError = (error: unknown): boolean => {
    if (error instanceof FetchError) {
        return true;
    }
    if (error instanceof ResponseError) {
        return TASK_POLLING_RETRY_CONFIG.retryableStatusCodes.includes(error.response.status);
    }
    return false;
};

/**
 * Fetches the task status, retrying transient gateway errors (502/503/504) and network errors
 * following the delays defined in TASK_POLLING_RETRY_CONFIG. Throws the last error when retries are exhausted.
 */
const getTaskStatusWithRetry = async (
    taskId: string,
    environmentApiService: EnvironmentApiService,
    retryIndex = 0,
): ReturnType<EnvironmentApiService['getTaskStatus']> => {
    try {
        return await environmentApiService.getTaskStatus(taskId);
    } catch (error) {
        const nextDelayMs = TASK_POLLING_RETRY_CONFIG.retryDelaysMs[retryIndex];
        if (nextDelayMs === undefined || !isRetryableTaskError(error)) {
            throw error;
        }
        await wait(nextDelayMs);
        return getTaskStatusWithRetry(taskId, environmentApiService, retryIndex + 1);
    }
};

type StudioDownloadLinkResult = Omit<DownloadLinkResult, 'success' | 'parsedData'> | TaskId;

const getInjectedVariableEntries = async (body: string) => {
    const documentVariables = JSON.parse(body)?.variables;
    return documentVariables?.length > 0
        ? (
              await Promise.all(
                  documentVariables
                      ?.filter(
                          (variable: Variable) =>
                              variable.type === VariableType.dataSource &&
                              (variable as DataSourceVariable)?.value?.type === DataSourceVariableSourceType.injected,
                      )
                      ?.map(async (variable: Variable) => {
                          const injectedData = await window.StudioUISDK.variable.dataSource.getInjectedData(
                              variable.id,
                          );
                          if (injectedData?.parsedData?.data?.length === 0) {
                              return null;
                          }
                          return { [variable.name]: injectedData?.parsedData?.data ?? [] };
                      }),
              )
          ).filter((entry: Record<string, DataItem[]> | null) => entry !== null)
        : [];
};
/**
 * This method will call an external api to create a download url using environment client API
 * The video will be generated in the dimensions (and resolution) of the layout.
 * This means that any upscaling (e.g. playing the video full screen on a 4k monitor) will result in interpolation (= quality loss).
 * @param format The format of a downloadable url
 * @param layoutId id of layout to be downloaded
 * @param environmentApiService Environment API service instance
 * @returns the download link
 */
export const exportDocument = async (
    format: DownloadFormats,
    layoutId: Id,
    projectId: Id | undefined,
    outputSettingsId: string | undefined,
    isSandboxMode: boolean,
    environmentApiService: EnvironmentApiService,
    isDev: boolean,
): Promise<StudioDownloadLinkResult> => {
    try {
        const documentResponse = await window.StudioUISDK.document.getCurrentState();
        let engineVersion: string | null = null;

        if (isDev) {
            const queryString = window.location.search;
            const urlParams = new URLSearchParams(queryString);
            engineVersion = urlParams.get('engine');
            engineVersion = engineVersion?.toLowerCase() === 'latest' ? 'main' : engineVersion;
            const engineCommitSha = urlParams.get('engineCommitSha');
            if (engineVersion) {
                if (/^\d+$/.test(engineVersion)) {
                    engineVersion = `prs/${engineVersion}`;
                }
            } else {
                engineVersion = (documentResponse.parsedData as unknown as { engineVersion: string })?.engineVersion;
            }
            if (engineCommitSha) engineVersion += `-${engineCommitSha}`;
        }

        const dataConnectorConfig = await getDataSourceConfigWithEnvironmentApi(
            outputSettingsId,
            environmentApiService,
        );

        const dataSourceBatchOutputOff = !dataConnectorConfig;

        const body = documentResponse.data as string;

        const injectedVariableEntries: Record<string, DataItem[]>[] = dataSourceBatchOutputOff
            ? await getInjectedVariableEntries(body)
            : [];

        const requestBody = {
            outputSettingsId,
            layoutsToExport: [layoutId],
            engineVersion,
            documentContent: JSON.parse(body),
            dataConnectorConfig,
            ...(isSandboxMode ? { templateId: projectId } : { projectId }),
            ...(injectedVariableEntries.length > 0 ? { variables: injectedVariableEntries } : {}),
        };

        const response = await environmentApiService.generateOutput(format, requestBody);

        if ('status' in response) {
            const err = response as unknown as ApiError;
            return {
                status: Number.parseInt(err.status),
                error: err.detail,
                data: undefined,
            };
        }

        const pollingResult = await startPollingOnEndpoint(response.data.taskId, environmentApiService);

        if (pollingResult === null) {
            return {
                status: 500,
                error: 'Error during polling',
                data: undefined,
            };
        }

        return response.data.taskId;
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error('Error exporting document:', err);
        return {
            status: 500,
            error: 'Unexpected error during polling',
            data: undefined,
        };
    }
};

/**
 * This method will call the environment client API to check task status until the task is completed
 * @param taskInfoUrl URL containing the task info endpoint
 * @param environmentApiService Environment API service instance
 * @returns task result when completed
 */
const startPollingOnEndpoint = async (taskId: string, environmentApiService: EnvironmentApiService) => {
    try {
        if (!taskId) {
            // eslint-disable-next-line no-console
            console.error('No task ID provided');
            return null;
        }

        // Use environment client API to get task status
        const taskStatus = await getTaskStatusWithRetry(taskId, environmentApiService);

        if (taskStatus === null) {
            // Task is still in progress, wait and poll again

            await wait(TASK_POLL_INTERVAL_MS);
            return await startPollingOnEndpoint(taskId, environmentApiService);
        }

        return taskStatus;
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error('Error polling task status:', err);
        return null;
    }
};

const getDataSourceConfigWithEnvironmentApi = async (
    outputSettingsId: string | undefined,
    environmentApiService: EnvironmentApiService,
): Promise<DataConnectorConfiguration | undefined> => {
    if (!outputSettingsId) {
        return undefined;
    }
    const { parsedData: dataSource } = await window.StudioUISDK.dataSource.getDataSource();
    if (!dataSource) {
        return undefined;
    }

    const setting = await environmentApiService.getOutputSettingsById(outputSettingsId);

    if (!(setting as { dataSourceEnabled: boolean }).dataSourceEnabled) {
        // TODO: Type this properly when environment client API types are updated
        return undefined;
    }
    return {
        dataConnectorId: getEnvId(dataSource),
        dataConnectorParameters: {
            context: await getConnectorConfigurationOptions(dataSource.id),
        },
    };
};

/**
 * This method will check if a string has a trailing slash
 * @param incomingUrl string to check
 * @returns the string with a trailing slash
 */
export const addTrailingSlash = (incomingUrl: string): string => {
    return incomingUrl.endsWith('/') ? incomingUrl : `${incomingUrl}/`;
};

export default { exportDocument, addTrailingSlash };
