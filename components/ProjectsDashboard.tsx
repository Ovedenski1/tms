"use client";

import React, { useMemo, useState } from "react";
import { LANGS, pairLabel } from "@/lib/data/languages";
import { useRouter } from "next/navigation";

type Status =
  | "All"
  | "Waiting"
  | "Overdue"
  | "Ongoing"
  | "QA Ready"
  | "PM Ready"
  | "Paused"
  | "My Projects";

type ProjectStatus = "Waiting" | "Overdue" | "Ongoing" | "QA Ready" | "PM Ready" | "Paused";
const PROJECT_STATUSES: ProjectStatus[] = ["Waiting", "Overdue", "Ongoing", "QA Ready", "PM Ready", "Paused"];

type DbProject = {
  id: string;
  project_no: string;
  name: string;
  client_id: string;
  subclient_id: string | null;
  contact_id: string | null;

  // ✅ language pair stored in projects table
  source_lang: string;
  target_lang: string;

  created_by: string;
  owner_id: string;
  qa_id: string | null;

  deadline: string | null; // timestamptz
  status: string;

  created_at: string;
};

type Client = { id: string; name: string | null };
type Subclient = { id: string; client_id: string; name: string };
type Contact = { id: string; client_id: string; name: string; email: string | null; phone: string | null };
type Pm = { user_id: string; role: "pm"; full_name: string | null };
type ClientRate = {
  id: string;
  client_id: string;
  service: string;
  unit: string;
  rate: number | null;
  currency: string; // this is on client_rates, not on budget items
};

type BudgetItem = {
  id: string;
  project_id: string;
  service: string;
  unit: string;
  qty: number;
  rate: number;
  sort: number;
};

const TABS: Status[] = ["All", "Waiting", "Overdue", "Ongoing", "QA Ready", "PM Ready", "Paused", "My Projects"];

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

export default function ProjectsDashboard({
  meUserId,
  clients,
  subclients,
  contacts,
  pms,
  rates,
  initialProjects,
  initialBudgets, // ✅ (optional) if you already pass dashboard totals; can be []
}: {
  meUserId: string;
  clients: Client[];
  subclients: Subclient[];
  contacts: Contact[];
  pms: Pm[];
  rates: ClientRate[];
  initialProjects: DbProject[];

  // Optional: precomputed totals from server (recommended).
  // shape: { project_id: string, total: number }
  initialBudgets?: { project_id: string; total: number }[];
}) {
  const router = useRouter(); // ✅ FIX: hook must be at top-level of component

  const [active, setActive] = useState<Status>("All");
  const [q, setQ] = useState("");

  const [projects, setProjects] = useState<DbProject[]>(initialProjects);

  // ✅ dashboard totals (so budget shows instantly even before opening modal)
  const [budgetTotals, setBudgetTotals] = useState<Map<string, number>>(
    new Map((initialBudgets ?? []).map((x) => [x.project_id, x.total]))
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<DbProject | null>(null);

  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([]);

  const clientsById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const subById = useMemo(() => new Map(subclients.map((s) => [s.id, s])), [subclients]);
  const contactById = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);
  const pmById = useMemo(() => new Map(pms.map((p) => [p.user_id, p])), [pms]);

  const counts = useMemo(() => {
    const base: Record<Status, number> = {
      All: projects.length,
      Waiting: 0,
      Overdue: 0,
      Ongoing: 0,
      "QA Ready": 0,
      "PM Ready": 0,
      Paused: 0,
      "My Projects": 0,
    };

    for (const p of projects) {
      const st = p.status as ProjectStatus;
      if (base[st] !== undefined) base[st] += 1;
      if (p.owner_id === meUserId) base["My Projects"] += 1;
    }
    base.All = projects.length;
    return base;
  }, [projects, meUserId]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let filtered = projects;

    if (active !== "All") {
      if (active === "My Projects") filtered = filtered.filter((p) => p.owner_id === meUserId);
      else filtered = filtered.filter((p) => p.status === active);
    }

    if (needle) {
      filtered = filtered.filter((p) => {
        const clientName = clientsById.get(p.client_id)?.name ?? "";
        const ownerName = pmById.get(p.owner_id)?.full_name ?? "";
        const qaName = p.qa_id ? pmById.get(p.qa_id)?.full_name ?? "" : "";
        const blob = [
          p.project_no,
          p.name,
          clientName,
          pairLabel(p.source_lang, p.target_lang),
          p.deadline ?? "",
          ownerName,
          qaName,
          p.status,
        ]
          .join(" ")
          .toLowerCase();
        return blob.includes(needle);
      });
    }

    return filtered;
  }, [projects, active, q, meUserId, clientsById, pmById]);

  async function openProjectModal(project: DbProject) {
    setSelectedProject(project);
    setProjectOpen(true);

    setBudgetItems([]);
    setBudgetLoading(true);

    const res = await fetch(`/api/projects/${project.id}/budget-items`, { method: "GET" });
    const json = await res.json().catch(() => ({}));
    setBudgetLoading(false);

    if (!res.ok) {
      alert(json?.error ?? "Failed to load budget items");
      return;
    }

    const items: BudgetItem[] = json.items ?? [];
    setBudgetItems(items);

    // ✅ update dashboard total live
    const sum = items.reduce((acc, it) => acc + Number(it.qty) * Number(it.rate), 0);
    setBudgetTotals((prev) => {
      const m = new Map(prev);
      m.set(project.id, sum);
      return m;
    });
  }

  async function onCreatedProject(project: DbProject) {
    setProjects((prev) => [project, ...prev]);
    setCreateOpen(false);
    await openProjectModal(project);
  }

  const sumTotal = useMemo(() => {
    return budgetItems.reduce((acc, it) => acc + Number(it.qty) * Number(it.rate), 0);
  }, [budgetItems]);

  async function addBudgetLineFromRate(rateRow: ClientRate | null) {
    if (!selectedProject) return;

    const isProjectPrice = !rateRow;
    const payload = {
      service: isProjectPrice ? "project_price" : rateRow!.service,
      unit: isProjectPrice ? "" : rateRow!.unit,
      qty: 1,
      rate: isProjectPrice ? 0 : Number(rateRow!.rate ?? 0),
      sort: budgetItems.length,
    };

    const res = await fetch(`/api/projects/${selectedProject.id}/budget-items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) return alert(json?.error ?? "Failed to add line");

    const newItem: BudgetItem = json.item;
    const next = [...budgetItems, newItem];
    setBudgetItems(next);

    const sum = next.reduce((acc, it) => acc + Number(it.qty) * Number(it.rate), 0);
    setBudgetTotals((prev) => {
      const m = new Map(prev);
      m.set(selectedProject.id, sum);
      return m;
    });
  }

  async function patchBudgetItem(item_id: string, patch: Partial<BudgetItem>) {
    if (!selectedProject) return;

    // optimistic
    const optimistic = budgetItems.map((x) => (x.id === item_id ? ({ ...x, ...patch } as BudgetItem) : x));
    setBudgetItems(optimistic);

    const res = await fetch(`/api/projects/${selectedProject.id}/budget-items`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id, patch }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(json?.error ?? "Failed to save");
      return;
    }

    const updated = json.item as BudgetItem;
    const next = optimistic.map((x) => (x.id === item_id ? updated : x));
    setBudgetItems(next);

    const sum = next.reduce((acc, it) => acc + Number(it.qty) * Number(it.rate), 0);
    setBudgetTotals((prev) => {
      const m = new Map(prev);
      m.set(selectedProject.id, sum);
      return m;
    });
  }

  async function deleteBudgetItem(item_id: string) {
    if (!selectedProject) return;
    const ok = confirm("Delete this budget line?");
    if (!ok) return;

    const res = await fetch(`/api/projects/${selectedProject.id}/budget-items`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) return alert(json?.error ?? "Failed to delete");

    const next = budgetItems.filter((x) => x.id !== item_id);
    setBudgetItems(next);

    const sum = next.reduce((acc, it) => acc + Number(it.qty) * Number(it.rate), 0);
    setBudgetTotals((prev) => {
      const m = new Map(prev);
      m.set(selectedProject.id, sum);
      return m;
    });
  }

  async function patchProject(projectId: string, patch: Partial<DbProject>) {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patch }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) return alert(json?.error ?? "Failed to update project");

    const updated = json.project as DbProject;

    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setSelectedProject(updated);
  }

  return (
    <section className="w-full">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-extrabold text-gray-900">Dashboard</h1>
          <p className="mt-2 text-sm font-semibold text-gray-600">Projects overview and quick actions.</p>
        </div>

        <button
          onClick={() => setCreateOpen(true)}
          className="rounded-2xl bg-gray-900 px-6 py-3 text-sm font-extrabold text-white hover:bg-black"
        >
          Create new project
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const isActive = t === active;
            return (
              <button
                key={t}
                onClick={() => setActive(t)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-extrabold transition
                  ${isActive ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-900 hover:bg-gray-50"}`}
              >
                <span>{t}</span>
                <span
                  className={`inline-flex min-w-[28px] items-center justify-center rounded-full px-2 py-0.5 text-xs font-extrabold
                    ${isActive ? "bg-white/20 text-white" : "bg-gray-100 text-gray-700"}`}
                >
                  {counts[t]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="w-full max-w-[360px]">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search projects..."
            className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
          />
        </div>
      </div>

      {/* Table */}
      <div className="mt-6 overflow-x-auto rounded-3xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-200 bg-gray-50 min-w-[1400px]">
          <div className="grid items-center gap-3 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-gray-500 [grid-template-columns:repeat(10,minmax(0,1fr))]">
            <div className="pl-4">Project No</div>
            <div>Project Name</div>
            <div>Client</div>
            <div>Language pair</div>
            <div>Deadline</div>
            <div>Status</div>
            <div>Owner</div>
            <div>Working</div>
            <div>Subclient</div>
            <div className="pr-4 text-right">Budget</div>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="min-w-[1400px] px-6 py-10 text-center">
            <div className="text-xl font-extrabold text-gray-900">No projects for now</div>
            <p className="mt-2 text-sm font-semibold text-gray-600">
              Click <b>Create new project</b> to add your first one.
            </p>
          </div>
        ) : visible.length === 0 ? (
          <div className="min-w-[1400px] px-6 py-10 text-center">
            <div className="text-lg font-extrabold text-gray-900">No matches</div>
            <p className="mt-2 text-sm font-semibold text-gray-600">Try another status or search term.</p>
          </div>
        ) : (
          <div className="min-w-[1400px] divide-y divide-gray-100">
            {visible.map((p) => {
              const clientName = clientsById.get(p.client_id)?.name ?? "—";
              const ownerName = pmById.get(p.owner_id)?.full_name ?? "—";
              const workingName = p.qa_id ? pmById.get(p.qa_id)?.full_name ?? "—" : "—";
              const subName = p.subclient_id ? subById.get(p.subclient_id)?.name ?? "—" : "—";
              const budget = budgetTotals.get(p.id) ?? 0;

              return (
                <button
                  key={p.id}
                  onClick={() => openProjectModal(p)}
                  className="w-full text-left grid items-center gap-3 px-4 py-3 text-sm font-semibold text-gray-900 hover:bg-gray-50 [grid-template-columns:repeat(10,minmax(0,1fr))]"
                >
                  <div className="truncate pl-4 font-extrabold">{p.project_no}</div>
                  <div className="truncate font-extrabold">{p.name}</div>
                  <div className="truncate text-gray-700">{clientName}</div>
                  <div className="truncate text-gray-700">{pairLabel(p.source_lang, p.target_lang)}</div>
                  <div className="truncate text-gray-700">{p.deadline ? new Date(p.deadline).toLocaleString() : "—"}</div>
                  <div className="truncate text-gray-700">{p.status}</div>
                  <div className="truncate text-gray-700">{ownerName}</div>
                  <div className="truncate text-gray-700">{workingName}</div>
                  <div className="truncate text-gray-700">{subName}</div>
                  <div className="truncate pr-4 text-right font-extrabold">{budget > 0 ? money(budget) : "—"}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {createOpen && (
        <CreateProjectModal
          clients={clients}
          subclients={subclients}
          contacts={contacts}
          pms={pms}
          onClose={() => setCreateOpen(false)}
          onCreated={onCreatedProject}
        />
      )}

      {projectOpen && selectedProject && (
        <ProjectModal
          project={selectedProject}
          clientName={clientsById.get(selectedProject.client_id)?.name ?? "—"}
          subclientName={selectedProject.subclient_id ? subById.get(selectedProject.subclient_id)?.name ?? "—" : "—"}
          contact={selectedProject.contact_id ? contactById.get(selectedProject.contact_id) ?? null : null}
          createdByName={pmById.get(selectedProject.created_by)?.full_name ?? "—"}
          ownerName={pmById.get(selectedProject.owner_id)?.full_name ?? "—"}
          qaName={selectedProject.qa_id ? pmById.get(selectedProject.qa_id)?.full_name ?? "—" : "—"}
          pms={pms}
          ratesForClient={rates.filter((r) => r.client_id === selectedProject.client_id)}
          budgetItems={budgetItems}
          loading={budgetLoading}
          total={sumTotal}
          onClose={() => setProjectOpen(false)}
          onAddRateLine={addBudgetLineFromRate}
          onPatchItem={patchBudgetItem}
          onDeleteItem={deleteBudgetItem}
          onPatchProject={(patch) => patchProject(selectedProject.id, patch)}
        />
      )}
    </section>
  );
}

/* -------------------- MODALS -------------------- */

function ModalShell({
  title,
  subtitle,
  children,
  onClose,
  width = "max-w-6xl",
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onClose: () => void;
  width?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className={`w-full ${width} rounded-3xl bg-white shadow-2xl`}>
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 p-6">
          <div>
            <div className="text-2xl font-extrabold text-gray-900">{title}</div>
            {subtitle && <div className="mt-1 text-sm font-semibold text-gray-600">{subtitle}</div>}
          </div>

          <button
            onClick={onClose}
            className="rounded-2xl border border-gray-200 bg-white px-4 py-2 text-sm font-extrabold hover:bg-gray-50"
          >
            Close
          </button>
        </div>

        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

function CreateProjectModal({
  clients,
  subclients,
  contacts,
  pms,
  onClose,
  onCreated,
}: {
  clients: Client[];
  subclients: Subclient[];
  contacts: Contact[];
  pms: { user_id: string; full_name: string | null }[];
  onClose: () => void;
  onCreated: (p: DbProject) => void;
}) {
  const [clientId, setClientId] = useState<string>(clients[0]?.id ?? "");
  const [subId, setSubId] = useState<string>("");
  const [contactId, setContactId] = useState<string>("");

  // ✅ language pair in create modal
  const [sourceLang, setSourceLang] = useState<string>("en");
  const [targetLang, setTargetLang] = useState<string>("bg");

  const [createdBy, setCreatedBy] = useState<string>(pms[0]?.user_id ?? "");
  const [ownerId, setOwnerId] = useState<string>(pms[0]?.user_id ?? "");
  const [qaId, setQaId] = useState<string>("");

  const [status, setStatus] = useState<ProjectStatus>("Ongoing");
  const [deadlineLocal, setDeadlineLocal] = useState<string>("");

  const [saving, setSaving] = useState(false);

  const subsForClient = useMemo(() => subclients.filter((s) => s.client_id === clientId), [subclients, clientId]);
  const contactsForClient = useMemo(() => contacts.filter((c) => c.client_id === clientId), [contacts, clientId]);

  function onClientChange(v: string) {
    setClientId(v);
    setSubId("");
    setContactId("");
  }

  async function save() {
    if (!clientId) return alert("Choose client");
    if (!createdBy) return alert("Choose created by");
    if (!ownerId) return alert("Choose owner");
    if (!sourceLang || !targetLang || sourceLang === targetLang) return alert("Choose a valid language pair");

    setSaving(true);

    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: clientId,
        subclient_id: subId || null,
        contact_id: contactId || null,

        source_lang: sourceLang,
        target_lang: targetLang,

        created_by: createdBy,
        owner_id: ownerId,
        qa_id: qaId || null,

        status,
        deadline: deadlineLocal ? fromDatetimeLocal(deadlineLocal) : null,
      }),
    });

    const json = await res.json().catch(() => ({}));
    setSaving(false);

    if (!res.ok) return alert(json?.error ?? "Failed to create project");
    onCreated(json.project);
  }

  const selCls =
    "w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2";

  return (
    <ModalShell title="Create new project" subtitle="Choose client info on the left and PM info on the right." onClose={onClose} width="max-w-5xl">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-gray-200 bg-gray-50 p-6">
          <div className="text-lg font-extrabold">Client info</div>

          <div className="mt-4 space-y-3">
            <select className={selCls} value={clientId} onChange={(e) => onClientChange(e.target.value)}>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name ?? "Unnamed client"}
                </option>
              ))}
            </select>

            <select className={selCls} value={subId} onChange={(e) => setSubId(e.target.value)}>
              <option value="">Subclient (optional)</option>
              {subsForClient.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select className={selCls} value={contactId} onChange={(e) => setContactId(e.target.value)}>
              <option value="">Contact (optional)</option>
              {contactsForClient.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="grid gap-3 md:grid-cols-2">
              <select className={selCls} value={sourceLang} onChange={(e) => setSourceLang(e.target.value)}>
                {LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.label} ({l.code.toUpperCase()})
                  </option>
                ))}
              </select>

              <select className={selCls} value={targetLang} onChange={(e) => setTargetLang(e.target.value)}>
                {LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.label} ({l.code.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-gray-200 bg-gray-50 p-6">
          <div className="text-lg font-extrabold">PM info</div>

          <div className="mt-4 space-y-3">
            <select className={selCls} value={createdBy} onChange={(e) => setCreatedBy(e.target.value)}>
              <option value="">Created by</option>
              {pms.map((p) => (
                <option key={p.user_id} value={p.user_id}>
                  {p.full_name ?? p.user_id}
                </option>
              ))}
            </select>

            <select className={selCls} value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">Owner</option>
              {pms.map((p) => (
                <option key={p.user_id} value={p.user_id}>
                  {p.full_name ?? p.user_id}
                </option>
              ))}
            </select>

            <select className={selCls} value={qaId} onChange={(e) => setQaId(e.target.value)}>
              <option value="">QA (optional)</option>
              {pms.map((p) => (
                <option key={p.user_id} value={p.user_id}>
                  {p.full_name ?? p.user_id}
                </option>
              ))}
            </select>

            <select className={selCls} value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <input type="datetime-local" className={selCls} value={deadlineLocal} onChange={(e) => setDeadlineLocal(e.target.value)} />

            <button
              onClick={save}
              disabled={saving}
              className="w-full rounded-2xl bg-gray-900 px-6 py-3 text-sm font-extrabold text-white hover:bg-black disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

function ProjectModal({
  project,
  clientName,
  subclientName,
  contact,
  createdByName,
  ownerName,
  qaName,
  pms,
  ratesForClient,
  budgetItems,
  loading,
  total,
  onClose,
  onAddRateLine,
  onPatchItem,
  onDeleteItem,
  onPatchProject,
}: {
  project: DbProject;
  clientName: string;
  subclientName: string;
  contact: Contact | null;
  createdByName: string;
  ownerName: string;
  qaName: string;
  pms: Pm[];
  ratesForClient: ClientRate[];
  budgetItems: BudgetItem[];
  loading: boolean;
  total: number;
  onClose: () => void;
  onAddRateLine: (r: ClientRate | null) => void;
  onPatchItem: (id: string, patch: Partial<BudgetItem>) => void;
  onDeleteItem: (id: string) => void;
  onPatchProject: (patch: Partial<DbProject>) => void;
}) {
  const router = useRouter(); // ✅ FIX: router must be created inside this component (top level)

  const [selectedRateId, setSelectedRateId] = useState<string>("");

  // ✅ Project name editable
  const [projectName, setProjectName] = useState<string>(project.name ?? "");

  const [deadlineLocal, setDeadlineLocal] = useState<string>(toDatetimeLocal(project.deadline));
  const [status, setStatus] = useState<ProjectStatus>((project.status as ProjectStatus) || "Ongoing");
  const [qaId, setQaId] = useState<string>(project.qa_id ?? "");

  const selCls =
    "w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2";

  const rateMap = useMemo(() => new Map(ratesForClient.map((r) => [r.id, r])), [ratesForClient]);

  function saveProjectMeta() {
    onPatchProject({
      name: projectName?.trim() || project.name,
      status,
      qa_id: qaId || null,
      deadline: deadlineLocal ? fromDatetimeLocal(deadlineLocal) : null,
    });
  }

  return (
    <ModalShell
      title={`Project ${project.project_no}`}
      subtitle={`${clientName} • ${pairLabel(project.source_lang, project.target_lang)}`}
      onClose={onClose}
      width="max-w-6xl"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* LEFT */}
        <div className="rounded-3xl border border-gray-200 bg-gray-50 p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="text-lg font-extrabold">Project info</div>
            <button
              onClick={() => router.push(`/dashboard/projects/${project.id}/assign`)}
              className="rounded-2xl bg-gray-900 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-black"
            >
              Assign project
            </button>
          </div>

          <div className="mt-4 grid gap-3 text-sm font-semibold text-gray-800">
            <Row k="Client" v={clientName} />
            <Row k="Subclient" v={subclientName} />
            <Row k="Contact" v={contact ? `${contact.name} (${contact.email ?? "—"})` : "—"} />
            <Row k="Created by" v={createdByName} />
            <Row k="Owner" v={ownerName} />
            <Row k="QA" v={qaName} />
          </div>

          <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5">
            <div className="text-sm font-extrabold text-gray-900">Status / Deadline / QA</div>

            <div className="mt-3 grid gap-3">
              {/* ✅ EDITABLE PROJECT NAME */}
              <input
                className={selCls}
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Project name"
              />

              <select className={selCls} value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
                {PROJECT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <input
                type="datetime-local"
                className={selCls}
                value={deadlineLocal}
                onChange={(e) => setDeadlineLocal(e.target.value)}
              />

              <select className={selCls} value={qaId} onChange={(e) => setQaId(e.target.value)}>
                <option value="">QA (optional)</option>
                {pms.map((p) => (
                  <option key={p.user_id} value={p.user_id}>
                    {p.full_name ?? p.user_id}
                  </option>
                ))}
              </select>

              <button
                className="w-full rounded-2xl bg-gray-900 px-4 py-3 text-sm font-extrabold text-white hover:bg-black"
                onClick={saveProjectMeta}
              >
                Save project info
              </button>
            </div>
          </div>

          <div className="mt-6 rounded-2xl bg-white p-5 border border-gray-200">
            <div className="text-sm font-extrabold text-gray-900">Total budget</div>
            <div className="mt-2 text-4xl font-extrabold">{money(total)}</div>
          </div>
        </div>

        {/* RIGHT */}
        <div className="rounded-3xl border border-gray-200 bg-gray-50 p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="text-lg font-extrabold">Budget</div>
            <div className="text-sm font-bold text-gray-600">{budgetItems.length} line(s)</div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <select className={selCls} value={selectedRateId} onChange={(e) => setSelectedRateId(e.target.value)}>
              <option value="">Choose client rate…</option>
              {ratesForClient.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.service} ({r.unit}) — {r.rate ?? 0} {r.currency}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <button
                className="flex-1 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-extrabold hover:bg-gray-50"
                onClick={() => {
                  const r = selectedRateId ? rateMap.get(selectedRateId) ?? null : null;
                  if (!r) return alert("Pick a client rate first");
                  onAddRateLine(r);
                }}
              >
                Add rate line
              </button>

              <button
                className="flex-1 rounded-2xl bg-gray-900 px-4 py-3 text-sm font-extrabold text-white hover:bg-black"
                onClick={() => onAddRateLine(null)}
              >
                Add project price
              </button>
            </div>
          </div>

          <div className="mt-5">
            {loading ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-6 text-sm font-semibold text-gray-600">
                Loading budget…
              </div>
            ) : budgetItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-6 text-sm font-semibold text-gray-600">
                No budget yet. Add a line above (client rate or project price).
              </div>
            ) : (
              <div className="space-y-3">
                {budgetItems.map((it) => (
                  <BudgetLine key={it.id} item={it} onSave={(patch) => onPatchItem(it.id, patch)} onDelete={() => onDeleteItem(it.id)} />
                ))}

                <div className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-extrabold text-gray-900">Grand total</div>
                    <div className="text-2xl font-extrabold">{money(total)}</div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-gray-500">{k}</span>
      <span className="font-extrabold">{v}</span>
    </div>
  );
}

/**
 * ✅ Fixes lag: local string state, save on blur/Enter
 */
function BudgetLine({
  item,
  onSave,
  onDelete,
}: {
  item: BudgetItem;
  onSave: (patch: Partial<BudgetItem>) => void;
  onDelete: () => void;
}) {
  const selCls =
    "w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2";

  const [qtyStr, setQtyStr] = useState<string>(String(item.qty));
  const [rateStr, setRateStr] = useState<string>(String(item.rate));

  function parseNum(s: string) {
    if (!s.trim()) return 0;
    const normalized = s.replace(",", ".");
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }

  function commitQty() {
    onSave({ qty: parseNum(qtyStr) });
  }
  function commitRate() {
    onSave({ rate: parseNum(rateStr) });
  }

  const lineTotal = parseNum(qtyStr) * parseNum(rateStr);

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-extrabold text-gray-900">
          {item.service === "project_price" ? "Project price" : item.service}
          {item.unit ? <span className="text-gray-500"> • {item.unit}</span> : null}
        </div>

        <button
          onClick={onDelete}
          className="rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-50"
        >
          Delete
        </button>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-4">
        <div>
          <div className="text-xs font-extrabold text-gray-500">Qty</div>
          <input
            id={`qty-${item.id}`}
            className={selCls}
            inputMode="decimal"
            value={qtyStr}
            onChange={(e) => setQtyStr(e.target.value)}
            onBlur={commitQty}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
        </div>

        <div>
          <div className="text-xs font-extrabold text-gray-500">Rate</div>
          <input
            id={`rate-${item.id}`}
            className={selCls}
            inputMode="decimal"
            value={rateStr}
            onChange={(e) => setRateStr(e.target.value)}
            onBlur={commitRate}
            onKeyDown={(e) => {
              if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            }}
          />
        </div>

        <div className="md:col-span-2">
          <div className="text-xs font-extrabold text-gray-500">Line total</div>
          <div className="mt-2 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-extrabold">
            {money(lineTotal)}
          </div>
        </div>
      </div>
    </div>
  );
}
