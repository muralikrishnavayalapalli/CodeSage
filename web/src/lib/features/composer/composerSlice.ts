import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

/** A question that somebody chose on the overview. The chat shows it, but does not send it. */
export type ComposerState = { draft: string };

const composerSlice = createSlice({
  name: "composer",
  initialState: { draft: "" } as ComposerState,
  reducers: {
    setDraft(state, action: PayloadAction<string>) {
      state.draft = action.payload;
    },
  },
});

export const { setDraft } = composerSlice.actions;
export const selectDraft = (state: { composer: ComposerState }) => state.composer.draft;
export default composerSlice.reducer;
