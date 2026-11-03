"use client";

import { useEffect, useState } from "react";
import { Select } from "@wiievent/ui";
import { api } from "@/lib/api-client";

interface AssetRow { id: string; asset_tag: string; serial_number: string | null; status: string; condition: string }

/** Assets of an equipment item in a warehouse (default: IN_STOCK only). */
export function AssetSelect({ equipmentId, warehouseId, value, onChange, statuses = ["IN_STOCK"], id, required, allowEmpty }: { equipmentId: string; warehouseId: string; value: string; onChange: (v: string) => void; statuses?: string[]; id?: string; required?: boolean; allowEmpty?: string }) {
  const [rows, setRows] = useState<AssetRow[] | null>(null);
  const key = statuses.join(",");
  useEffect(() => {
    let alive = true;
    setRows(null);
    if (!equipmentId || !warehouseId) { setRows([]); return; }
    (async () => {
      try {
        const res = await api.get<{ data: AssetRow[] }>(`/api/v1/inventory/assets?equipmentId=${equipmentId}&warehouseId=${warehouseId}&pageSize=200&sort=asset_tag&order=asc`);
        if (alive) setRows(res.data.filter((a) => key.split(",").includes(a.status)));
      } catch { if (alive) setRows([]); }
    })();
    return () => { alive = false; };
  }, [equipmentId, warehouseId, key]);
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} required={required} disabled={rows === null}>
      <option value="">{rows === null ? "Loading assets…" : allowEmpty ?? (rows.length ? "Select an asset" : "No eligible assets in this warehouse")}</option>
      {(rows ?? []).map((a) => <option key={a.id} value={a.id}>{a.asset_tag}{a.serial_number ? ` · SN ${a.serial_number}` : ""} · {a.condition.toLowerCase()}</option>)}
    </Select>
  );
}
