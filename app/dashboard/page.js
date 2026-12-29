"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { formatDateTime, formatNumber } from "@/components/inventory-format";
import { ErrorState, LoadingState } from "@/components/page-state";
import { StockStatusBadge } from "@/components/stock-status-badge";
import { Button } from "@/components/ui/button";
import { redirectToLogin, useSession } from "@/components/use-session";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { api, requiresLogin, toApiError } from "@/lib/api-client";
import { StockHistory } from "./stock-history";
import styles from "./dashboard.module.css";

const METRICS = [
  { key: "totalActive", label: "Total Material Aktif" },
  { key: "normal", label: "Stok Normal" },
  { key: "lowStock", label: "Stok Rendah" },
  { key: "outOfStock", label: "Stok Habis" },
];

const INITIAL_DATA = { status: "loading", data: null, error: null };

export default function DashboardPage() {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const [summaryResource, setSummary] = useState(INITIAL_DATA);
  const [historyResource, setHistory] = useState(INITIAL_DATA);
  const latestRequest = useRef(0);

  const load = useCallback(() => {
    const requestId = ++latestRequest.current;
    async function fetchResource(request, setResource) {
      setResource((current) => ({ ...current, status: "loading", error: null }));
      try {
        const data = await request();
        if (requestId !== latestRequest.current) return;
        setResource({ status: "ready", data, error: null });
      } catch (error) {
        if (requestId !== latestRequest.current) return;
        const apiError = toApiError(error);
        if (requiresLogin(apiError)) {
          latestRequest.current++;
          redirectToLogin(router, pathname, apiError);
          return;
        }
        setResource((current) => ({ ...current, status: "error", error: apiError }));
      }
    }

    fetchResource(() => api.get("/dashboard").then(({ data }) => data.dashboard), setSummary);
    fetchResource(() => api.get("/dashboard/stock-history").then(({ data }) => data), setHistory);
  }, [router, pathname]);

  useEffect(() => {
    if (session.status === "ready") load();
    return () => { latestRequest.current++; };
  }, [session.status, load]);

  const isStaff = session.user?.role === "STAFF_WAREHOUSE";
  const isOwner = session.user?.role === "OWNER";
  const dashboard = summaryResource.data;
  const summary = dashboard?.summary;
  const attention = dashboard?.attention;
  const refreshing = summaryResource.status === "loading" || historyResource.status === "loading";

  return (
    <>
      <AppHeader user={session.user} />
      <main id="main-content" tabIndex={-1} className={`workspace-page ${styles.page}`}>
        <div className={styles.topLine}>
          <span>Gudang <span aria-hidden="true" className="mx-1">/</span> <strong>Dashboard</strong></span>
          <div className={styles.update}>
            {dashboard?.generatedAt && (
              <time dateTime={dashboard.generatedAt}>{formatDateTime(dashboard.generatedAt)}</time>
            )}
            {session.status === "ready" && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Muat ulang"
                title="Muat ulang"
                aria-disabled={refreshing}
                onClick={() => { if (!refreshing) load(); }}
              >
                <WorkspaceIcon name="refresh" />
              </Button>
            )}
          </div>
        </div>

        <header className={styles.pageHeader}>
          <div>
            <h1>Dashboard</h1>
            <p>{isStaff ? "Kelola persediaan hampers handuk pernikahan." : "Pantau persediaan hampers handuk pernikahan."}</p>
          </div>
          {isStaff && (
            <div className={styles.actions}>
              <Button asChild variant="outline">
                <Link href="/stock-opnames/new">Mulai Pemeriksaan Stok</Link>
              </Button>
              <Button asChild>
                <Link href="/materials/new">
                  <WorkspaceIcon name="add" />
                  Tambah material
                </Link>
              </Button>
            </div>
          )}
          {isOwner && (
            <div className={styles.actions}>
              <Button asChild>
                <Link href="/stock-opnames">
                  Lihat Pemeriksaan Stok
                  <WorkspaceIcon name="arrowRight" />
                </Link>
              </Button>
            </div>
          )}
        </header>

        {session.status === "error" && <ErrorState message={session.error.message} onRetry={session.reload} />}
        {(session.status === "loading" || session.status === "redirecting") && <LoadingState />}
        {session.status === "ready" && (
          <>
            {refreshing && dashboard && <p role="status" className="sr-only">Memuat ulang data dashboard…</p>}
            {summaryResource.error && (
              <ErrorState
                message={summaryResource.error.message + (dashboard ? " Data terakhir masih ditampilkan." : "")}
                onRetry={load}
              />
            )}
            {summaryResource.status === "loading" && !dashboard && <LoadingState label="Memuat ringkasan inventori…" />}
            {summary && (
              <>
                {attention.total > 0 && (
                  <div className={styles.warning}>
                    <WorkspaceIcon name="alert" />
                    <strong>{formatNumber(attention.total)} material perlu perhatian</strong>
                    <span>{formatNumber(summary.outOfStock)} habis · {formatNumber(summary.lowStock)} rendah</span>
                    <a href="#perhatian">Lihat rincian <WorkspaceIcon name="arrowDown" /></a>
                  </div>
                )}
                <section aria-labelledby="summary-title" aria-describedby="summary-scope">
                  <h2 id="summary-title" className="sr-only">Ringkasan stok</h2>
                  <dl className={styles.summary}>
                    {METRICS.map(({ key, label }) => (
                      <div key={key}>
                        <dt>{label}</dt>
                        <dd>{formatNumber(summary[key])}</dd>
                      </div>
                    ))}
                  </dl>
                  <p id="summary-scope" className="sr-only">Material arsip tidak dihitung.</p>
                  {!dashboard.consistent && (
                    <p role="status" className={styles.warning}>
                      Data berubah saat dimuat. Muat ulang untuk melihat angka terbaru.
                    </p>
                  )}
                </section>
              </>
            )}

            <StockHistory data={historyResource.data} error={historyResource.error} onRetry={load} />
            {summary && <AttentionList attention={attention} totalActive={summary.totalActive} />}
          </>
        )}
      </main>
    </>
  );
}

function AttentionList({ attention, totalActive }) {
  return (
    <section id="perhatian" aria-labelledby="attention-title" tabIndex={-1} className={styles.attention}>
      <header className={styles.attentionHeader}>
        <h2 id="attention-title">Material yang perlu perhatian</h2>
      </header>
      {totalActive === 0 ? (
        <p className={styles.empty}>Belum ada material aktif.</p>
      ) : attention.total === 0 ? (
        <p role="status" className={styles.empty}>Tidak ada material yang perlu perhatian.</p>
      ) : (
        <>
          <ul className="divide-y border-t md:hidden" aria-label="Material dengan stok habis atau rendah">
            {attention.materials.map((material) => (
              <li key={material.id} className="grid gap-2 px-3.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2">
                  <Link
                    href={`/materials/${material.id}`}
                    className={`flex min-h-11 items-center text-sm font-semibold ${styles.materialLink}`}
                  >
                    {material.name}
                  </Link>
                  <StockStatusBadge status={material.stockStatus} />
                </div>
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Stok saat ini</dt>
                    <dd className="tabular-nums">{formatNumber(material.currentStock)} {material.unit}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Stok minimum</dt>
                    <dd className="tabular-nums">{formatNumber(material.minimumStock)} {material.unit}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-b-[1.25rem] md:block">
            <table className="w-full text-left text-xs">
              <caption className="sr-only">Material dengan stok habis atau rendah</caption>
              <thead>
                <tr>
                  <th scope="col">Material</th>
                  <th scope="col">Stok saat ini</th>
                  <th scope="col">Stok minimum</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {attention.materials.map((material) => (
                  <tr key={material.id}>
                    <td>
                      <Link href={`/materials/${material.id}`} className={styles.materialLink}>{material.name}</Link>
                    </td>
                    <td>{formatNumber(material.currentStock)} {material.unit}</td>
                    <td>{formatNumber(material.minimumStock)} {material.unit}</td>
                    <td><StockStatusBadge status={material.stockStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {attention.shown < attention.total && (
            <p className="border-t px-3.5 py-2 text-sm text-muted-foreground">
              Menampilkan {formatNumber(attention.shown)} dari {formatNumber(attention.total)} material yang perlu perhatian.{" "}
              <Link href="/materials" className="text-primary underline underline-offset-4">Lihat daftar material.</Link>
            </p>
          )}
        </>
      )}
    </section>
  );
}
