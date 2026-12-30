import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import composerReducer from "@/lib/features/composer/composerSlice";
import repositoryReducer from "@/lib/features/repository/repositorySlice";
import { codesageApi } from "@/lib/services/codesageApi";

export const makeStore = () => {
  const store = configureStore({
    reducer: { composer: composerReducer, repository: repositoryReducer, [codesageApi.reducerPath]: codesageApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(codesageApi.middleware),
  });
  // Lets queries stop asking while the browser tab is in the background.
  if (typeof window !== "undefined") setupListeners(store.dispatch);
  return store;
};

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
