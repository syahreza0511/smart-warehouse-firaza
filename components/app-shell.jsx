"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { ROLE_LABEL } from "@/components/inventory-format";
import { WorkspaceIcon } from "@/components/workspace-icon";

// Navigation links participate in the unsaved-count leave guard. Opening and
// closing the mobile drawer does not leave the page.
//
// Only destinations that have a route are listed (Owner decision D4).
export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/materials", label: "Material", icon: "material" },
  { href: "/stock-opnames", label: "Pemeriksaan Stok", icon: "clipboard" },
];

export function isActivePath(href, pathname) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarBrand() {
  return (
    <Link href="/dashboard" className="flex min-h-11 items-center gap-2.5 rounded-lg px-1.5 py-1">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent">
        <img src="/brand/firaza-app-mark-c-dark.svg" alt="" width={20} height={20} />
      </span>
      <span className="grid leading-tight">
        <span className="text-sm font-bold">Firaza</span>
        <span className="mt-0.5 text-xs text-muted-foreground">Smart Warehouse</span>
      </span>
    </Link>
  );
}

function SidebarNav({ pathname }) {
  return (
    <nav aria-label="Navigasi utama">
      <p className="mb-1.5 px-3 text-xs text-muted-foreground">Gudang</p>
      <ul className="grid gap-1">
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(item.href, pathname);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="flex min-h-11 items-center gap-2.5 rounded-full px-3 text-[0.8125rem] font-medium hover:bg-muted aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground"
              >
                <WorkspaceIcon name={item.icon} />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SidebarContent({ user, pathname, logoutControl, error }) {
  return (
    <div className="flex min-h-full flex-col gap-4 px-3 pt-4 pb-3">
      <div className="border-b pb-3">
        <SidebarBrand />
      </div>
      <SidebarNav pathname={pathname} />
      <div className="mt-auto grid gap-1 border-t pt-2.5">
        {user && (
          <div className="flex items-center gap-2.5 p-1 text-sm">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-[0.6875rem] font-bold text-accent-foreground">
              {user.name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join("").toUpperCase()}
            </span>
            <div className="grid min-w-0">
              <span className="truncate text-xs font-semibold">{user.name}</span>
              <span className="text-xs text-muted-foreground">{ROLE_LABEL[user.role] ?? user.role}</span>
            </div>
          </div>
        )}
        {user && logoutControl}
        {error && (
          <p role="alert" className="rounded-lg bg-danger-surface p-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

// `logoutControl(place)` renders the logout button owned by AppHeader, so the
// logout logic stays in one place.
export function AppShell({ user, logoutControl, error }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const current = NAV_ITEMS.find((item) => isActivePath(item.href, pathname));

  // A confirmed navigation from the drawer closes it on the new page.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:text-primary">
        Lewati ke konten
      </a>
      <aside
        data-app-shell
        className="app-sidebar fixed inset-y-5 left-5 z-30 hidden w-52 overflow-y-auto rounded-[1.375rem] border bg-workspace-panel lg:block"
      >
        <SidebarContent user={user} pathname={pathname} logoutControl={logoutControl("sidebar")} error={error} />
      </aside>

      <header className="sticky top-0 z-20 border-b bg-card lg:hidden">
        <div className="flex min-h-15 items-center gap-3 px-4 py-2">
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild>
              <button
                type="button"
                className="-ml-1.5 inline-flex size-11 items-center justify-center rounded-lg text-primary hover:bg-muted"
                aria-label="Buka menu navigasi"
              >
                <WorkspaceIcon name="menu" className="size-5" />
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/65" />
              <Dialog.Content
                aria-describedby={undefined}
                className="app-sidebar fixed inset-y-3 left-3 z-50 w-70 max-w-[85vw] overflow-y-auto rounded-[1.375rem] border bg-workspace-panel shadow-xl focus:outline-none"
              >
                <Dialog.Title className="sr-only">Menu navigasi</Dialog.Title>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    className="absolute top-4 right-2 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                    aria-label="Tutup menu navigasi"
                  >
                    <WorkspaceIcon name="close" className="size-5" />
                  </button>
                </Dialog.Close>
                <SidebarContent user={user} pathname={pathname} logoutControl={logoutControl("drawer")} error={error} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <p className="min-w-0 flex-1 truncate text-base font-semibold">{current?.label ?? "Smart Warehouse Firaza"}</p>
          {user && (
            <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground">
              {ROLE_LABEL[user.role] ?? user.role}
            </span>
          )}
        </div>
      </header>
    </>
  );
}
