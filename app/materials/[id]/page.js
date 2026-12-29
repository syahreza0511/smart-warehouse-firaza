"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { TRANSACTION_LABEL, formatDateTime, formatDelta, formatNumber } from "@/components/inventory-format";
import { MaterialStatusPanel } from "@/components/material-status-panel";
import { ErrorState, LoadingState } from "@/components/page-state";
import { StockInForm } from "@/components/stock-in-form";
import { StockOutForm } from "@/components/stock-out-form";
import { StockStatusBadge } from "@/components/stock-status-badge";
import { Button } from "@/components/ui/button";
import { redirectToLogin, useSession } from "@/components/use-session";
import { WorkspaceHeading } from "@/components/workspace-heading";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { api, requiresLogin, toApiError } from "@/lib/api-client";

const STATUS_EVENT_LABEL = {
  ARCHIVED: "Diarsipkan",
  REACTIVATED: "Diaktifkan kembali",
};

export default function MaterialDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const [state, setState] = useState({
    status: "loading",
    material: null,
    management: null,
    transactions: [],
    events: [],
    error: null,
  });

  // Balance, state, and history always come from the API, including after a
  // stock movement or a status change.
  const load = useCallback(
    async ({ quiet = false } = {}) => {
      if (!quiet) setState((s) => ({ ...s, status: "loading", error: null }));
      try {
        const [materialRes, historyRes, eventsRes] = await Promise.all([
          api.get(`/materials/${id}`),
          api.get(`/materials/${id}/transactions`, { params: { limit: 20 } }),
          api.get(`/materials/${id}/status-events`, { params: { limit: 20 } }),
        ]);
        setState({
          status: "ready",
          material: materialRes.data.material,
          management: materialRes.data.management,
          transactions: historyRes.data.transactions,
          events: eventsRes.data.events,
          error: null,
        });
      } catch (error) {
        const apiError = toApiError(error);
        if (requiresLogin(apiError)) {
          redirectToLogin(router, pathname, apiError);
          return;
        }
        setState((s) => ({ ...s, status: "error", error: apiError }));
      }
    },
    [id, router, pathname]
  );

  useEffect(() => {
    if (session.status === "ready") load();
  }, [session.status, load]);

  const handleAuthError = useCallback(
    (apiError) => {
      if (requiresLogin(apiError)) redirectToLogin(router, pathname, apiError);
    },
    [router, pathname]
  );

  // A 409 (insufficient stock, frozen, archived) means the balance or state
  // shown may be stale; reload it without hiding the form.
  const handleRejected = useCallback(
    (apiError) => {
      if (apiError.status === 409) load({ quiet: true });
    },
    [load]
  );

  const { material, management, transactions, events } = state;
  const showMaterial = session.status === "ready" && material && state.status !== "error";
  const isStaff = session.user?.role === "STAFF_WAREHOUSE";

  return (
    <>
      <AppHeader user={session.user} />
      <main id="main-content" tabIndex={-1} className="workspace-page rhea-workspace">
        <WorkspaceHeading
          section="Material"
          sectionHref="/materials"
          title={showMaterial ? material.name : "Detail material"}
          description={showMaterial ? material.categoryName : undefined}
        >
          {isStaff && showMaterial && !material.isArchived && (
            <Button asChild variant="outline" className="workspace-action">
              <Link href={`/materials/${material.id}/edit`}>Ubah data material</Link>
            </Button>
          )}
        </WorkspaceHeading>

        {session.status === "error" && <ErrorState message={session.error.message} onRetry={session.reload} />}
        {(session.status === "loading" || session.status === "redirecting") && <LoadingState />}

        {session.status === "ready" && state.status === "loading" && !material && <LoadingState label="Memuat material…" />}
        {session.status === "ready" && state.status === "error" && (
          <ErrorState
            message={state.error.message}
            onRetry={state.error.status === 404 || state.error.status === 400 ? undefined : () => load()}
          />
        )}

        {showMaterial && (
          <>
            {(material.isArchived || material.isFrozen) && (
              <p role="status" className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-surface p-3.5 text-sm text-warning">
                <WorkspaceIcon name="alert" className="mt-0.5 size-4 shrink-0" />
                {material.isArchived
                  ? `Material diarsipkan${material.archivedAt ? ` sejak ${formatDateTime(material.archivedAt)}` : ""}. ${isStaff ? "Aktifkan kembali untuk mengubah data atau mencatat transaksi." : "Histori material tetap tersedia."}`
                  : "Material sedang dalam Sesi Pemeriksaan yang berlangsung. Selama sesi ini, stok dibekukan."}
              </p>
            )}

            <section aria-labelledby="material-stock-title" className="workspace-panel grid gap-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="material-stock-title" className="text-lg font-semibold tracking-tight">Ringkasan stok</h2>
                {material.isArchived ? (
                  <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">Diarsipkan</span>
                ) : (
                  <StockStatusBadge status={material.stockStatus} />
                )}
              </div>
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border bg-card p-3 sm:p-4">
                  <dt className="text-sm text-muted-foreground">Stok saat ini</dt>
                  <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-3xl">
                    {formatNumber(material.currentStock)} <span className="text-sm font-medium tracking-normal">{material.unit}</span>
                  </dd>
                </div>
                <div className="rounded-xl border bg-card p-3 sm:p-4">
                  <dt className="text-sm text-muted-foreground">Stok minimum</dt>
                  <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] sm:text-3xl">
                    {formatNumber(material.minimumStock)} <span className="text-sm font-medium tracking-normal">{material.unit}</span>
                  </dd>
                </div>
              </dl>
            </section>

            {isStaff && !material.isArchived && !material.isFrozen && (
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <section aria-labelledby="stock-in-title" className="workspace-panel grid content-start gap-4 p-4 sm:p-5">
                  <h2 id="stock-in-title" className="text-lg font-semibold tracking-tight">Stock In</h2>
                  <StockInForm
                    material={material}
                    userId={session.user.id}
                    onSuccess={() => load({ quiet: true })}
                    onAuthError={handleAuthError}
                  />
                </section>
                <section aria-labelledby="stock-out-title" className="workspace-panel grid content-start gap-4 p-4 sm:p-5">
                  <h2 id="stock-out-title" className="text-lg font-semibold tracking-tight">Stock Out</h2>
                  <StockOutForm
                    material={material}
                    userId={session.user.id}
                    onSuccess={() => load({ quiet: true })}
                    onRejected={handleRejected}
                    onAuthError={handleAuthError}
                  />
                </section>
              </div>
            )}

            <section aria-labelledby="history-title" className="workspace-panel overflow-hidden">
              <h2 id="history-title" className="border-b p-4 text-lg font-semibold tracking-tight sm:px-5">
                Histori transaksi terbaru
              </h2>
              {transactions.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-muted-foreground">Belum ada transaksi.</p>
              ) : (
                <>
                  <ul className="divide-y md:hidden" aria-label="Histori transaksi">
                    {transactions.map((tx) => (
                      <li key={tx.id} className="grid gap-1 p-4 text-sm [overflow-wrap:anywhere]">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <p className="font-semibold">{TRANSACTION_LABEL[tx.type] ?? tx.type}</p>
                          <p className="font-semibold tabular-nums">{formatDelta(tx.quantityDelta)} {material.unit}</p>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          <time dateTime={tx.createdAt}>{formatDateTime(tx.createdAt)}</time> · {tx.createdByMe ? "Anda" : "Pengguna lain"}
                        </p>
                        {tx.notes && <p className="whitespace-pre-line">{tx.notes}</p>}
                      </li>
                    ))}
                  </ul>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="workspace-table">
                      <caption className="sr-only">Histori transaksi {material.name}</caption>
                      <thead>
                        <tr>
                          <th scope="col">Waktu</th>
                          <th scope="col">Jenis</th>
                          <th scope="col" className="text-right">Jumlah</th>
                          <th scope="col">Catatan</th>
                          <th scope="col">Oleh</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.map((tx) => (
                          <tr key={tx.id} className="border-t">
                            <td className="whitespace-nowrap"><time dateTime={tx.createdAt}>{formatDateTime(tx.createdAt)}</time></td>
                            <td>{TRANSACTION_LABEL[tx.type] ?? tx.type}</td>
                            <td className="text-right font-semibold tabular-nums">
                              {formatDelta(tx.quantityDelta)} {material.unit}
                            </td>
                            <td className="whitespace-pre-line [overflow-wrap:anywhere]">{tx.notes ?? "—"}</td>
                            <td>{tx.createdByMe ? "Anda" : "Pengguna lain"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {events.length > 0 && (
              <section aria-labelledby="status-history-title" className="workspace-panel overflow-hidden">
                <h2 id="status-history-title" className="border-b p-4 text-lg font-semibold tracking-tight sm:px-5">
                  Riwayat arsip
                </h2>
                <ul className="divide-y md:hidden" aria-label="Riwayat arsip">
                  {events.map((event) => (
                    <li key={event.id} className="grid gap-1 p-4 text-sm [overflow-wrap:anywhere]">
                      <p className="font-semibold">{STATUS_EVENT_LABEL[event.type] ?? event.type}</p>
                      <p className="text-xs text-muted-foreground">
                        <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time> · {event.createdByMe ? "Anda" : "Pengguna lain"}
                      </p>
                      <p className="whitespace-pre-line">{event.reason}</p>
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="workspace-table">
                    <caption className="sr-only">Riwayat arsip {material.name}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Waktu</th>
                        <th scope="col">Peristiwa</th>
                        <th scope="col">Alasan</th>
                        <th scope="col">Oleh</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.map((event) => (
                        <tr key={event.id} className="border-t">
                          <td className="whitespace-nowrap"><time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time></td>
                          <td>{STATUS_EVENT_LABEL[event.type] ?? event.type}</td>
                          <td className="whitespace-pre-line [overflow-wrap:anywhere]">{event.reason}</td>
                          <td>{event.createdByMe ? "Anda" : "Pengguna lain"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {isStaff && (
              <section aria-labelledby="manage-title" className="workspace-panel grid gap-4 p-4 sm:p-5">
                <h2 id="manage-title" className="text-lg font-semibold tracking-tight">
                  {material.isArchived ? "Aktifkan kembali" : "Arsip dan hapus"}
                </h2>
                <div className="w-full max-w-2xl">
                  <MaterialStatusPanel
                    material={material}
                    management={management}
                    onChanged={load}
                    onDeleted={() => router.replace("/materials")}
                    onAuthError={handleAuthError}
                  />
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
