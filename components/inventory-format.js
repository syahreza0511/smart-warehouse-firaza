// Display helpers for inventory values. Labels follow FEATURE-SPECIFICATION
// (Stok Habis, Stok Rendah) and PRD FR-STS-01.

export const STOCK_STATUS = {
  OUT_OF_STOCK: { label: "Stok habis", className: "bg-danger-surface text-destructive" },
  LOW_STOCK: { label: "Stok rendah", className: "bg-warning-surface text-warning" },
  NORMAL: { label: "Stok normal", className: "bg-secondary text-secondary-foreground" },
};

export const ROLE_LABEL = {
  OWNER: "Owner",
  STAFF_WAREHOUSE: "Staff Gudang",
};

export const TRANSACTION_LABEL = {
  STOCK_IN: "Stock In",
  STOCK_OUT: "Stock Out",
  ADJUSTMENT: "Penyesuaian",
  REVERSAL: "Reversal",
  OPENING_BALANCE: "Saldo Awal",
};

const numberFormat = new Intl.NumberFormat("id-ID");
const dateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

export const formatNumber = (value) => numberFormat.format(value);
export const formatDateTime = (value) => `${dateFormat.format(new Date(value))} WIB`;
export const formatDelta = (value) => (value > 0 ? `+${formatNumber(value)}` : `−${formatNumber(Math.abs(value))}`);
