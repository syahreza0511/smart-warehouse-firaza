"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { formatNumber } from "@/components/inventory-format";
import { ErrorState, LoadingState } from "@/components/page-state";
import { StockStatusBadge } from "@/components/stock-status-badge";
import { Button } from "@/components/ui/button";
import { redirectToLogin, useSession } from "@/components/use-session";
import { WorkspaceHeading } from "@/components/workspace-heading";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { api, requiresLogin, toApiError } from "@/lib/api-client";

const VIEWS = [
  { key: "active", label: "Aktif", empty: "Belum ada material aktif." },
  { key: "archived", label: "Arsip", empty: "Tidak ada material yang diarsipkan." },
];

function MaterialStatus({ material }) {
  return material.isArchived ? (
    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">
      Diarsipkan
    </span>
  ) : <StockStatusBadge status={material.stockStatus} />;
}

export default function MaterialsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const [view, setView] = useState("active");
  const [state, setState] = useState({ status: "loading", materials: [], error: null });
  const isStaff = session.user?.role === "STAFF_WAREHOUSE";
  const archived = view === "archived";

  // Only the latest request may update the list, so a slow answer for the
  // previous tab never replaces the current one.
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setState({ status: "loading", materials: [], error: null });
    try {
      const { data } = await api.get("/materials", { params: archived ? { archived: true } : {} });
      if (requestId !== latestRequest.current) return;
      setState({ status: "ready", materials: data.materials, error: null });
    } catch (error) {
      if (requestId !== latestRequest.current) return;
      const apiError = toApiError(error);
      if (requiresLogin(apiError)) {
        redirectToLogin(router, pathname, apiError);
        return;
      }
      setState({ status: "error", materials: [], error: apiError });
    }
  }, [archived, router, pathname]);

  useEffect(() => {
    if (session.status === "ready") load();
  }, [session.status, load]);

  return (
    <>
      <AppHeader user={session.user} />
      <main id="main-content" tabIndex={-1} className="workspace-page rhea-workspace">
        <WorkspaceHeading
          section="Material"
          title="Material"
          description={archived
            ? "Lihat material yang diarsipkan beserta riwayatnya."
            : "Lihat stok, kategori, dan batas minimum setiap material."}
        >
          {isStaff && (
            <Button asChild className="workspace-action">
              <Link href="/materials/new">
                <WorkspaceIcon name="add" />
                Tambah material
              </Link>
            </Button>
          )}
        </WorkspaceHeading>

        {session.status === "error" && <ErrorState message={session.error.message} onRetry={session.reload} />}
        {(session.status === "loading" || session.status === "redirecting") && <LoadingState />}

        {session.status === "ready" && (
          <>
            <div role="group" aria-label="Tampilan material" className="workspace-filter">
              {VIEWS.map((item) => (
                <Button
                  key={item.key}
                  type="button"
                  className="h-9 rounded-xl px-3"
                  variant={view === item.key ? "default" : "ghost"}
                  aria-pressed={view === item.key}
                  onClick={() => setView(item.key)}
                >
                  {item.label}
                </Button>
              ))}
            </div>

            {state.status === "loading" && <LoadingState label="Memuat material…" />}
            {state.status === "error" && <ErrorState message={state.error.message} onRetry={load} />}
            {state.status === "ready" && state.materials.length === 0 && (
              <div className="workspace-panel grid justify-items-center gap-3 p-8 text-center text-muted-foreground">
                <WorkspaceIcon name="material" className="size-6" />
                <p>{VIEWS.find((item) => item.key === view).empty}</p>
              </div>
            )}
            {state.status === "ready" && state.materials.length > 0 && (
              <div className="workspace-panel overflow-hidden">
                <ul className="divide-y md:hidden" aria-label={archived ? "Daftar material arsip" : "Daftar material aktif"}>
                  {state.materials.map((material) => (
                    <li key={material.id} className="grid gap-2 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-x-3">
                        <Link href={`/materials/${material.id}`} className="flex min-h-11 min-w-0 items-center font-semibold text-primary underline underline-offset-4 [overflow-wrap:anywhere]">
                          {material.name}
                        </Link>
                        <MaterialStatus material={material} />
                      </div>
                      <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{material.categoryName}</p>
                      <dl className="grid grid-cols-2 gap-2 text-sm [overflow-wrap:anywhere]">
                        <div>
                          <dt className="text-muted-foreground">Stok</dt>
                          <dd className="font-semibold tabular-nums">{formatNumber(material.currentStock)} {material.unit}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Stok minimum</dt>
                          <dd className="tabular-nums">{formatNumber(material.minimumStock)} {material.unit}</dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="workspace-table">
                    <caption className="sr-only">{archived ? "Daftar material arsip" : "Daftar material aktif"}</caption>
                    <thead className="text-left">
                      <tr>
                        <th scope="col">Material</th>
                        <th scope="col">Kategori</th>
                        <th scope="col">Satuan</th>
                        <th scope="col" className="text-right">Stok</th>
                        <th scope="col" className="text-right">Stok minimum</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.materials.map((material) => (
                        <tr key={material.id} className="border-t">
                          <td>
                            <Link href={`/materials/${material.id}`} className="font-semibold text-primary underline-offset-4 hover:underline [overflow-wrap:anywhere]">
                              {material.name}
                            </Link>
                          </td>
                          <td className="[overflow-wrap:anywhere]">{material.categoryName}</td>
                          <td className="[overflow-wrap:anywhere]">{material.unit}</td>
                          <td className="text-right tabular-nums">{formatNumber(material.currentStock)}</td>
                          <td className="text-right tabular-nums">{formatNumber(material.minimumStock)}</td>
                          <td>
                            <MaterialStatus material={material} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
