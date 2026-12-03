import {
    Button,
    ButtonVariant,
    Input,
    ModalLayout,
    ModalSize,
    ValidationTypes,
} from '@chili-publish/grafx-shared-components';
import { ChangeEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useUITranslations } from '../../core/hooks/useUITranslations';
import { APP_WRAPPER_ID } from '../../utils/constants';
import { getDataIdForSUI, getDataTestIdForSUI } from '../../utils/dataIds';
import { getLoadDocumentError, getLoadDocumentErrorMessage } from '../../utils/loadDocumentErrorMapper';

const INVALID_PROJECT_NAME_CHARACTERS = /[\\/:*?"<>|]/;

interface CreateProjectModalProps {
    defaultName: string;
    onCreate: (name: string) => Promise<void>;
    onClose: () => void;
}

const CreateProjectModal = ({ defaultName, onCreate, onClose }: CreateProjectModalProps) => {
    const { getUITranslation } = useUITranslations();
    const [name, setName] = useState(defaultName);
    const [errorMessage, setErrorMessage] = useState('');
    const [isPending, setIsPending] = useState(false);
    const isNameEditedRef = useRef(false);

    useEffect(() => {
        if (!isNameEditedRef.current) {
            setName(defaultName);
        }
    }, [defaultName]);

    const handleNameChange = (event: ChangeEvent<HTMLInputElement>) => {
        isNameEditedRef.current = true;
        setName(event.target.value);
    };

    const handleCreate = useCallback(async () => {
        if (isPending) return;

        const trimmedName = name.trim();
        if (!trimmedName) {
            setErrorMessage(getUITranslation(['modals', 'createProject', 'emptyNameError'], 'Enter a project name'));
            return;
        }
        if (INVALID_PROJECT_NAME_CHARACTERS.test(trimmedName)) {
            setErrorMessage(
                getUITranslation(
                    ['modals', 'createProject', 'invalidNameError'],
                    'A project name cannot contain any of the following characters: \\ / : * ? " < > |',
                ),
            );
            return;
        }

        setErrorMessage('');
        setIsPending(true);
        try {
            await onCreate(trimmedName);
        } catch (error) {
            const mappedMessage = getLoadDocumentErrorMessage(getLoadDocumentError(error));
            setErrorMessage(mappedMessage ?? (error as Error)?.message ?? 'The project could not be created.');
        } finally {
            setIsPending(false);
        }
    }, [getUITranslation, isPending, name, onCreate]);

    const handleClose = useCallback(() => {
        if (isPending) return;
        onClose();
    }, [isPending, onClose]);

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            handleCreate();
        }
    };

    return (
        <ModalLayout.Container
            id="create-project-dialog"
            dataId={getDataIdForSUI('create-project-dialog')}
            dataTestId={getDataTestIdForSUI('create-project-dialog')}
            anchorId={APP_WRAPPER_ID}
            size={ModalSize.M}
            isVisible
            isDraggable
            onClose={handleClose}
        >
            <ModalLayout.Title>
                {getUITranslation(['modals', 'createProject', 'title'], 'Create project')}
            </ModalLayout.Title>
            <ModalLayout.Body>
                <Input
                    type="text"
                    id="create-project-name"
                    dataId={getDataIdForSUI('create-project-name')}
                    dataTestId={getDataTestIdForSUI('create-project-name')}
                    name="name"
                    label={getUITranslation(['modals', 'createProject', 'nameLabel'], 'Project name (required)')}
                    placeholder={getUITranslation(
                        ['modals', 'createProject', 'namePlaceholder'],
                        'Enter a project name',
                    )}
                    spellCheck={false}
                    value={name}
                    disabled={isPending}
                    onChange={handleNameChange}
                    onKeyDown={handleKeyDown}
                    width="100%"
                    validation={errorMessage ? ValidationTypes.ERROR : undefined}
                    validationErrorMessage={errorMessage}
                />
            </ModalLayout.Body>
            <ModalLayout.Footer>
                <Button
                    id={getDataIdForSUI('create-project-cancel-btn')}
                    dataTestId={getDataTestIdForSUI('create-project-cancel-btn')}
                    variant={ButtonVariant.tertiary}
                    onClick={handleClose}
                    disabled={isPending}
                    label={getUITranslation(['modals', 'createProject', 'cancelBtnLabel'], 'Cancel')}
                />
                <Button
                    id={getDataIdForSUI('create-project-btn')}
                    dataTestId={getDataTestIdForSUI('create-project-btn')}
                    variant={ButtonVariant.primary}
                    onClick={handleCreate}
                    disabled={isPending}
                    loading={isPending}
                    label={getUITranslation(['modals', 'createProject', 'createBtnLabel'], 'Create')}
                />
            </ModalLayout.Footer>
        </ModalLayout.Container>
    );
};

export default CreateProjectModal;
