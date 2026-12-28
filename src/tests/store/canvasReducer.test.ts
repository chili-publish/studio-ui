import EditorSDK, { ViewMode } from '@chili-publish/studio-sdk';
import { mock } from 'jest-mock-extended';
import { mockSdkMethod } from '@tests/utils/mockSdkMethod';
import { setupStore } from '../../store';
import canvasReducer, { selectViewMode, setViewMode, toggleViewMode } from '../../store/reducers/canvasReducer';

describe('canvasReducer', () => {
    const mockSDK = mock<EditorSDK>();

    beforeEach(() => {
        mockSDK.canvas.setViewMode = mockSdkMethod()
            .mockImplementation()
            .mockResolvedValue({ success: true, status: 200, parsedData: null });
        window.StudioUISDK = mockSDK;
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it('should return initial state with preview viewMode', () => {
        expect(canvasReducer(undefined, { type: 'unknown' })).toEqual({
            viewMode: ViewMode.preview,
        });
    });

    it('should handle setViewMode', () => {
        const nextState = canvasReducer({ viewMode: ViewMode.preview }, setViewMode(ViewMode.normal));
        expect(nextState.viewMode).toBe(ViewMode.normal);
    });

    it('should toggle viewMode between preview and normal via SDK', async () => {
        const store = setupStore();
        expect(selectViewMode(store.getState())).toBe(ViewMode.preview);

        await store.dispatch(toggleViewMode());
        expect(mockSDK.canvas.setViewMode).toHaveBeenCalledWith(ViewMode.normal);
        expect(selectViewMode(store.getState())).toBe(ViewMode.normal);

        await store.dispatch(toggleViewMode());
        expect(mockSDK.canvas.setViewMode).toHaveBeenCalledWith(ViewMode.preview);
        expect(selectViewMode(store.getState())).toBe(ViewMode.preview);
    });
});
