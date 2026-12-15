"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { StatCard } from "@/components/ui/StatCard";
import { isAllowedMapUrl } from "@/config/uae-locations";
import { cn } from "@/lib/cn";
import type {
  ConfirmShipmentItemResult,
  Reservation,
  ReservationStatus,
} from "@/lib/reservations";

const STATUS_META: Record<
  ReservationStatus,
  { label: string; className: string }
> = {
  pending_card: {
    label: "Pending card",
    className: "bg-charcoal/8 text-charcoal/70",
  },
  card_saved: {
    label: "Card saved · Ready",
    className: "bg-sand/20 text-[#7d581f]",
  },
  charging: {
    label: "Charging…",
    className: "bg-blue-50 text-blue-800",
  },
  shipment_confirmed: {
    label: "Confirmed & Charged",
    className: "bg-forest/12 text-forest",
  },
  action_required: {
    label: "3DS Action Required",
    className: "bg-amber-100 text-amber-900",
  },
  charge_failed: {
    label: "Charge failed",
    className: "bg-red-100 text-red-900",
  },
  cancelled: {
    label: "Cancelled",
    className: "bg-charcoal/8 text-charcoal/50",
  },
};

export function ReservationsPanel({
  reservations,
  stats,
  tableReady,
  stripeConfigured,
}: {
  reservations: Reservation[];
  stats: {
    total: number;
    cardSaved: number;
    confirmed: number;
    actionRequired: number;
    failedOrPending: number;
  };
  tableReady: boolean;
  stripeConfigured: boolean;
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchLabel, setBatchLabel] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ConfirmShipmentItemResult[] | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  if (!tableReady) {
    return (
      <div className="rounded-lg border border-sand/40 bg-sand/10 px-5 py-4 text-sm text-charcoal/80">
        Run the new migration{" "}
        <code>supabase/migrations/0002_reservations.sql</code> in your Supabase
        SQL editor, then reload to manage card-on-file reservations here.
      </div>
    );
  }

  const visible =
    statusFilter === "all"
      ? reservations
      : reservations.filter((r) => r.status === statusFilter);

  const selectableVisible = visible.filter((r) => r.status === "card_saved");
  const allVisibleSelected =
    selectableVisible.length > 0 &&
    selectableVisible.every((r) => selectedIds.includes(r.id));

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((prev) =>
        prev.filter((id) => !selectableVisible.some((r) => r.id === id)),
      );
    } else {
      setSelectedIds((prev) => [
        ...new Set([...prev, ...selectableVisible.map((r) => r.id)]),
      ]);
    }
  }

  async function runConfirmShipment() {
    setBusy(true);
    setError(null);
    setResults(null);
    try {
      const res = await fetch("/api/admin/reservations/confirm-shipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationIds: selectedIds,
          shipmentBatch: batchLabel.trim() || undefined,
        }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        results?: ConfirmShipmentItemResult[];
        error?: string;
      };
      if (!res.ok) {
        setError(body.error ?? "Failed to confirm shipments.");
      } else {
        setResults(body.results ?? []);
        setSelectedIds([]);
        setConfirmOpen(false);
        router.refresh();
      }
    } catch {
      setError("Network error while confirming shipments.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel(id: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/reservations/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: id }),
      });
      if (!res.ok) {
        setError("Could not cancel reservation.");
      } else {
        setSelectedIds((prev) => prev.filter((item) => item !== id));
        router.refresh();
      }
    } catch {
      setError("Network error while cancelling.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <section
        aria-label="Reservation totals"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label="Cards saved (Ready)"
          value={stats.cardSaved}
          hint="0 charged — awaiting shipment confirmation"
        />
        <StatCard
          label="Shipments confirmed"
          value={stats.confirmed}
          hint="Charged & subscription active"
        />
        <StatCard
          label="3DS action required"
          value={stats.actionRequired}
          hint="Payment link emailed by Stripe"
        />
        <StatCard
          label="Pending / Failed"
          value={stats.failedOrPending}
          hint={`${stats.total} total reservations`}
        />
      </section>

      {!stripeConfigured ? (
        <p className="rounded-lg border border-sand/40 bg-sand/10 px-4 py-3 text-xs text-forest">
          <strong>Test Simulation Mode:</strong> <code>STRIPE_SECRET_KEY</code>{" "}
          is not set, so confirming shipments simulates charging saved cards and
          logs emails without touching real money.
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}

      {results && results.length > 0 ? (
        <div className="rounded-lg border border-forest/15 bg-white p-5">
          <h2 className="font-serif text-lg text-forest">
            Batch confirmation results
          </h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {results.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b border-forest/8 pb-2 last:border-0 last:pb-0"
              >
                <span className="font-medium text-charcoal">
                  {item.email || item.id.slice(0, 8)}
                </span>
                <span className="text-charcoal/70">
                  {item.message}
                  {item.hostedInvoiceUrl ? (
                    <>
                      {" "}
                      <a
                        href={item.hostedInvoiceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-forest underline"
                      >
                        Open 3DS link →
                      </a>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Controls bar */}
      <div className="flex flex-col gap-4 rounded-lg border border-forest/10 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { value: "all", label: "All" },
            { value: "card_saved", label: "Card saved" },
            { value: "shipment_confirmed", label: "Confirmed" },
            { value: "action_required", label: "3DS required" },
            { value: "charge_failed", label: "Failed" },
            { value: "cancelled", label: "Cancelled" },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={cn(
                "rounded-pill px-3.5 py-1.5 text-xs font-medium transition-colors",
                statusFilter === tab.value
                  ? "bg-forest text-cream"
                  : "bg-cream text-charcoal/75 hover:text-forest",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={batchLabel}
            onChange={(e) => setBatchLabel(e.target.value)}
            placeholder="Batch label (e.g. Launch Batch 1)"
            aria-label="Shipment batch label"
            className="h-10 rounded-md border border-forest/18 bg-cream/60 px-3 text-sm text-charcoal placeholder:text-charcoal/45 focus:border-forest focus:outline-none"
          />
          <Button
            type="button"
            size="sm"
            disabled={selectedIds.length === 0 || busy}
            onClick={() => setConfirmOpen(true)}
          >
            Confirm Shipment &amp; Charge ({selectedIds.length})
          </Button>
          <a
            href="/api/admin/reservations/export"
            className="inline-flex h-10 items-center rounded-pill border border-forest/20 px-4 text-xs font-medium text-forest transition-colors hover:bg-forest/5"
          >
            Export CSV
          </a>
        </div>
      </div>

      {/* Reservations table */}
      <div className="overflow-x-auto rounded-lg border border-forest/10 bg-white">
        <table className="w-full min-w-[68rem] text-left text-sm">
          <thead className="border-b border-forest/10 text-[0.7rem] tracking-[0.14em] text-charcoal/55 uppercase">
            <tr>
              <th scope="col" className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all ready reservations"
                  checked={allVisibleSelected}
                  disabled={selectableVisible.length === 0}
                  onChange={toggleAllVisible}
                  className="size-4 accent-forest"
                />
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Member
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Plan
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Shipping
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Saved card
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Status
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Batch
              </th>
              <th scope="col" className="px-4 py-3 font-semibold text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-forest/8">
            {visible.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-12 text-center text-charcoal/55"
                >
                  No reservations match this filter yet.
                </td>
              </tr>
            ) : (
              visible.map((row) => {
                const meta = STATUS_META[row.status];
                const canSelect = row.status === "card_saved";
                return (
                  <tr key={row.id} className="align-top">
                    <td className="px-4 py-3.5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.email}`}
                        disabled={!canSelect}
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleOne(row.id)}
                        className="mt-0.5 size-4 accent-forest disabled:opacity-30"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-forest">
                        {row.first_name} {row.last_name}
                      </p>
                      <p className="text-xs text-charcoal/70">{row.email}</p>
                      <p className="text-xs text-charcoal/50">{row.phone}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium capitalize text-charcoal">
                        {row.plan_slug}
                      </p>
                      <p className="text-xs text-charcoal/60">
                        {row.delivery_frequency}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-charcoal/80">
                      <p className="font-medium text-charcoal">
                        {[row.shipping_area, row.shipping_city]
                          .filter(Boolean)
                          .join(", ")}
                        {" · "}
                        {row.shipping_country}
                      </p>
                      <p className="max-w-[15rem] truncate text-charcoal/65">
                        {[row.shipping_address_line1, row.shipping_address_line2]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                      {row.delivery_notes ? (
                        <p className="mt-0.5 max-w-[15rem] truncate text-[0.7rem] text-charcoal/55">
                          {row.delivery_notes}
                        </p>
                      ) : null}
                      {isAllowedMapUrl(row.shipping_location_url) ? (
                        <a
                          href={row.shipping_location_url!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-block text-[0.7rem] font-medium text-forest underline underline-offset-4"
                        >
                          Open in Maps ↗
                        </a>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-charcoal/80">
                      {row.card_brand && row.card_last4 ? (
                        <span>
                          {row.card_brand.toUpperCase()} •••• {row.card_last4}
                        </span>
                      ) : (
                        <span className="text-charcoal/40">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={cn(
                          "inline-flex rounded-pill px-2.5 py-0.5 text-[0.7rem] font-semibold",
                          meta.className,
                        )}
                      >
                        {meta.label}
                      </span>
                      {row.last_error ? (
                        <p className="mt-1 max-w-[14rem] text-[0.7rem] text-red-700">
                          {row.last_error}
                        </p>
                      ) : null}
                      {row.stripe_hosted_invoice_url ? (
                        <a
                          href={row.stripe_hosted_invoice_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 block text-[0.7rem] text-forest underline"
                        >
                          Open 3DS payment link →
                        </a>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-charcoal/65">
                      {row.shipment_batch ?? "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {row.status !== "shipment_confirmed" &&
                      row.status !== "cancelled" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCancel(row.id)}
                          className="text-xs font-medium text-charcoal/55 underline underline-offset-4 hover:text-red-700"
                        >
                          Cancel
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Confirmation dialog before firing charges */}
      <Modal
        open={confirmOpen}
        onClose={() => (!busy ? setConfirmOpen(false) : undefined)}
        labelledBy="confirm-charge-heading"
      >
        <h2
          id="confirm-charge-heading"
          className="font-serif text-2xl text-forest"
        >
          Confirm shipment &amp; charge {selectedIds.length}{" "}
          {selectedIds.length === 1 ? "member" : "members"}?
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-charcoal/75">
          This will charge the saved card on file and activate the recurring
          subscription for each selected reservation
          {batchLabel.trim() ? ` in batch "${batchLabel.trim()}"` : ""}.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => setConfirmOpen(false)}
          >
            Go back
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={runConfirmShipment}
          >
            {busy ? "Processing…" : "Confirm & Charge Now"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
