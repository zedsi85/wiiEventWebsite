"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Field, Input, Panel, PanelBody, PanelHeader, Textarea } from "@wiievent/ui";
import { api, errorMessage } from "@/lib/api-client";
import { dateTime } from "@/lib/format";

interface Setting { key: string; value: unknown; description: string | null; updatedAt: string }

function SettingForm({ setting, canWrite }: { setting: Setting; canWrite: boolean }) {
  const router = useRouter();
  const obj = (setting.value && typeof setting.value === "object" && !Array.isArray(setting.value)) ? (setting.value as Record<string, unknown>) : null;
  const [values, setValues] = useState<Record<string, string>>(obj ? Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])) : {});
  const [raw, setRaw] = useState(JSON.stringify(setting.value, null, 2));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      let value: unknown;
      if (obj) {
        value = Object.fromEntries(Object.entries(values).map(([k, v]) => {
          const original = obj[k];
          if (typeof original === "number") return [k, Number(v)];
          if (typeof original === "boolean") return [k, v === "true"];
          if (typeof original === "object") { try { return [k, JSON.parse(v)]; } catch { return [k, v]; } }
          return [k, v];
        }));
      } else {
        value = JSON.parse(raw);
      }
      await api.put(`/api/v1/settings/${setting.key}`, { value });
      toast.success(`${setting.key} saved`); router.refresh();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Panel>
      <PanelHeader title={<span className="font-mono text-[13px]">{setting.key}</span>} description={setting.description ?? undefined} eyebrow={`Updated ${dateTime(setting.updatedAt)}`} actions={canWrite ? <Button size="sm" variant="primary" loading={busy} onClick={save}>Save</Button> : null} />
      <PanelBody>
        {obj ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.keys(obj).map((k) => (
              <Field key={k} label={k} htmlFor={`${setting.key}-${k}`}>
                {(values[k] ?? "").length > 60 ? <Textarea id={`${setting.key}-${k}`} rows={3} value={values[k] ?? ""} disabled={!canWrite} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />
                  : <Input id={`${setting.key}-${k}`} value={values[k] ?? ""} disabled={!canWrite} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />}
              </Field>
            ))}
          </div>
        ) : (
          <Textarea rows={4} value={raw} disabled={!canWrite} onChange={(e) => setRaw(e.target.value)} className="font-mono text-xs" />
        )}
      </PanelBody>
    </Panel>
  );
}

export function SettingsEditor({ settings, canWrite }: { settings: Setting[]; canWrite: boolean }) {
  const groups = new Map<string, Setting[]>();
  for (const s of settings) { const g = s.key.split(".")[0]!; groups.set(g, [...(groups.get(g) ?? []), s]); }
  return (
    <div className="space-y-6">
      {[...groups.entries()].map(([group, items]) => (
        <section key={group}>
          <p className="eyebrow mb-2">{group}</p>
          <div className="grid gap-4 xl:grid-cols-2">{items.map((s) => <SettingForm key={s.key} setting={s} canWrite={canWrite} />)}</div>
        </section>
      ))}
    </div>
  );
}
