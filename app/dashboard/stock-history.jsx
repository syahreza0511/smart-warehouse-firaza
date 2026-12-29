"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { formatNumber } from "@/components/inventory-format";
import { ErrorState, LoadingState } from "@/components/page-state";
import { StockStatusBadge } from "@/components/stock-status-badge";
import { Input } from "@/components/ui/input";
import { WorkspaceIcon } from "@/components/workspace-icon";
import styles from "./dashboard.module.css";

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function jakartaDate(date) {
  return new Date(date + "T00:00:00+07:00");
}

function DailyBars({ history, name, minimumStock, unit }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedDate, setSelectedDate] = useState(null);
  const bars = useRef([]);
  if (!history?.length) {
    return <p className={styles.noHistory}>Riwayat stok belum tersedia.</p>;
  }

  const scale = Math.max(1, minimumStock, ...history.map(({ stock }) => stock));
  const minimum = (minimumStock / scale) * 100 + "%";

  function focusBar(event, index) {
    const targets = {
      ArrowLeft: Math.max(0, index - 1),
      ArrowRight: Math.min(history.length - 1, index + 1),
      Home: 0,
      End: history.length - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    bars.current[targets[event.key]]?.focus();
  }

  return (
    <figure className={styles.graph} aria-label={"Stok harian " + name}>
      <div className={styles.plot} style={{ "--minimum-height": minimum }}>
        <span className={styles.minimumLine} aria-hidden="true" />
        {history.map(({ date, stock }, index) => {
          const label = dateFormat.format(jakartaDate(date));
          const quantity = formatNumber(stock) + " " + unit;
          const selected = selectedDate === date;
          return (
            <button
              key={date}
              ref={(bar) => { bars.current[index] = bar; }}
              type="button"
              aria-label={label + ", " + quantity}
              aria-describedby="stock-chart-keyboard"
              aria-pressed={selected}
              tabIndex={index === activeIndex ? 0 : -1}
              className={styles.barColumn}
              onFocus={() => setActiveIndex(index)}
              onKeyDown={(event) => focusBar(event, index)}
              onClick={() => setSelectedDate(selected ? null : date)}
              style={{ "--bar-height": (stock / scale) * 100 + "%" }}
            >
              <span className={styles.bar} aria-hidden="true" />
              <span className={styles.barDate} aria-hidden="true">{formatNumber(Number(date.slice(-2)))}</span>
              <span aria-hidden="true" className={styles.barValue}>{quantity}</span>
            </button>
          );
        })}
      </div>
    </figure>
  );
}

function MaterialStockCard({ material }) {
  const stockTone = material.stockStatus === "OUT_OF_STOCK" ? styles.outStock
    : material.stockStatus === "LOW_STOCK" ? styles.lowStock : "";

  return (
    <li className={styles.stockCard}>
      <div className={styles.stockHead}>
        <div>
          <h3>
            <Link href={`/materials/${material.id}`} className={styles.materialLink}>{material.name}</Link>
          </h3>
          <p>{material.categoryName}</p>
        </div>
        <StockStatusBadge status={material.stockStatus} />
      </div>
      <dl className={styles.stockNumbers}>
        <div>
          <dt className="sr-only">Stok saat ini</dt>
          <dd>
            <strong className={stockTone}>{formatNumber(material.currentStock)}</strong> {material.unit}
          </dd>
        </div>
        <div>
          <dt className="sr-only">Stok minimum</dt>
          <dd><span aria-hidden="true">Min. </span>{formatNumber(material.minimumStock)} {material.unit}</dd>
        </div>
      </dl>
      <DailyBars
        name={material.name}
        history={material.history}
        minimumStock={material.minimumStock}
        unit={material.unit}
      />
    </li>
  );
}

export function StockHistory({ data, error, onRetry }) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase("id-ID");
  const materials = data?.materials ?? [];
  const filtered = query
    ? materials.filter((item) => item.name.toLocaleLowerCase("id-ID").includes(query))
    : materials;
  const dates = data?.dates ?? [];

  return (
    <section aria-labelledby="stock-history-title" className={styles.inventory}>
      <header className={styles.sectionHeader}>
        <div>
          <h2 id="stock-history-title">Stok harian per material</h2>
          <p>Setiap batang menunjukkan jumlah stok pada hari itu.</p>
        </div>
        {dates.length > 0 && (
          <p className={styles.period}>
            {dateFormat.formatRange(jakartaDate(dates[0]), jakartaDate(dates.at(-1)))}
          </p>
        )}
      </header>
      {error && <ErrorState message={data ? error.message + " Data terakhir masih ditampilkan." : error.message} onRetry={onRetry} />}
      {!error && !data && <LoadingState label="Memuat stok harian…" />}
      {data && materials.length === 0 && <p className={styles.empty}>Belum ada material untuk ditampilkan.</p>}
      {materials.length > 0 && (
        <>
          <p id="stock-chart-keyboard" className="sr-only">Gunakan panah kiri dan kanan untuk membaca nilai harian pada grafik.</p>
          <div className={styles.historyToolbar}>
            <div className={styles.search}>
              <WorkspaceIcon name="search" />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari material…"
                aria-label="Cari nama material"
              />
            </div>
            <span className={styles.legend}>Batas minimum</span>
          </div>
          <p className="sr-only" role="status">
            {query ? `${formatNumber(filtered.length)} material ditemukan.` : ""}
          </p>
          {filtered.length === 0 ? (
            <p className={styles.empty}>Tidak ada material yang sesuai dengan pencarian.</p>
          ) : (
            <ul className={styles.stockGrid} aria-label="Stok harian material aktif">
              {filtered.map((material) => <MaterialStockCard key={material.id} material={material} />)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
