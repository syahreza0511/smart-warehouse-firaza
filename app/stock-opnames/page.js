"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { formatDateTime, formatNumber } from "@/components/inventory-format";
import { OpnameStatusBadge, actorLabel } from "@/components/opname-status-badge";
import { ErrorState, LoadingState } from "@/components/page-state";
import { Button } from "@/components/ui/button";
import { redirectToLogin, useSession } from "@/components/use-session";
import { WorkspaceHeading } from "@/components/workspace-heading";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { api, requiresLogin, toApiError } from "@/lib/api-client";
import { loadPendingCreate } from "@/lib/stock-opname-outcome";
import { OPNAME_LIST_LIMIT } from "@/lib/validation/stock-opname";

function pendingCreateFor(userId) {
  try {
    return loadPendingCreate(window.sessionStorage, userId);
  } catch {
    return null;
  }
}

const FILTERS = [
  { key: "", label: "Semua", empty: "Belum ada Sesi Pemeriksaan." },
  { key: "ACTIVE", label: "Berlangsung", empty: "Tidak ada Sesi Pemeriksaan yang berlangsung." },
  { key: "POSTED", label: "Difinalisasi", empty: "Belum ada Sesi Pemeriksaan yang difinalisasi." },
  { key: "CANCELLED", label: "Dibatalkan", empty: "Belum ada Sesi Pemeriksaan yang dibatalkan." },
];

// Stock Opname sessions (FR-OPN-01, FR-OPN-02). Owner and Staff read; only
// Staff Warehouse can start a session.
export default function StockOpnamesPage() {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const [filter, setFilter] = useState("");
  const [state, setState] = useState({ status: "loading", opnames: [], error: null });
  const isStaff = session.user?.role === "STAFF_WAREHOUSE";
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setState({ status: "loading", opnames: [], error: null });
    try {
      const { data } = await api.get("/stock-opnames", { params: filter ? { status: filter } : {} });
      if (requestId !== latestRequest.current) return;
      setState({ status: "ready", opnames: data.opnames, error: null });
    } catch (error) {
      if (requestId !== latestRequest.current) return;
      const apiError = toApiError(error);
      if (requiresLogin(apiError)) {
        redirectToLogin(router, pathname, apiError);
        return;
      }
      setState({ status: "error", opnames: [], error: apiError });
    }
  }, [filter, router, pathname]);

  useEffect(() => {
    if (session.status === "ready") load();
  }, [session.status, load]);

  // A create with an unknown outcome stays discoverable from the list too.
  const [pendingCreate, setPendingCreate] = useState(null);
  const userId = session.user?.id;
  useEffect(() => {
    setPendingCreate(userId ? pendingCreateFor(userId) : null);
  }, [userId]);

  return (
    <>
      <AppHeader user={session.user} />
      <main id="main-content" tabIndex={-1} className="workspace-page rhea-workspace">
        <WorkspaceHeading
          section="Pemeriksaan Stok"
          title="Pemeriksaan Stok"
          description={isStaff
            ? "Hitung stok fisik. Stok material dibekukan selama sesi berlangsung."
            : "Pantau sesi penghitungan fisik dan hasilnya."}
        >
          {isStaff && (
            <Button asChild className="workspace-action">
              <Link href="/stock-opnames/new"><WorkspaceIcon name="add" />Mulai Pemeriksaan</Link>
            </Button>
          )}
        </WorkspaceHeading>

        {session.status === "error" && <ErrorState message={session.error.message} onRetry={session.reload} />}
        {(session.status === "loading" || session.status === "redirecting") && <LoadingState />}

        {session.status === "ready" && (
          <>
            {pendingCreate && (
              <div role="alert" className="workspace-panel grid gap-2 border-warning/30 bg-warning-surface p-4 text-sm text-warning">
                <p>
                  Ada permintaan memulai Sesi Pemeriksaan ({pendingCreate.payload.materialIds.length} material) yang
                  statusnya belum pasti di tab ini. Periksa Sesi Pemeriksaan yang berlangsung di bawah, lalu selesaikan di
                  halaman pemulihan.
                </p>
                <Button asChild variant="outline" className="workspace-action h-auto max-w-full justify-self-start py-2 text-wrap">
                  <Link href="/stock-opnames/new">Buka pemulihan permintaan Sesi Pemeriksaan</Link>
                </Button>
              </div>
            )}

            <div role="group" aria-label="Filter status Sesi Pemeriksaan" className="workspace-filter">
              {FILTERS.map((item) => (
                <Button
                  key={item.key || "all"}
                  type="button"
                  className="h-9 rounded-xl px-3"
                  variant={filter === item.key ? "default" : "ghost"}
                  aria-pressed={filter === item.key}
                  onClick={() => setFilter(item.key)}
                >
                  {item.label}
                </Button>
              ))}
            </div>

            {state.status === "loading" && <LoadingState label="Memuat Pemeriksaan Stok…" />}
            {state.status === "error" && <ErrorState message={state.error.message} onRetry={load} />}
            {state.status === "ready" && state.opnames.length === 0 && (
              <div className="workspace-panel grid justify-items-center gap-3 p-8 text-center text-muted-foreground">
                <WorkspaceIcon name="clipboard" className="size-6" />
                <p>{FILTERS.find((item) => item.key === filter).empty}</p>
              </div>
            )}
            {state.status === "ready" && state.opnames.length > 0 && (
              <div className="workspace-panel overflow-hidden">
                <ul className="divide-y md:hidden" aria-label="Daftar Sesi Pemeriksaan">
                  {state.opnames.map((opname) => (
                    <li key={opname.id} className="grid gap-2 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-x-3">
                        <Link href={`/stock-opnames/${opname.id}`} className="flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
                          <time dateTime={opname.createdAt}>{formatDateTime(opname.createdAt)}</time>
                        </Link>
                        <OpnameStatusBadge status={opname.status} />
                      </div>
                      <dl className="grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <dt className="text-muted-foreground">Pembuat</dt>
                          <dd>{actorLabel(opname.createdByMe)}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Material terhitung</dt>
                          <dd className="tabular-nums">{formatNumber(opname.countedCount)} / {formatNumber(opname.itemCount)}</dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="workspace-table">
                    <caption className="sr-only">Daftar Sesi Pemeriksaan</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="font-semibold">Dibuat</th>
                        <th scope="col" className="font-semibold">Pembuat</th>
                        <th scope="col" className="text-right font-semibold">Material</th>
                        <th scope="col" className="text-right font-semibold">Sudah dihitung</th>
                        <th scope="col" className="font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.opnames.map((opname) => (
                        <tr key={opname.id} className="border-t">
                          <td>
                            <Link
                              href={`/stock-opnames/${opname.id}`}
                              className="font-semibold text-primary underline-offset-4 hover:underline"
                            >
                              <time dateTime={opname.createdAt}>{formatDateTime(opname.createdAt)}</time>
                            </Link>
                          </td>
                          <td>{actorLabel(opname.createdByMe)}</td>
                          <td className="text-right tabular-nums">{formatNumber(opname.itemCount)}</td>
                          <td className="text-right tabular-nums">
                            {formatNumber(opname.countedCount)} / {formatNumber(opname.itemCount)}
                          </td>
                          <td>
                            <OpnameStatusBadge status={opname.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {state.status === "ready" && state.opnames.length >= OPNAME_LIST_LIMIT && (
              <p className="text-sm text-muted-foreground">
                Menampilkan {OPNAME_LIST_LIMIT} Sesi Pemeriksaan terbaru. Sesi yang lebih lama belum dapat ditampilkan pada
                versi ini.
              </p>
            )}
          </>
        )}
      </main>
    </>
  );
}
