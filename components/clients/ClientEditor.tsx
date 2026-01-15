"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase/client";

type Client = {
  id: string;
  name: string | null;
  logo_path: string | null;
  email1: string | null;
  email2: string | null;
  email3: string | null;
  phone: string | null;
  note: string | null;
};

type Subclient = { id: string; name: string };
type Contact = { id: string; name: string; email: string | null; phone: string | null };
type Rate = { id: string; service: string; unit: string; rate: number | null; currency: string };

export default function ClientEditor({
  mode,
  client,
  subclients = [],
  contacts = [],
  rates = [],
}: {
  mode: "create" | "edit";
  client?: Client;
  subclients?: Subclient[];
  contacts?: Contact[];
  rates?: Rate[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseClient(), []);

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [id, setId] = useState<string | null>(client?.id ?? null);

  const [name, setName] = useState(client?.name ?? "");
  const [email1, setEmail1] = useState(client?.email1 ?? "");
  const [email2, setEmail2] = useState(client?.email2 ?? "");
  const [email3, setEmail3] = useState(client?.email3 ?? "");
  const [phone, setPhone] = useState(client?.phone ?? "");
  const [note, setNote] = useState(client?.note ?? "");
  const [logoPath, setLogoPath] = useState<string | null>(client?.logo_path ?? null);

  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  // lists
  const [subList, setSubList] = useState<Subclient[]>(subclients);
  const [contactList, setContactList] = useState<Contact[]>(contacts);
  const [rateList, setRateList] = useState<Rate[]>(rates);

  // new items
  const [newSubName, setNewSubName] = useState("");

  const [newContactName, setNewContactName] = useState("");
  const [newContactEmail, setNewContactEmail] = useState("");
  const [newContactPhone, setNewContactPhone] = useState("");

  const [newRateService, setNewRateService] = useState("translation");
  const [newRateUnit, setNewRateUnit] = useState("word");
  const [newRateValue, setNewRateValue] = useState<string>("");
  const [newRateCurrency, setNewRateCurrency] = useState("EUR");

  // Dot-only sanitizer (converts commas to dots, allows only digits + one dot)
  function sanitizeRateInput(raw: string) {
    let v = raw.replace(/,/g, "."); // convert commas to dots
    v = v.replace(/[^\d.]/g, ""); // keep only digits + dot
    const firstDot = v.indexOf(".");
    if (firstDot !== -1) {
      v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, "");
    }
    return v;
  }

  // load logo via SIGNED URL (private bucket safe)
  useEffect(() => {
    let alive = true;

    async function run() {
      if (!logoPath) {
        setLogoUrl(null);
        return;
      }

      const { data, error } = await supabase.storage
        .from("client-logos")
        .createSignedUrl(logoPath, 60 * 60);

      if (!alive) return;

      if (error) {
        console.error("Signed logo url error:", error);
        setLogoUrl(null);
        return;
      }

      setLogoUrl(data?.signedUrl ?? null);
    }

    run();
    return () => {
      alive = false;
    };
  }, [logoPath, supabase]);

  async function createClientIfNeeded(): Promise<string | null> {
    if (id) return id;

    const n = name.trim();
    if (!n) {
      alert("Client name is required.");
      return null;
    }

    const { data, error } = await supabase
      .from("clients")
      .insert({
        name: n,
        email1: email1 || null,
        email2: email2 || null,
        email3: email3 || null,
        phone: phone || null,
        note: note || null,
        logo_path: logoPath,
      })
      .select("id")
      .single();

    if (error || !data?.id) {
      console.error(error);
      alert("Could not create client. Check RLS policies.");
      return null;
    }

    setId(data.id);
    return data.id;
  }

  async function onSave() {
    setSaving(true);
    try {
      const clientId = await createClientIfNeeded();
      if (!clientId) return;

      const n = name.trim();
      if (!n) {
        alert("Client name is required.");
        return;
      }

      const { error } = await supabase
        .from("clients")
        .update({
          name: n,
          email1: email1 || null,
          email2: email2 || null,
          email3: email3 || null,
          phone: phone || null,
          note: note || null,
          logo_path: logoPath,
        })
        .eq("id", clientId);

      if (error) {
        console.error(error);
        alert("Could not save client. Check RLS policies.");
        return;
      }

      // ✅ go back to list page after save
      router.push("/pm/clients");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function onUploadLogo(file: File) {
    const clientId = await createClientIfNeeded();
    if (!clientId) return;

    const ext = file.name.split(".").pop() || "png";
    const path = `${clientId}/logo.${ext}`;

    const { error } = await supabase.storage.from("client-logos").upload(path, file, {
      upsert: true,
      cacheControl: "3600",
    });

    if (error) {
      console.error(error);
      alert("Logo upload failed. Check storage bucket + policies.");
      return;
    }

    setLogoPath(path);
    await supabase.from("clients").update({ logo_path: path }).eq("id", clientId);
    router.refresh();
  }

  // ✅ DELETE CLIENT (and related rows + logo file)
  async function onDeleteClient() {
    if (!id) {
      alert("Client must be saved before it can be deleted.");
      return;
    }

    const ok = confirm(
      "Delete this client?\n\nThis will also delete its subclients, contacts, and rates. This cannot be undone."
    );
    if (!ok) return;

    setDeleting(true);
    try {
      const clientId = id;

      // delete children first (avoid FK issues if you have constraints)
      await supabase.from("client_subclients").delete().eq("client_id", clientId);
      await supabase.from("client_contacts").delete().eq("client_id", clientId);
      await supabase.from("client_rates").delete().eq("client_id", clientId);

      // delete logo file (best effort)
      if (logoPath) {
        await supabase.storage.from("client-logos").remove([logoPath]);
      }

      // delete client
      const { error } = await supabase.from("clients").delete().eq("id", clientId);
      if (error) {
        console.error(error);
        alert("Could not delete client. Check RLS policies.");
        return;
      }

      router.push("/pm/clients");
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  // Subclients
  async function addSubclient() {
    const clientId = await createClientIfNeeded();
    if (!clientId) return;

    const n = newSubName.trim();
    if (!n) return;

    const { data, error } = await supabase
      .from("client_subclients")
      .insert({ client_id: clientId, name: n })
      .select("id,name")
      .single();

    if (error || !data) return alert("Could not add subclient.");

    setSubList((s) => [...s, data]);
    setNewSubName("");
    router.refresh();
  }

  async function removeSubclient(subId: string) {
    const { error } = await supabase.from("client_subclients").delete().eq("id", subId);
    if (error) return alert("Could not delete subclient.");
    setSubList((s) => s.filter((x) => x.id !== subId));
    router.refresh();
  }

  // Contacts
  async function addContact() {
    const clientId = await createClientIfNeeded();
    if (!clientId) return;

    const n = newContactName.trim();
    if (!n) return;

    const { data, error } = await supabase
      .from("client_contacts")
      .insert({
        client_id: clientId,
        name: n,
        email: newContactEmail || null,
        phone: newContactPhone || null,
      })
      .select("id,name,email,phone")
      .single();

    if (error || !data) return alert("Could not add contact.");

    setContactList((s) => [...s, data]);
    setNewContactName("");
    setNewContactEmail("");
    setNewContactPhone("");
    router.refresh();
  }

  async function removeContact(contactId: string) {
    const { error } = await supabase.from("client_contacts").delete().eq("id", contactId);
    if (error) return alert("Could not delete contact.");
    setContactList((s) => s.filter((x) => x.id !== contactId));
    router.refresh();
  }

  // Rates
  async function addRate() {
    const clientId = await createClientIfNeeded();
    if (!clientId) return;

    const cleaned = sanitizeRateInput(newRateValue.trim());
    const rateNum = cleaned.length ? Number(cleaned) : null;

    if (cleaned.length && Number.isNaN(rateNum)) {
      alert("Rate must be a number (use dot like 0.01).");
      return;
    }

    const { data, error } = await supabase
      .from("client_rates")
      .insert({
        client_id: clientId,
        service: newRateService.trim() || "translation",
        unit: newRateUnit.trim() || "word",
        rate: rateNum,
        currency: newRateCurrency.trim() || "EUR",
      })
      .select("id,service,unit,rate,currency")
      .single();

    if (error || !data) return alert("Could not add rate.");

    setRateList((s) => [...s, data]);
    setNewRateValue("");
    router.refresh();
  }

  async function removeRate(rateId: string) {
    const { error } = await supabase.from("client_rates").delete().eq("id", rateId);
    if (error) return alert("Could not delete rate.");
    setRateList((s) => s.filter((x) => x.id !== rateId));
    router.refresh();
  }

  return (
    <div className="w-full">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-6xl font-extrabold text-gray-900">
            {name?.trim() ? name : mode === "create" ? "New Client" : "Client"}
          </h1>
          <p className="mt-2 text-base font-semibold text-gray-600">
            Edit client profile and related lists.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/pm/clients")}
            className="rounded-2xl border border-gray-200 bg-white px-5 py-3 text-sm font-extrabold text-gray-900 hover:bg-gray-50"
          >
            Back
          </button>

          {/* ✅ Delete (only if existing client) */}
          {id && (
            <button
              onClick={onDeleteClient}
              disabled={deleting || saving}
              className="rounded-2xl border border-red-200 bg-white px-5 py-3 text-sm font-extrabold text-red-700 hover:bg-red-50 disabled:opacity-60"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          )}

          <button
            onClick={onSave}
            disabled={saving || deleting}
            className="rounded-2xl bg-gray-900 px-5 py-3 text-sm font-extrabold text-white hover:bg-black disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>

      {/* Top cards */}
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        {/* Left */}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="text-sm font-extrabold text-gray-900">Logo</div>
          <div className="mt-4 flex items-center gap-4">
            <div className="h-20 w-20 overflow-hidden rounded-2xl border border-gray-200 bg-gray-50">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="logo" className="h-full w-full object-contain p-2" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs font-extrabold text-gray-500">
                  —
                </div>
              )}
            </div>

            <label className="cursor-pointer rounded-2xl border border-gray-200 bg-white px-4 py-2 text-sm font-extrabold text-gray-900 hover:bg-gray-50">
              Upload
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadLogo(f);
                }}
              />
            </label>
          </div>

          <div className="mt-6 text-sm font-extrabold text-gray-900">Client name</div>
          <input
            value={name ?? ""}
            onChange={(e) => setName(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            placeholder="Client name"
          />

          <div className="mt-6 text-sm font-extrabold text-gray-900">Phone</div>
          <input
            value={phone ?? ""}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            placeholder="+1..."
          />
        </div>

        {/* Emails */}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="text-sm font-extrabold text-gray-900">Emails</div>

          <input
            value={email1 ?? ""}
            onChange={(e) => setEmail1(e.target.value)}
            className="mt-4 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            placeholder="Email 1"
          />
          <input
            value={email2 ?? ""}
            onChange={(e) => setEmail2(e.target.value)}
            className="mt-3 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            placeholder="Email 2"
          />
          <input
            value={email3 ?? ""}
            onChange={(e) => setEmail3(e.target.value)}
            className="mt-3 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            placeholder="Email 3"
          />
        </div>

        {/* Notes */}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="text-sm font-extrabold text-gray-900">Notes</div>
          <textarea
            value={note ?? ""}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Notes, credentials, anything..."
            className="mt-4 h-64 w-full resize-none rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
          />
          <div className="mt-3 text-xs font-semibold text-gray-500">
            Tip: it will scroll automatically if it gets too big.
          </div>
        </div>
      </div>

      {/* Bottom split */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* Subclients */}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="text-xl font-extrabold text-gray-900">Subclients</div>
          <p className="mt-1 text-sm font-semibold text-gray-600">
            Add departments / sub-entities under this client.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <input
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Subclient name"
              className="w-full flex-1 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            />
            <button
              onClick={addSubclient}
              className="rounded-2xl bg-gray-900 px-5 py-3 text-sm font-extrabold text-white hover:bg-black"
            >
              Add
            </button>
          </div>

          <div className="mt-5 space-y-2">
            {subList.length === 0 ? (
              <div className="py-6 text-sm font-semibold text-gray-600">No subclients yet.</div>
            ) : (
              subList.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50 px-4 py-3"
                >
                  <div className="truncate text-sm font-extrabold text-gray-900">{s.name}</div>
                  <button
                    onClick={() => removeSubclient(s.id)}
                    className="rounded-xl px-3 py-2 text-xs font-extrabold text-gray-700 hover:bg-gray-200"
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Contacts */}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="text-xl font-extrabold text-gray-900">Contact persons</div>
          <p className="mt-1 text-sm font-semibold text-gray-600">
            Add people you’ll choose later in project creation.
          </p>

          <div className="mt-5 grid gap-3 md:grid-cols-3">
            <input
              value={newContactName}
              onChange={(e) => setNewContactName(e.target.value)}
              placeholder="Name"
              className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            />
            <input
              value={newContactEmail}
              onChange={(e) => setNewContactEmail(e.target.value)}
              placeholder="Email"
              className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            />
            <input
              value={newContactPhone}
              onChange={(e) => setNewContactPhone(e.target.value)}
              placeholder="Phone"
              className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
            />
          </div>

          <button
            onClick={addContact}
            className="mt-3 w-full rounded-2xl bg-gray-900 px-5 py-3 text-sm font-extrabold text-white hover:bg-black"
          >
            Add contact
          </button>

          <div className="mt-5 space-y-2">
            {contactList.length === 0 ? (
              <div className="py-6 text-sm font-semibold text-gray-600">No contacts yet.</div>
            ) : (
              contactList.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-extrabold text-gray-900">{c.name}</div>
                    <div className="mt-0.5 truncate text-xs font-semibold text-gray-600">
                      {c.email ?? "—"} · {c.phone ?? "—"}
                    </div>
                  </div>
                  <button
                    onClick={() => removeContact(c.id)}
                    className="rounded-xl px-3 py-2 text-xs font-extrabold text-gray-700 hover:bg-gray-200"
                  >
                    Remove
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Rates */}
      <div className="mt-8 rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="text-xl font-extrabold text-gray-900">Rates</div>
        <p className="mt-1 text-sm font-semibold text-gray-600">
          Optional. You may use these later for project budgeting.
        </p>

        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <input
            value={newRateService}
            onChange={(e) => setNewRateService(e.target.value)}
            placeholder="Service (translation)"
            className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
          />
          <input
            value={newRateUnit}
            onChange={(e) => setNewRateUnit(e.target.value)}
            placeholder="Unit (word/hour)"
            className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
          />
          <input
            value={newRateValue}
            onChange={(e) => setNewRateValue(sanitizeRateInput(e.target.value))}
            inputMode="decimal"
            placeholder="Rate (use dot: 0.01)"
            className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
          />
          <input
            value={newRateCurrency}
            onChange={(e) => setNewRateCurrency(e.target.value)}
            placeholder="Currency (EUR)"
            className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
          />
        </div>

        <button
          onClick={addRate}
          className="mt-3 w-full rounded-2xl bg-gray-900 px-5 py-3 text-sm font-extrabold text-white hover:bg-black"
        >
          Add rate
        </button>

        <div className="mt-5 space-y-2">
          {rateList.length === 0 ? (
            <div className="py-6 text-sm font-semibold text-gray-600">No rates yet.</div>
          ) : (
            rateList.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-2xl border border-gray-100 bg-gray-50 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-gray-900">
                    {r.service} · {r.unit}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-gray-600">
                    {r.rate ?? "—"} {r.currency}
                  </div>
                </div>
                <button
                  onClick={() => removeRate(r.id)}
                  className="rounded-xl px-3 py-2 text-xs font-extrabold text-gray-700 hover:bg-gray-200"
                >
                  Remove
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
