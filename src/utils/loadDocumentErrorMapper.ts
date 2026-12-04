import { LoadDocumentError } from '../types/types';

const ENGINE_ERROR_CODE_TO_LOAD_DOCUMENT_ERROR: Record<string, LoadDocumentError> = {
    '303011': LoadDocumentError.PARSING_ERROR,
    '303012': LoadDocumentError.FORMAT_ERROR,
    '303001': LoadDocumentError.VERSION_ERROR,
    '403110': LoadDocumentError.NO_DOCUMENT_ERROR,
    '403197': LoadDocumentError.COMPONENT_NO_VERSIONS_ERROR,
    '404075': LoadDocumentError.COMPONENT_VERSIONS_REQUEST_ERROR,
    '401021': LoadDocumentError.COMPONENTS_CONNECTOR_UNAVAILABLE_ERROR,
    '401022': LoadDocumentError.COMPONENTS_CONNECTOR_UNAVAILABLE_ERROR,
};

export const getEngineErrorCode = (error: unknown): string | undefined =>
    ((error as Error | undefined)?.cause as { name?: string } | undefined)?.name;

export const getLoadDocumentError = (error: unknown): LoadDocumentError =>
    ENGINE_ERROR_CODE_TO_LOAD_DOCUMENT_ERROR[getEngineErrorCode(error) ?? ''] ?? LoadDocumentError.TECHNICAL_ERROR;

export const getLoadDocumentErrorMessage = (loadDocumentError: LoadDocumentError): string | undefined => {
    switch (loadDocumentError) {
        case LoadDocumentError.NO_DOCUMENT_ERROR:
            return 'The template could not be loaded, so there is no document to create a project from.';
        case LoadDocumentError.COMPONENT_NO_VERSIONS_ERROR:
            return 'The template uses a component that has no saved versions. For further assistance, please contact your Admin.';
        case LoadDocumentError.COMPONENT_VERSIONS_REQUEST_ERROR:
            return 'The versions of a component used in this template could not be retrieved. The component might have been deleted, or you might not have access to it.';
        case LoadDocumentError.COMPONENTS_CONNECTOR_UNAVAILABLE_ERROR:
            return 'The components connector used by this template is not running or not ready. For further assistance, please contact your Admin.';
        default:
            return undefined;
    }
};
