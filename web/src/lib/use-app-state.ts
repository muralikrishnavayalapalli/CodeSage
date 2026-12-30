import { useCallback, useEffect, useRef } from "react";
import type {
  ConnectionState,
  DashboardResource,
  LatencyMetric,
  Repository,
} from "@/components/dashboard/dashboard-types";
import { selectActiveRepository } from "@/lib/features/repository/repositorySelectors";
import { selectRepository } from "@/lib/features/repository/repositorySlice";
import { useAppDispatch, useAppSelector } from "@/lib/hooks";
import { errorCode } from "@/lib/messages";
import { codesageApi, useGetMetricsQuery, useGetRepositoriesQuery } from "@/lib/services/codesageApi";

const UNREACHABLE = ["UPSTREAM_UNAVAILABLE", "UPSTREAM_TIMEOUT"];
const WAKE_UP_INTERVAL_MS = 10_000;
const WAKE_UP_TRIES = 12;

export const connectionNotices: Partial<Record<ConnectionState, string>> = {
  disabled: "This demo is switched off at the moment.",
  unavailable:
    "The server is starting. On the free plan it sleeps when nobody visits and needs about a minute. This page tries again by itself.",
  "not-configured": "The website is not connected to its server yet.",
  degraded: "Some data could not be loaded. Try again in a moment.",
};

function deriveConnection(codes: string[], ready: boolean): ConnectionState {
  if (codes.includes("BFF_DISABLED")) return "disabled";
  if (codes.includes("UPSTREAM_NOT_CONFIGURED")) return "not-configured";
  if (codes.some((code) => UNREACHABLE.includes(code))) return "unavailable";
  if (codes.length > 0) return "degraded";
  return ready ? "connected" : "checking";
}

/** The state of one request. A query keeps its old data after an error, so ask the query and not the data. */
function partState(query: { isError: boolean; isSuccess: boolean; error?: unknown }): ConnectionState {
  return deriveConnection(query.isError ? [errorCode(query.error)] : [], query.isSuccess);
}

export type AppState = {
  connection: ConnectionState;
  /** Nobody can use the app now, whatever they click. */
  off: boolean;
  parts: { server: ConnectionState; storage: ConnectionState };
  projects: DashboardResource<Repository[]> | null;
  times: DashboardResource<LatencyMetric[]> | null;
  refreshing: boolean;
  refresh: () => void;
};

/** Is the app ready, and what does it hold? Use it once per page, because it also wakes the server up. */
export function useAppState({ withTimes = false }: { withTimes?: boolean } = {}): AppState {
  const dispatch = useAppDispatch();
  const activeRepository = useAppSelector(selectActiveRepository);
  const projectsQuery = useGetRepositoriesQuery();
  const timesQuery = useGetMetricsQuery(undefined, { skip: !withTimes });
  const refreshing = projectsQuery.isFetching || timesQuery.isFetching;

  useEffect(() => {
    if (!activeRepository && projectsQuery.data?.[0]) {
      dispatch(selectRepository(projectsQuery.data[0].repo_name));
    }
  }, [activeRepository, dispatch, projectsQuery.data]);

  const refresh = useCallback(() => {
    dispatch(codesageApi.util.invalidateTags(["Repositories", "Metrics"]));
  }, [dispatch]);

  const connection = deriveConnection(
    [projectsQuery, timesQuery].flatMap((query) => (query.isError ? [errorCode(query.error)] : [])),
    projectsQuery.isSuccess && (!withTimes || timesQuery.isSuccess),
  );

  // The free server sleeps when nobody visits. Try again until it is awake.
  const wakeUpTries = useRef(0);
  useEffect(() => {
    if (connection === "connected") wakeUpTries.current = 0;
    if (connection !== "unavailable" || refreshing || wakeUpTries.current >= WAKE_UP_TRIES) return;
    const timer = setTimeout(() => {
      wakeUpTries.current += 1;
      refresh();
    }, WAKE_UP_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [connection, refresh, refreshing]);

  return {
    connection,
    off: connection === "disabled" || connection === "not-configured",
    parts: { server: partState(timesQuery), storage: partState(projectsQuery) },
    projects: projectsQuery.data
      ? { status: "success", data: projectsQuery.data }
      : projectsQuery.isError
        ? { status: "error", code: errorCode(projectsQuery.error), httpStatus: 0 }
        : null,
    times: timesQuery.data
      ? { status: "success", data: timesQuery.data.latency }
      : timesQuery.isError
        ? { status: "error", code: errorCode(timesQuery.error), httpStatus: 0 }
        : null,
    refreshing,
    refresh,
  };
}
