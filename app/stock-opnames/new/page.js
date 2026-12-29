"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { formatNumber } from "@/components/inventory-format";
import { ErrorState, LoadingState } from "@/components/page-state";
import { Button } from "@/components/ui/button";
import { redirectToLogin, useSession } from "@/components/use-session";
import { WorkspaceHeading } from "@/components/workspace-heading";
import { WorkspaceIcon } from "@/components/workspace-icon";
import { api, requiresLogin, toApiError } from "@/lib/api-client";
import { abandonCreate, beginCreate, loadPendingCreate, sendCreate } from "@/lib/stock-opname-outcome";
import { MAX_OPNAME_MATERIALS } from "@/lib/validation/stock-opname";

function browserStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

async function postCreate(payload, key) {
  const { data } = await api.post("/stock-opnames", payload, { headers: { "Idempotency-Key": key } });
  return data.opname;
}

// Recovery for a create whose outcome is unknown. Rendered on its own, so it
// stays visible when the material list fails to load or the account can no
// longer create sessions. It never claims more than is known: a rejected
// resend proves only that the resend did not commit, not that an earlier,
// delayed request never will.
function PendingCreatePanel({ attempt, failure, isStaff, submitting, onResend, onAbandon }) {
  const [confirming, setConfirming] = useState(false);
  const count = attempt.payload.materialIds.length;

  return (
    <div role="alert" className="workspace-panel grid gap-3 border-warning/30 bg-warning-surface p-4 text-sm text-warning">
      <p className="font-medium">Ada permintaan memulai Sesi Pemeriksaan ({count} material) yang statusnya belum pasti.</p>
      {failure?.message && <p>{failure.message}</p>}
      {attempt.lastConflict ? (
        <p>
          Kiriman ulang terakhir ditolak ({attempt.lastConflict}). Itu hanya membuktikan kiriman ulang tersebut tidak
          membuat Sesi Pemeriksaan. Permintaan pertama yang terputus belum tentu tidak akan diproses belakangan. Periksa
          daftar Sesi Pemeriksaan yang berlangsung sebelum memutuskan.
        </p>
      ) : (
        <p>
          Sesi Pemeriksaan mungkin sudah dibuat, mungkin belum. Kirim ulang memakai kode permintaan dan pilihan material
          yang sama, sehingga Sesi Pemeriksaan tidak akan dibuat dua kali.
        </p>
      )}
      {!isStaff && (
        <p>
          Akun Anda saat ini tidak dapat memulai Sesi Pemeriksaan, sehingga kiriman ulang akan ditolak. Periksa daftar
          Sesi Pemeriksaan, atau minta Staff Warehouse memeriksanya.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {isStaff && (
          <Button type="button" className="workspace-action" disabled={submitting} onClick={onResend}>
            {submitting ? "Mengirim ulang…" : "Kirim ulang untuk memastikan"}
          </Button>
        )}
        <Button asChild className="workspace-action" variant="outline">
          <Link href="/stock-opnames">Lihat daftar Pemeriksaan Stok</Link>
        </Button>
      </div>
      {confirming ? (
        <div className="grid gap-2 rounded-xl border border-warning/30 bg-background/60 p-3">
          <p>
            Akhiri pelacakan hanya jika Anda sudah memeriksa daftar Sesi Pemeriksaan. Ini tidak menjamin permintaan
            pertama tidak akan diproses: bila Sesi Pemeriksaan baru dari Anda muncul belakangan dan tidak diinginkan,
            batalkan sesi itu dengan alasan.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button type="button" className="workspace-action" variant="destructive" disabled={submitting} onClick={onAbandon}>
              Ya, akhiri pelacakan
            </Button>
            <Button type="button" className="workspace-action" variant="outline" onClick={() => setConfirming(false)}>
              Tidak
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="inline-flex min-h-11 items-center justify-self-start text-sm underline underline-offset-2 lg:min-h-0"
          disabled={submitting}
          onClick={() => setConfirming(true)}
        >
          Saya sudah memeriksa daftar Sesi Pemeriksaan — akhiri pelacakan
        </button>
      )}
    </div>
  );
}

// New Stock Opname session (FR-OPN-01, OD-01): the materials are chosen
// here and frozen when the session is created. Only active materials that
// are not already in another active session can be chosen; the database
// checks this again under row locks.
//
// The create has idempotent replay (provisional; OD-20 pending). One logical
// submission keeps one key; after an unknown outcome the selection locks and
// the attempt is kept until the user resolves it. Nothing is resent
// automatically, and the attempt is never ended without the user's action.
export default function NewStockOpnamePage() {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const userId = session.user?.id;
  const isStaff = session.user?.role === "STAFF_WAREHOUSE";
  const [materials, setMaterials] = useState({ status: "idle", items: [], error: null });
  const [selected, setSelected] = useState(() => new Set());
  const [status, setStatus] = useState("idle"); // idle | submitting | error | uncertain
  const [failure, setFailure] = useState(null);
  const [pendingAttempt, setPendingAttempt] = useState(null);
  const inFlight = useRef(false);
  const attempt = useRef(null);

  const loadMaterials = useCallback(async () => {
    setMaterials({ status: "loading", items: [], error: null });
    try {
      const { data } = await api.get("/materials");
      setMaterials({ status: "ready", items: data.materials, error: null });
    } catch (error) {
      const apiError = toApiError(error);
      if (requiresLogin(apiError)) {
        redirectToLogin(router, pathname, apiError);
        return;
      }
      setMaterials({ status: "error", items: [], error: apiError });
    }
  }, [router, pathname]);

  useEffect(() => {
    if (session.status === "ready" && isStaff) loadMaterials();
  }, [session.status, isStaff, loadMaterials]);

  // Restore an attempt left unresolved by a reload or a re-login, whatever
  // the current role.
  useEffect(() => {
    if (!userId) return;
    const pending = loadPendingCreate(browserStorage(), userId);
    if (pending) {
      attempt.current = pending;
      setPendingAttempt(pending);
      setSelected(new Set(pending.payload.materialIds));
      setStatus("uncertain");
    }
  }, [userId]);

  const locked = status === "uncertain" || status === "submitting";
  const available = materials.items.filter((m) => !m.isFrozen && !m.isArchived);
  const frozen = materials.items.filter((m) => m.isFrozen);

  function toggle(id) {
    if (locked) return;
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function send(current) {
    inFlight.current = true;
    setStatus("submitting");
    setFailure(null);
    const sent = await sendCreate({ attempt: current, post: postCreate, toApiError, storage: browserStorage() });
    inFlight.current = false;

    // An answer for an attempt this page already ended or replaced changes
    // nothing here.
    if (attempt.current?.key !== current.key) return;

    // Failed while storage does not hold this attempt (for example storage
    // writes are failing): keep it in memory as unresolved, conservatively.
    if (sent.outcome === "stale") {
      attempt.current = { ...current, uncertain: true };
      setPendingAttempt(attempt.current);
      setFailure(sent.error);
      setStatus("uncertain");
      return;
    }

    if (sent.outcome === "success") {
      attempt.current = null;
      setPendingAttempt(null);
      router.push(`/stock-opnames/${sent.opname.id}`);
      return;
    }

    setFailure(sent.error);
    if (requiresLogin(sent.error)) redirectToLogin(router, pathname, sent.error);
    if (sent.outcome === "uncertain") {
      attempt.current = sent.attempt;
      setPendingAttempt(sent.attempt);
      setStatus("uncertain");
      return;
    }
    attempt.current = null;
    setPendingAttempt(null);
    setStatus("error");
    // A material changed state since the list was loaded: reload it.
    if (sent.error.status === 409) await loadMaterials();
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (inFlight.current || locked || attempt.current || !userId) return;
    if (selected.size === 0) {
      setFailure({ message: "Pilih minimal satu material." });
      setStatus("error");
      return;
    }
    if (selected.size > MAX_OPNAME_MATERIALS) {
      setFailure({ message: `Maksimal ${MAX_OPNAME_MATERIALS} material per Sesi Pemeriksaan.` });
      setStatus("error");
      return;
    }
    attempt.current = beginCreate({
      storage: browserStorage(),
      userId,
      materialIds: [...selected],
      pending: attempt.current,
      newKey: () => crypto.randomUUID(),
    });
    setPendingAttempt(attempt.current);
    send(attempt.current);
  }

  function handleResend() {
    if (inFlight.current || !attempt.current) return;
    send(attempt.current);
  }

  function handleAbandon() {
    if (inFlight.current || !attempt.current) return;
    abandonCreate(browserStorage(), attempt.current);
    attempt.current = null;
    setPendingAttempt(null);
    setFailure(null);
    setStatus("idle");
    if (isStaff) loadMaterials();
  }

  // Keep only choices that are still available after a reload.
  useEffect(() => {
    if (materials.status !== "ready" || locked) return;
    const ids = new Set(available.map((m) => m.id));
    setSelected((current) => {
      const next = new Set([...current].filter((id) => ids.has(id)));
      return next.size === current.size ? current : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materials]);

  const showPending = pendingAttempt && (status === "uncertain" || (status === "submitting" && pendingAttempt.uncertain));

  return (
    <>
      <AppHeader user={session.user} />
      <main id="main-content" tabIndex={-1} className="workspace-page rhea-workspace">
        <WorkspaceHeading
          section="Pemeriksaan Stok"
          sectionHref="/stock-opnames"
          title="Mulai Pemeriksaan Stok"
          description={isStaff ? "Pilih material yang akan dihitung." : undefined}
        />

        {session.status === "error" && <ErrorState message={session.error.message} onRetry={session.reload} />}
        {(session.status === "loading" || session.status === "redirecting") && <LoadingState />}

        {session.status === "ready" && showPending && (
          <PendingCreatePanel
            attempt={pendingAttempt}
            failure={failure}
            isStaff={isStaff}
            submitting={status === "submitting"}
            onResend={handleResend}
            onAbandon={handleAbandon}
          />
        )}

        {session.status === "ready" && !isStaff && (
          <p className="workspace-panel p-5 text-sm text-muted-foreground">
            Anda masuk sebagai Owner. Owner dapat memantau Pemeriksaan Stok, tetapi tidak dapat memulai Sesi Pemeriksaan.
          </p>
        )}

        {session.status === "ready" && isStaff && (
          <>
            <p className="workspace-panel flex items-start gap-2 border-warning/30 bg-warning-surface p-3.5 text-sm text-warning">
              <WorkspaceIcon name="lock" className="mt-0.5 size-4 shrink-0" />
              <span>
                Material terpilih dibekukan sampai sesi difinalisasi atau dibatalkan. Stock In, Stock Out, dan arsip
                ditolak selama pembekuan. Daftar material tidak dapat diubah setelah sesi dimulai.
              </span>
            </p>
            <section className="workspace-panel p-4 sm:p-5" aria-label="Pilihan material pemeriksaan">
              {(materials.status === "idle" || materials.status === "loading") && (
                <LoadingState label="Memuat material…" />
              )}
              {materials.status === "error" && (
                <ErrorState message={materials.error.message} onRetry={loadMaterials} />
              )}
              {materials.status === "ready" && (
                <form onSubmit={handleSubmit} noValidate className="grid gap-4" aria-describedby="opname-create-status">
                  {available.length === 0 ? (
                    <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
                      Tidak ada material aktif yang dapat dipilih. Material arsip dan material yang sedang berada di Sesi
                      Pemeriksaan lain yang berlangsung tidak dapat dipilih.
                    </p>
                  ) : (
                    <fieldset className="grid min-w-0 gap-3" disabled={locked}>
                      <legend className="mb-2 text-base font-semibold">
                        Material ({selected.size} dipilih)
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="xs"
                          className="workspace-action"
                          variant="outline"
                          onClick={() => setSelected(new Set(available.map((m) => m.id)))}
                        >
                          Pilih semua
                        </Button>
                        <Button type="button" size="xs" variant="ghost" className="workspace-action" onClick={() => setSelected(new Set())}>
                          Kosongkan
                        </Button>
                      </div>
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {available.map((material) => (
                          <li key={material.id}>
                            <label className="flex h-full min-h-14 cursor-pointer items-center gap-2.5 rounded-xl border bg-card p-3 text-sm hover:bg-muted/50 has-checked:border-primary/60 has-checked:bg-accent/40">
                              <input
                                type="checkbox"
                                className="size-4 shrink-0 accent-primary"
                                checked={selected.has(material.id)}
                                onChange={() => toggle(material.id)}
                              />
                              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                <span className="font-medium">{material.name}</span>
                                <span className="block text-xs text-muted-foreground">{material.categoryName}</span>
                              </span>
                              <span className="max-w-[40%] text-right tabular-nums text-muted-foreground [overflow-wrap:anywhere]">
                                {formatNumber(material.currentStock)} {material.unit}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </fieldset>
                  )}

                  {frozen.length > 0 && (
                    <p className="text-sm text-muted-foreground">
                      {frozen.length} material tidak ditampilkan karena sedang berada di Sesi Pemeriksaan yang berlangsung.
                    </p>
                  )}

                  <div id="opname-create-status" aria-live="polite">
                    {status === "error" && failure && (
                      <p role="alert" className="rounded-lg bg-destructive/5 p-3 text-sm text-destructive">
                        {failure.message}
                      </p>
                    )}
                  </div>

                  {!locked && available.length > 0 && (
                    <Button type="submit" className="workspace-action h-auto max-w-full justify-self-start py-2 whitespace-normal">
                      Mulai Pemeriksaan dan Bekukan Material
                    </Button>
                  )}
                  {status === "submitting" && !showPending && <LoadingState label="Memulai Sesi Pemeriksaan…" />}
                </form>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
