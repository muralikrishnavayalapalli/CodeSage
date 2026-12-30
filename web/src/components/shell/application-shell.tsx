"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { AppSidebar, type WorkspaceSection } from "./app-sidebar";
import { DashboardOverview } from "@/components/dashboard/dashboard-overview";
import { useAppDispatch, useAppSelector } from "@/lib/hooks";
import { selectRepository } from "@/lib/features/repository/repositorySlice";
import { selectActiveRepository } from "@/lib/features/repository/repositorySelectors";
import {
  codesageApi,
  useGetMetricsQuery,
  useGetRepositoriesQuery,
} from "@/lib/services/codesageApi";
import type {
  ConnectionState,
  DashboardResource,
  LatencyMetric,
  Repository,
} from "@/components/dashboard/dashboard-types";
import { IconButton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { errorCode } from "@/lib/messages";

type WorkspaceControls = {
  onOpenNavigation: () => void;
  onOpenInspector: () => void;
};

const UNREACHABLE = ["UPSTREAM_UNAVAILABLE", "UPSTREAM_TIMEOUT"];
const WAKE_UP_INTERVAL_MS = 10_000;
const WAKE_UP_TRIES = 12;

function deriveConnection(codes: string[], ready: boolean): ConnectionState {
  if (codes.includes("BFF_DISABLED")) return "disabled";
  if (codes.includes("UPSTREAM_NOT_CONFIGURED")) return "not-configured";
  if (codes.some((code) => UNREACHABLE.includes(code))) return "unavailable";
  if (codes.length > 0) return "degraded";
  return ready ? "connected" : "checking";
}

export function ApplicationShell({
  children,
  activeSection = "overview",
  inspectorContent,
}: {
  children?: ReactNode | ((controls: WorkspaceControls) => ReactNode);
  activeSection?: WorkspaceSection;
  inspectorContent?: ReactNode;
}) {
  const dispatch = useAppDispatch();
  const activeRepository = useAppSelector(selectActiveRepository);
  const repositoryQuery = useGetRepositoriesQuery();
  const metricsQuery = useGetMetricsQuery(undefined, {
    skip: activeSection === "chat",
  });

  const repositoriesResource: DashboardResource<Repository[]> | null =
    repositoryQuery.data
      ? { status: "success", data: repositoryQuery.data }
      : repositoryQuery.isError
        ? { status: "error", code: errorCode(repositoryQuery.error), httpStatus: 0 }
        : null;

  const metricsResource: DashboardResource<LatencyMetric[]> | null =
    metricsQuery.data
      ? { status: "success", data: metricsQuery.data.latency }
      : metricsQuery.isError
        ? { status: "error", code: errorCode(metricsQuery.error), httpStatus: 0 }
        : null;

  const loading =
    repositoryQuery.isLoading ||
    (activeSection === "overview" && metricsQuery.isLoading);
  const refreshing = repositoryQuery.isFetching || metricsQuery.isFetching;
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  useEffect(() => {
    if (!activeRepository && repositoryQuery.data?.[0]) {
      dispatch(selectRepository(repositoryQuery.data[0].repo_name));
    }
  }, [activeRepository, dispatch, repositoryQuery.data]);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        setNavigationOpen(false);
        setInspectorOpen(false);
      }
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  const refresh = useCallback(() => {
    dispatch(codesageApi.util.invalidateTags(["Repositories", "Metrics"]));
  }, [dispatch]);
  const onOpenNavigation = () => setNavigationOpen(true);
  const onOpenInspector = () => setInspectorOpen(true);

  // A query keeps its old data after an error, so ask the queries and not the data.
  const connection = deriveConnection(
    [repositoryQuery, metricsQuery].flatMap((query) => (query.isError ? [errorCode(query.error)] : [])),
    repositoryQuery.isSuccess && (activeSection === "chat" || metricsQuery.isSuccess),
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

  const closeNavigation = () => setNavigationOpen(false);

  return (
    <div className="atlas-shell min-h-dvh text-[var(--foreground)]">
      <div
        className={cn(
          "grid min-h-dvh grid-cols-1",
          inspectorContent
            ? "xl:grid-cols-[240px_minmax(0,1fr)_300px]"
            : "xl:grid-cols-[240px_minmax(0,1fr)]",
        )}
      >
        <AppSidebar activeSection={activeSection} connection={connection} />

        {typeof children === "function"
          ? children({ onOpenNavigation, onOpenInspector })
          : children ?? (
              <DashboardOverview
                repositories={repositoriesResource}
                metrics={metricsResource}
                loading={loading}
                refreshing={refreshing}
                connection={connection}
                selected={activeRepository?.repo_name ?? null}
                onSelect={(name) => dispatch(selectRepository(name))}
                onRefresh={refresh}
                onOpenNavigation={onOpenNavigation}
              />
            )}

        {inspectorContent && (
          <aside
            aria-label="Sources"
            className="sticky top-0 hidden h-dvh overflow-y-auto border-l border-[var(--border)] bg-[var(--surface)] px-5 py-7 xl:block"
          >
            {inspectorContent}
          </aside>
        )}
      </div>

      {navigationOpen && (
        <DrawerBackdrop onClose={closeNavigation} label="Menu">
          <AppSidebar drawer activeSection={activeSection} connection={connection} onClose={closeNavigation} />
        </DrawerBackdrop>
      )}

      {inspectorOpen && inspectorContent && (
        <DrawerBackdrop onClose={() => setInspectorOpen(false)} label="Sources" alignRight>
          <div className="h-full w-[300px] overflow-y-auto border-l border-[var(--border-strong)] bg-[var(--surface)] px-5 py-4">
            <div className="flex justify-end">
              <IconButton onClick={() => setInspectorOpen(false)} aria-label="Close sources">
                <X aria-hidden="true" size={16} />
              </IconButton>
            </div>
            {inspectorContent}
          </div>
        </DrawerBackdrop>
      )}
    </div>
  );
}

function DrawerBackdrop({
  children,
  onClose,
  label,
  alignRight = false,
}: {
  children: React.ReactNode;
  onClose: () => void;
  label: string;
  alignRight?: boolean;
}) {
  return (
    <div
      role="dialog"
      aria-label={label}
      aria-modal="true"
      className="fixed inset-0 z-50 flex bg-[var(--scrim)]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={alignRight ? "ml-auto" : "mr-auto"}>{children}</div>
    </div>
  );
}
