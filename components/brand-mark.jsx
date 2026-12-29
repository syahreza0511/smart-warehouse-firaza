// The mark is decorative because the wordmark carries the brand name.
export function BrandLockup({ compact = false }) {
  if (compact) {
    return (
      <div className="flex items-center gap-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent">
          <img src="/brand/firaza-app-mark-c-dark.svg" alt="" width={22} height={22} />
        </span>
        <span className="grid leading-tight">
          <span className="text-sm font-bold">Firaza</span>
          <span className="mt-0.5 text-xs text-muted-foreground">Smart Warehouse</span>
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 text-foreground">
      <img
        src="/brand/firaza-app-mark-c-dark.svg"
        alt=""
        width={60}
        height={60}
        className="size-12 shrink-0 sm:size-15"
      />
      <div className="grid leading-none">
        <span className="text-2xl font-bold tracking-[3px] sm:text-[30px]">
          FIRAZA
        </span>
        <span className="mt-2 text-[11.5px] font-semibold tracking-[2px]">
          SMART WAREHOUSE
        </span>
      </div>
    </div>
  );
}
