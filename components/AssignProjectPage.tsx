"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { pairLabel } from "@/lib/data/languages";

type Me = { user_id: string; full_name: string };

type PmRow = { user_id: string; full_name: string | null };
type LinguistRow = { user_id: string; full_name: string | null };

type StepKind = "translation" | "proofreading";

type StepRow = {
  id: string;
  project_id: string;
  kind: StepKind;

  // ✅ your DB uses seq (NOT idx)
  seq: number;

  title: string;
  pm_id: string | null;
  linguist_id: string | null;
  notes: string | null;
  deadline: string | null;
};

type RateLine = {
  id: string;
  step_id: string;
  label: string;
  unit: string | null;
  qty: number;
  rate: number;
  sort: number;
};

function money(n: number) {
  return n.toFixed(2);
}

function toDatetimeLocal(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(local: string) {
  if (!local) return null;
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export default function AssignProjectPage({
  me,
  project,
  pms,
  linguists,
  initialSteps,
  projectBudgetTotal,
}: {
  me: Me;
  project: {
    id: string;
    project_no: string;
    name: string;
    clientName: string;
    source_lang: string;
    target_lang: string;
    owner_id: string;
  };
  pms: PmRow[];
  linguists: LinguistRow[];
  initialSteps: StepRow[];
  projectBudgetTotal: number;
}) {
  const router = useRouter();
  const [steps, setSteps] = useState<StepRow[]>(initialSteps);

  const [openStep, setOpenStep] = useState<StepRow | null>(null);
  const [openLines, setOpenLines] = useState<RateLine[]>([]);
  const [linesLoading, setLinesLoading] = useState(false);

  // payouts cache per step id
  const [stepTotals, setStepTotals] = useState<Record<string, number>>({});

  const pmName = useMemo(() => new Map(pms.map((p) => [p.user_id, p.full_name ?? "—"])), [pms]);
  const linguistName = useMemo(() => new Map(linguists.map((l) => [l.user_id, l.full_name ?? "—"])), [linguists]);

  const totalPaidToLinguists = useMemo(() => {
    return Object.values(stepTotals).reduce((a, b) => a + b, 0);
  }, [stepTotals]);

  const marginLeft = projectBudgetTotal - totalPaidToLinguists;

  async function refreshStepTotals(projectId: string) {
    const res = await fetch(`/api/projects/${projectId}/steps`, { method: "GET" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return;
    // server returns steps + totals_by_step
    setSteps(json.steps ?? []);
    setStepTotals(json.totals_by_step ?? {});
  }

  async function addStep(kind: StepKind) {
    const res = await fetch(`/api/projects/${project.id}/steps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return alert(json?.error ?? "Failed to add step");

    setSteps(json.steps ?? []);
    setStepTotals(json.totals_by_step ?? {});
  }

  async function openEdit(step: StepRow) {
    setOpenStep(step);
    setOpenLines([]);
    setLinesLoading(true);

    const res = await fetch(`/api/projects/${project.id}/steps/${step.id}/rate-lines`, { method: "GET" });
    const json = await res.json().catch(() => ({}));
    setLinesLoading(false);

    if (!res.ok) return alert(json?.error ?? "Failed to load rate lines");
    setOpenLines(json.lines ?? []);
  }

  async function saveStepMeta(patch: Partial<StepRow>) {
    if (!openStep) return;

    const res = await fetch(`/api/projects/${project.id}/steps/${openStep.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patch }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return alert(json?.error ?? "Failed to save step");

    setOpenStep(json.step);
    await refreshStepTotals(project.id);
  }

  async function addRateLine(kind: "template_translation" | "template_proofread" | "custom") {
    if (!openStep) return;

    const res = await fetch(`/api/projects/${project.id}/steps/${openStep.id}/rate-lines`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return alert(json?.error ?? "Failed to add line");

    setOpenLines(json.lines ?? []);
    setStepTotals((prev) => ({ ...prev, [openStep.id]: Number(json.step_total ?? 0) }));
  }

  async function patchLine(lineId: string, patch: Partial<RateLine>) {
    if (!openStep) return;

    // optimistic
    setOpenLines((prev) => prev.map((l) => (l.id === lineId ? { ...l, ...patch } : l)));

    const res = await fetch(`/api/projects/${project.id}/steps/${openStep.id}/rate-lines`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ line_id: lineId, patch }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return alert(json?.error ?? "Failed to save line");

    setOpenLines(json.lines ?? []);
    setStepTotals((prev) => ({ ...prev, [openStep.id]: Number(json.step_total ?? 0) }));
  }

  async function deleteLine(lineId: string) {
    if (!openStep) return;
    const ok = confirm("Delete this rate line?");
    if (!ok) return;

    const res = await fetch(`/api/projects/${project.id}/steps/${openStep.id}/rate-lines`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ line_id: lineId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return alert(json?.error ?? "Failed to delete");

    setOpenLines(json.lines ?? []);
    setStepTotals((prev) => ({ ...prev, [openStep.id]: Number(json.step_total ?? 0) }));
  }

  const inp =
    "w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2";

  return (
    <section className="w-full">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold text-gray-900">{project.project_no} — Steps</h1>
          <div className="mt-2 text-sm font-semibold text-gray-600">
            {project.clientName} • {pairLabel(project.source_lang, project.target_lang)} • Project:{" "}
            <span className="font-extrabold">{project.name}</span>
          </div>
          <div className="mt-2 text-sm font-semibold text-gray-700">
            Project budget: <span className="font-extrabold">{money(projectBudgetTotal)}</span> • Paid to linguists:{" "}
            <span className="font-extrabold">{money(totalPaidToLinguists)}</span> • Margin left:{" "}
            <span className="font-extrabold">{money(marginLeft)}</span>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => router.push("/dashboard")}
            className="rounded-2xl border border-gray-200 bg-white px-5 py-3 text-sm font-extrabold hover:bg-gray-50"
          >
            Back to dashboard
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          onClick={() => addStep("translation")}
          className="rounded-2xl bg-gray-900 px-5 py-3 text-sm font-extrabold text-white hover:bg-black"
        >
          + Add Translation
        </button>
        <button
          onClick={() => addStep("proofreading")}
          className="rounded-2xl border border-gray-200 bg-white px-5 py-3 text-sm font-extrabold hover:bg-gray-50"
        >
          + Add Proofreading
        </button>
      </div>

      <div className="mt-6 overflow-x-auto rounded-3xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 bg-gray-50 min-w-[1100px]">
          <div className="grid items-center gap-3 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-gray-500 [grid-template-columns:1.2fr_1fr_1fr_1fr_1fr_0.6fr]">
            <div className="pl-4">Step</div>
            <div>Linguist</div>
            <div>PM</div>
            <div>Deadline</div>
            <div>Pay</div>
            <div className="pr-4 text-right">Edit</div>
          </div>
        </div>

        {steps.length === 0 ? (
          <div className="min-w-[1100px] px-6 py-10 text-center">
            <div className="text-xl font-extrabold text-gray-900">No steps yet</div>
            <p className="mt-2 text-sm font-semibold text-gray-600">Add Translation or Proofreading to start.</p>
          </div>
        ) : (
          <div className="min-w-[1100px] divide-y divide-gray-100">
            {steps.map((s) => {
              const pay = stepTotals[s.id] ?? 0;
              return (
                <div
                  key={s.id}
                  className="grid items-center gap-3 px-4 py-3 text-sm font-semibold text-gray-900 [grid-template-columns:1.2fr_1fr_1fr_1fr_1fr_0.6fr]"
                >
                  <div className="pl-4 font-extrabold">{s.title}</div>
                  <div className="text-gray-700">{s.linguist_id ? (linguistName.get(s.linguist_id) ?? "—") : "—"}</div>
                  <div className="text-gray-700">{s.pm_id ? (pmName.get(s.pm_id) ?? "—") : "—"}</div>
                  <div className="text-gray-700">{s.deadline ? new Date(s.deadline).toLocaleString() : "—"}</div>
                  <div className="font-extrabold">{pay > 0 ? money(pay) : "—"}</div>
                  <div className="pr-4 text-right">
                    <button
                      onClick={() => openEdit(s)}
                      className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-extrabold hover:bg-gray-50"
                    >
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {openStep && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-auto bg-black/30 p-4">
          <div className="w-full max-w-5xl rounded-3xl bg-white shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-gray-100 p-6">
              <div>
                <div className="text-2xl font-extrabold text-gray-900">{openStep.title}</div>
                <div className="mt-1 text-sm font-semibold text-gray-600">
                  {project.clientName} • {pairLabel(project.source_lang, project.target_lang)}
                </div>
              </div>
              <button
                onClick={() => {
                  setOpenStep(null);
                  setOpenLines([]);
                }}
                className="rounded-2xl border border-gray-200 bg-white px-5 py-2.5 text-sm font-extrabold hover:bg-gray-50"
              >
                Close
              </button>
            </div>

            <div className="p-6">
              <div className="grid gap-6 lg:grid-cols-2">
                {/* LEFT */}
                <div className="rounded-3xl border border-gray-200 bg-gray-50 p-6">
                  <div className="text-lg font-extrabold">Step info</div>

                  <div className="mt-4 grid gap-3">
                    {/* ✅ PM (default displays owner, but if step.pm_id is null we save owner on change) */}
                    <select
                      className={inp}
                      value={(openStep.pm_id ?? project.owner_id) || ""}
                      onChange={(e) => saveStepMeta({ pm_id: e.target.value })}
                    >
                      {pms.map((p) => (
                        <option key={p.user_id} value={p.user_id}>
                          {p.full_name ?? "—"}
                        </option>
                      ))}
                    </select>

                    {/* Linguist */}
                    <select
                      className={inp}
                      value={openStep.linguist_id ?? ""}
                      onChange={(e) => saveStepMeta({ linguist_id: e.target.value ? e.target.value : null })}
                    >
                      <option value="">Choose linguist...</option>
                      {linguists.map((l) => (
                        <option key={l.user_id} value={l.user_id}>
                          {l.full_name ?? "—"}
                        </option>
                      ))}
                    </select>

                    {/* Deadline */}
                    <input
                      className={inp}
                      type="datetime-local"
                      value={toDatetimeLocal(openStep.deadline)}
                      onChange={(e) => saveStepMeta({ deadline: fromDatetimeLocal(e.target.value) })}
                    />

                    {/* Notes */}
                    <textarea
                      className={inp}
                      rows={4}
                      value={openStep.notes ?? ""}
                      onChange={(e) => setOpenStep((prev) => (prev ? { ...prev, notes: e.target.value } : prev))}
                      onBlur={() => saveStepMeta({ notes: openStep.notes ?? "" })}
                      placeholder="Notes..."
                    />
                  </div>

                  <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5">
                    <div className="text-sm font-extrabold text-gray-900">Pay to linguist (this step)</div>
                    <div className="mt-2 text-4xl font-extrabold">
                      {money(stepTotals[openStep.id] ?? openLines.reduce((s, l) => s + Number(l.qty) * Number(l.rate), 0))}
                    </div>
                  </div>
                </div>

                {/* RIGHT */}
                <div className="rounded-3xl border border-gray-200 bg-gray-50 p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-lg font-extrabold">Rates</div>
                    <div className="text-sm font-extrabold text-gray-600">{openLines.length} line(s)</div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      onClick={() => addRateLine(openStep.kind === "translation" ? "template_translation" : "template_proofread")}
                      className="rounded-2xl bg-gray-900 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-black"
                    >
                      + Add suggested line
                    </button>

                    <button
                      onClick={() => addRateLine("custom")}
                      className="rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-extrabold hover:bg-gray-50"
                    >
                      + Add custom line
                    </button>
                  </div>

                  <div className="mt-5 grid gap-3">
                    {linesLoading ? (
                      <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-6 text-sm font-semibold text-gray-600">
                        Loading lines…
                      </div>
                    ) : openLines.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-6 text-sm font-semibold text-gray-600">
                        No rate lines yet. Add one above.
                      </div>
                    ) : (
                      openLines.map((l) => {
                        const lineTotal = Number(l.qty) * Number(l.rate);
                        return (
                          <div key={l.id} className="rounded-3xl border border-gray-200 bg-white p-5">
                            <div className="flex items-start justify-between gap-3">
                              <div className="font-extrabold text-gray-900">{l.label}</div>
                              <button
                                onClick={() => deleteLine(l.id)}
                                className="rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-50"
                              >
                                Delete
                              </button>
                            </div>

                            <div className="mt-4 grid gap-3 md:grid-cols-4">
                              <div>
                                <div className="mb-1 text-xs font-extrabold text-gray-600">Qty</div>
                                <input
                                  className={inp}
                                  inputMode="decimal"
                                  value={String(l.qty)}
                                  onChange={(e) => {
                                    const v = e.target.value.replace(",", ".");
                                    const n = v.trim() === "" ? 0 : Number(v);
                                    if (!Number.isFinite(n)) return;
                                    patchLine(l.id, { qty: n });
                                  }}
                                />
                              </div>

                              <div>
                                <div className="mb-1 text-xs font-extrabold text-gray-600">Rate</div>
                                <input
                                  className={inp}
                                  inputMode="decimal"
                                  value={String(l.rate)}
                                  onChange={(e) => {
                                    const v = e.target.value.replace(",", ".");
                                    const n = v.trim() === "" ? 0 : Number(v);
                                    if (!Number.isFinite(n)) return;
                                    patchLine(l.id, { rate: n });
                                  }}
                                />
                              </div>

                              <div>
                                <div className="mb-1 text-xs font-extrabold text-gray-600">Unit</div>
                                <input
                                  className={inp}
                                  value={l.unit ?? ""}
                                  onChange={(e) => patchLine(l.id, { unit: e.target.value })}
                                  placeholder="words / hour"
                                />
                              </div>

                              <div>
                                <div className="mb-1 text-xs font-extrabold text-gray-600">Total</div>
                                <div className="rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-extrabold">
                                  {money(lineTotal)}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}

                    <div className="rounded-3xl border border-gray-200 bg-white p-5">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-extrabold text-gray-900">Step total</div>
                        <div className="text-3xl font-extrabold">
                          {money(openLines.reduce((s, l) => s + Number(l.qty) * Number(l.rate), 0))}
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={async () => {
                        await refreshStepTotals(project.id);
                        setOpenStep(null);
                        setOpenLines([]);
                      }}
                      className="w-full rounded-2xl bg-gray-900 px-6 py-3 text-sm font-extrabold text-white hover:bg-black"
                    >
                      Save & close
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ✅ Load totals on first mount */}
      <InitTotals projectId={project.id} refresh={refreshStepTotals} />
    </section>
  );
}

function InitTotals({ projectId, refresh }: { projectId: string; refresh: (id: string) => Promise<void> }) {
  React.useEffect(() => {
    refresh(projectId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
