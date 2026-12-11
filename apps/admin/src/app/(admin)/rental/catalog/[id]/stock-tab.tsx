"use client";

import { useState } from "react";
import { Badge, Panel, PanelBody, PanelHeader, Select, TBody, TD, TH, THead, TR, Table, statusTone } from "@wiievent/ui";
import { humanize } from "@wiievent/shared/enums";
import { date } from "@/lib/format";
import { EditAssetDialog, MovementDialog, RegisterAssetDialog, type AssetEditable, type LocationOption } from "@/components/inventory/stock-dialogs";
import type { EquipmentOption, WarehouseOption } from "@/components/inventory/feedback";

export interface BalanceRow { warehouse_id: string; quantity_total: number; quantity_on_hand: number; quantity_out: number; updated_at: string; warehouse: { code: string; name: string } | null }
export interface AssetRow extends AssetEditable { status: string; purchase_date: string | null; location: { code: string } | null; warehouse: { code: string } | null }

export function BalancesPanel({ equipment, balances, warehouses, canWrite, awaitingRepair = {} }: { equipment: EquipmentOption; balances: BalanceRow[]; warehouses: WarehouseOption[]; canWrite: boolean; awaitingRepair?: Record<string, number> }) {
  const bulk = equipment.tracking_type === "BULK";
  return (
    <Panel>
      <PanelHeader title="Stock per warehouse" description="Owned = homed at the warehouse (incl. out on jobs and in maintenance). On hand = physically present." actions={canWrite && warehouses.length ? (
        <div className="flex flex-wrap gap-2">
          {bulk ? <><MovementDialog kind="RECEIPT" warehouses={warehouses} equipment={equipment} size="sm" variant="accent" /><MovementDialog kind="ADJUSTMENT" warehouses={warehouses} equipment={equipment} size="sm" /></> : null}
          <MovementDialog kind="WRITE_OFF" warehouses={warehouses} equipment={equipment} size="sm" />
        </div>
      ) : null} />
      <PanelBody flush>
        {balances.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No stock yet. {bulk ? "Record a receipt to add units." : "Register assets to add units."}</p> : (
          <Table>
            <THead><tr><TH>Warehouse</TH><TH align="right">Owned</TH><TH align="right">On hand</TH><TH align="right">Out / maintenance</TH><TH align="right">Updated</TH></tr></THead>
            <TBody>
              {balances.map((b) => (
                <TR key={b.warehouse_id}>
                  <TD><span className="font-semibold text-strong">{b.warehouse?.code}</span> <span className="text-xs text-muted">{b.warehouse?.name}</span></TD>
                  <TD align="right" className="num font-semibold">{b.quantity_total}</TD>
                  <TD align="right" className="num">{b.quantity_on_hand}</TD>
                  <TD align="right" className="num">{b.quantity_out}{awaitingRepair[b.warehouse_id] ? <span className="ml-2" title="Damaged on return. Schedule a Repair maintenance to bring them back into stock."><Badge tone="warning">{awaitingRepair[b.warehouse_id]} awaiting repair</Badge></span> : null}</TD>
                  <TD align="right" className="text-xs text-muted num">{date(b.updated_at)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}

export function AssetsPanel({ equipment, assets, warehouses, locations, canWrite }: { equipment: EquipmentOption; assets: AssetRow[]; warehouses: WarehouseOption[]; locations: LocationOption[]; canWrite: boolean }) {
  const [status, setStatus] = useState("");
  const shown = status ? assets.filter((a) => a.status === status) : assets;
  const next = assets.length + 1;
  const suggestedTag = `${equipment.sku}-${String(next).padStart(3, "0")}`;
  return (
    <Panel>
      <PanelHeader title="Assets" description={`${assets.length} registered unit${assets.length === 1 ? "" : "s"}. Status follows checkouts, returns, transfers and maintenance.`} actions={
        <div className="flex gap-2">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-40 text-xs" aria-label="Status filter">
            <option value="">All statuses</option>{[...new Set(assets.map((a) => a.status))].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </Select>
          {canWrite && warehouses.length ? <RegisterAssetDialog equipment={equipment} warehouses={warehouses} locations={locations} suggestedTag={suggestedTag} /> : null}
        </div>
      } />
      <PanelBody flush>
        {shown.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">No assets{status ? " with this status" : ""}.</p> : (
          <Table>
            <THead><tr><TH>Tag</TH><TH>Serial</TH><TH>Status</TH><TH>Condition</TH><TH>Location</TH><TH>Next maintenance</TH><TH align="right" /></tr></THead>
            <TBody>
              {shown.map((a) => (
                <TR key={a.id}>
                  <TD className="font-mono text-xs font-semibold text-strong">{a.asset_tag}</TD>
                  <TD className="font-mono text-xs">{a.serial_number ?? "—"}</TD>
                  <TD><Badge tone={statusTone(a.status)}>{humanize(a.status)}</Badge></TD>
                  <TD><Badge tone={a.condition === "DAMAGED" || a.condition === "POOR" ? "warning" : "neutral"}>{humanize(a.condition)}</Badge></TD>
                  <TD className="text-sm">{a.warehouse?.code}{a.location ? ` · ${a.location.code}` : ""}</TD>
                  <TD className="text-xs num">{date(a.next_maintenance_at)}</TD>
                  <TD align="right">{canWrite ? <EditAssetDialog asset={a} locations={locations} /> : null}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}
