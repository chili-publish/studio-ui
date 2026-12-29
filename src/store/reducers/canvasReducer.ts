import { ViewMode } from '@chili-publish/studio-sdk';
import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '../index';

export interface CanvasState {
    viewMode: ViewMode;
}

const initialState: CanvasState = {
    viewMode: ViewMode.preview,
};

export const toggleViewMode = createAsyncThunk('canvas/toggleViewMode', async (_, { getState }) => {
    const { canvas } = getState() as RootState;
    const newViewMode = canvas.viewMode === ViewMode.preview ? ViewMode.normal : ViewMode.preview;
    const result = await window.StudioUISDK.canvas.setViewMode(newViewMode);
    return { result, viewMode: newViewMode };
});

export const canvasSlice = createSlice({
    name: 'canvas',
    initialState,
    reducers: {
        setViewMode: (state, action: PayloadAction<ViewMode>) => {
            state.viewMode = action.payload;
        },
    },
    extraReducers: (builder) => {
        builder.addCase(toggleViewMode.fulfilled, (state, action) => {
            state.viewMode = action.payload.viewMode;
        });
    },
});

export const { setViewMode } = canvasSlice.actions;

export const selectViewMode = (state: RootState) => state.canvas.viewMode;

export default canvasSlice.reducer;
