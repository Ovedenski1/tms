"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase/client";
import { LANGS, pairKey, pairLabel } from "@/lib/data/languages";

type Availability = "available" | "unavailable" | "busy";

type Profile = {
  user_id: string;
  role: "pm" | "linguist";
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  contact_email: string | null;
  email2: string | null;
  email3: string | null;
  phone: string | null;
  availability: Availability;
  avatar_url: string | null; // storage path
};

type RateRow = {
  id: string;
  user_id: string;
  source_lang: string;
  target_lang: string;

  prf_hourly: number | null;
  mtpe_hourly: number | null;
  lso: number | null;

  context_matches: number | null;
  repetitions: number | null;
  match_100: number | null;
  match_95_99: number | null;
  match_85_94: number | null;
  match_75_84: number | null;
  match_50_74: number | null;
  no_match: number | null;
};

const inputCls =
  "w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base text-gray-900 placeholder:text-gray-400 outline-none focus:border-gray-400 focus:ring-2 focus:ring-gray-200";

function initials(first?: string | null, last?: string | null) {
  const a = (first ?? "").trim()[0] ?? "";
  const b = (last ?? "").trim()[0] ?? "";
  const res = (a + b).toUpperCase();
  return res.length ? res : "U";
}

// allows typing 0,10 or 0.10
function numOrNull(raw: string) {
  const t = raw.trim();
  if (t === "") return null;
  const normalized = t.replace(",", ".");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

export default function LinguistProfileEditor({
  initialProfile,
  initialRates,
  initialAvatarSignedUrl,
}: {
  initialProfile: Profile;
  initialRates: RateRow[];
  initialAvatarSignedUrl: string | null;
}) {
  const router = useRouter();
  const supabase = createSupabaseClient();

  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [rates, setRates] = useState<RateRow[]>(initialRates);

  const [msg, setMsg] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingRates, setSavingRates] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    initialAvatarSignedUrl
  );

  const [fromLang, setFromLang] = useState("en");
  const [toLang, setToLang] = useState("bg");

  const pairs = useMemo(() => {
    return [...rates]
      .sort((a, b) =>
        pairKey(a.source_lang, a.target_lang).localeCompare(
          pairKey(b.source_lang, b.target_lang)
        )
      )
      .map((r) => ({
        id: r.id,
        key: pairKey(r.source_lang, r.target_lang),
        label: pairLabel(r.source_lang, r.target_lang),
      }));
  }, [rates]);

  const [selectedPairKey, setSelectedPairKey] = useState<string>(() => {
    const first = initialRates[0];
    return first ? pairKey(first.source_lang, first.target_lang) : "";
  });

  const selectedRate = useMemo(() => {
    if (!selectedPairKey) return null;
    return (
      rates.find((r) => pairKey(r.source_lang, r.target_lang) === selectedPairKey) ??
      null
    );
  }, [rates, selectedPairKey]);

  async function saveProfile() {
    setMsg(null);
    setSavingProfile(true);

    const { error } = await supabase
      .from("profiles")
      .update({
        first_name: profile.first_name,
        middle_name: profile.middle_name,
        last_name: profile.last_name,
        contact_email: profile.contact_email,
        email2: profile.email2,
        email3: profile.email3,
        phone: profile.phone,
        availability: profile.availability,
        avatar_url: profile.avatar_url,
      })
      .eq("user_id", profile.user_id);

    setSavingProfile(false);
    setMsg(error ? error.message : "Profile saved ✅");
  }

  async function onAvatarChange(file: File | null) {
    if (!file) return;

    setMsg(null);
    setUploadingAvatar(true);

    const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase();
    const path = `${profile.user_id}/avatar.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });

    if (uploadErr) {
      setUploadingAvatar(false);
      setMsg(uploadErr.message);
      return;
    }

    const { error: saveErr } = await supabase
      .from("profiles")
      .update({ avatar_url: path })
      .eq("user_id", profile.user_id);

    if (saveErr) {
      setUploadingAvatar(false);
      setMsg(saveErr.message);
      return;
    }

    const { data: signed } = await supabase.storage
      .from("avatars")
      .createSignedUrl(path, 60 * 60);

    setProfile((p) => ({ ...p, avatar_url: path }));
    setAvatarPreview(signed?.signedUrl ?? null);
    setUploadingAvatar(false);
    setMsg("Avatar saved ✅");
  }

  async function addLanguagePair() {
    setMsg(null);

    const s = fromLang.toLowerCase().trim();
    const t = toLang.toLowerCase().trim();

    if (!s || !t) return;
    if (s === t) return setMsg("From and To language cannot be the same.");

    const key = pairKey(s, t);
    const exists = rates.some((r) => pairKey(r.source_lang, r.target_lang) === key);
    if (exists) {
      setSelectedPairKey(key);
      return setMsg("This language pair already exists.");
    }

    setSavingRates(true);
    const { data, error } = await supabase
      .from("linguist_rates")
      .insert({ user_id: profile.user_id, source_lang: s, target_lang: t })
      .select("*")
      .single();

    setSavingRates(false);

    if (error) return setMsg(error.message);

    const newRow = data as RateRow;
    setRates((prev) => [...prev, newRow]);
    setSelectedPairKey(pairKey(newRow.source_lang, newRow.target_lang));
    setMsg("Language pair added ✅");
  }

  async function saveRates(patch: Partial<RateRow>) {
    if (!selectedRate) return;
    setMsg(null);
    setSavingRates(true);

    const { data, error } = await supabase
      .from("linguist_rates")
      .update(patch)
      .eq("id", selectedRate.id)
      .select("*")
      .single();

    setSavingRates(false);

    if (error) return setMsg(error.message);

    const updated = data as RateRow;
    setRates((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setMsg("Prices saved ✅");
  }

  async function deleteSelectedPair() {
    if (!selectedRate) return;

    const ok = confirm(
      `Delete price list for ${pairLabel(selectedRate.source_lang, selectedRate.target_lang)}?`
    );
    if (!ok) return;

    setMsg(null);
    setSavingRates(true);

    const res = await fetch(`/api/linguist/rates/${selectedRate.id}`, {
      method: "DELETE",
    });
    const json = await res.json().catch(() => ({}));

    setSavingRates(false);

    if (!res.ok) {
      setMsg(json?.error ?? `Failed to delete (status ${res.status})`);
      return;
    }

    const remaining = rates.filter((r) => r.id !== selectedRate.id);
    setRates(remaining);

    const first = remaining[0];
    setSelectedPairKey(first ? pairKey(first.source_lang, first.target_lang) : "");
    setMsg("Price list deleted ✅");
  }

  return (
    <div className="text-gray-900">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">
            Edit Profile
          </h1>
          <p className="mt-2 text-base text-gray-600 md:text-lg">
            Update your info and manage language pair price lists.
          </p>
        </div>

        <button
          onClick={() => router.push("/linguist/profile")}
          className="rounded-2xl border border-gray-200 bg-white px-6 py-3 text-base font-bold shadow-sm hover:bg-gray-50"
        >
          Back to Profile
        </button>
      </div>

      {/* PROFILE CARD */}
      <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold md:text-3xl">Profile</h2>
            <p className="mt-2 text-base text-gray-600">
              Your basic info + availability.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6">
          {/* Avatar */}
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="relative h-24 w-24 overflow-hidden rounded-3xl border border-gray-200 bg-gray-100 shadow-sm">
              {avatarPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarPreview}
                  alt="avatar"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-extrabold text-gray-700">
                  {initials(profile.first_name, profile.last_name)}
                </div>
              )}
            </div>

            <div className="flex-1">
              <div className="text-base font-extrabold">Profile picture</div>
              <input
                type="file"
                accept="image/*"
                className="mt-2 block w-full cursor-pointer text-sm file:mr-4 file:rounded-2xl file:border-0 file:bg-gray-900 file:px-5 file:py-3 file:text-base file:font-extrabold file:text-white hover:file:bg-gray-800"
                onChange={(e) => onAvatarChange(e.target.files?.[0] ?? null)}
              />
              <p className="mt-1 text-sm text-gray-500">
                {uploadingAvatar ? "Uploading..." : "PNG/JPG. Upload saves automatically."}
              </p>
            </div>
          </div>

          {/* Fields */}
          <div className="grid gap-4 md:grid-cols-3">
            <input
              className={inputCls}
              placeholder="Name"
              value={profile.first_name ?? ""}
              onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
            />
            <input
              className={inputCls}
              placeholder="Second name (middle)"
              value={profile.middle_name ?? ""}
              onChange={(e) => setProfile({ ...profile, middle_name: e.target.value })}
            />
            <input
              className={inputCls}
              placeholder="Surname"
              value={profile.last_name ?? ""}
              onChange={(e) => setProfile({ ...profile, last_name: e.target.value })}
            />
          </div>

          <input
            className={inputCls}
            placeholder="Email (main contact)"
            value={profile.contact_email ?? ""}
            onChange={(e) => setProfile({ ...profile, contact_email: e.target.value })}
          />

          <div className="grid gap-4 md:grid-cols-2">
            <input
              className={inputCls}
              placeholder="Email 2 (optional)"
              value={profile.email2 ?? ""}
              onChange={(e) => setProfile({ ...profile, email2: e.target.value })}
            />
            <input
              className={inputCls}
              placeholder="Email 3 (optional)"
              value={profile.email3 ?? ""}
              onChange={(e) => setProfile({ ...profile, email3: e.target.value })}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <input
              className={inputCls}
              placeholder="Phone (optional)"
              value={profile.phone ?? ""}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            />
            <select
              className={inputCls}
              value={profile.availability}
              onChange={(e) =>
                setProfile({ ...profile, availability: e.target.value as Availability })
              }
            >
              <option value="available">available</option>
              <option value="unavailable">unavailable</option>
              <option value="busy">busy</option>
            </select>
          </div>

          <button
            onClick={saveProfile}
            disabled={savingProfile || uploadingAvatar}
            className="w-fit rounded-2xl bg-gray-900 px-6 py-3 text-base font-extrabold text-white shadow-sm hover:bg-gray-800 disabled:opacity-60"
          >
            {savingProfile ? "Saving..." : "Save Profile"}
          </button>
        </div>
      </section>

      {/* RATES CARD */}
      <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold md:text-3xl">
              Prices by language pair
            </h2>
            <p className="mt-2 text-base text-gray-600">
              Add a pair, then fill PRF/MTPE hourly and match categories. You can type{" "}
              <span className="font-bold text-gray-900">0,10</span> or{" "}
              <span className="font-bold text-gray-900">0.10</span>.
            </p>
          </div>

          <div className="rounded-2xl bg-gray-50 px-4 py-2 text-base font-bold text-gray-600">
            {rates.length} pair(s)
          </div>
        </div>

        {/* Add pair */}
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <select className={inputCls} value={fromLang} onChange={(e) => setFromLang(e.target.value)}>
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.flag} {l.label} ({l.code.toUpperCase()})
              </option>
            ))}
          </select>

          <select className={inputCls} value={toLang} onChange={(e) => setToLang(e.target.value)}>
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.flag} {l.label} ({l.code.toUpperCase()})
              </option>
            ))}
          </select>

          <button
            onClick={addLanguagePair}
            disabled={savingRates}
            className="rounded-2xl border border-gray-200 bg-white px-6 py-3 text-base font-extrabold shadow-sm hover:bg-gray-50 disabled:opacity-60"
          >
            Add language pair
          </button>
        </div>

        {/* Empty state */}
        {rates.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-6 text-base text-gray-700">
            No price lists yet. Add your first language pair above.
          </div>
        ) : (
          <>
            {/* Pair Tabs */}
            <div className="mt-6 flex flex-wrap gap-3">
              {pairs.map((p) => {
                const active = p.key === selectedPairKey;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPairKey(p.key)}
                    className={[
                      "rounded-2xl px-5 py-3 text-base font-extrabold shadow-sm transition",
                      active
                        ? "bg-gray-900 text-white"
                        : "border border-gray-200 bg-white text-gray-900 hover:bg-gray-50",
                    ].join(" ")}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div className="mt-6">
              {selectedRate ? (
                <RateEditor
                  rate={selectedRate}
                  saving={savingRates}
                  onSave={saveRates}
                  onDelete={deleteSelectedPair}
                />
              ) : (
                <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-6 text-base text-gray-700">
                  Select a language pair above.
                </div>
              )}
            </div>
          </>
        )}

        {msg && (
          <p
            className={`mt-6 rounded-2xl px-4 py-3 text-base font-bold ${
              msg.includes("✅")
                ? "bg-emerald-50 text-emerald-700"
                : "bg-rose-50 text-rose-700"
            }`}
          >
            {msg}
          </p>
        )}
      </section>
    </div>
  );
}

function RateEditor({
  rate,
  saving,
  onSave,
  onDelete,
}: {
  rate: RateRow;
  saving: boolean;
  onSave: (patch: Partial<RateRow>) => void;
  onDelete: () => void;
}) {
  const [local, setLocal] = useState(() => ({
    prf_hourly: rate.prf_hourly?.toString() ?? "",
    mtpe_hourly: rate.mtpe_hourly?.toString() ?? "",
    lso: rate.lso?.toString() ?? "",

    context_matches: rate.context_matches?.toString() ?? "",
    repetitions: rate.repetitions?.toString() ?? "",
    match_100: rate.match_100?.toString() ?? "",
    match_95_99: rate.match_95_99?.toString() ?? "",
    match_85_94: rate.match_85_94?.toString() ?? "",
    match_75_84: rate.match_75_84?.toString() ?? "",
    match_50_74: rate.match_50_74?.toString() ?? "",
    no_match: rate.no_match?.toString() ?? "",
  }));

  const patch: Partial<RateRow> = {
    prf_hourly: numOrNull(local.prf_hourly),
    mtpe_hourly: numOrNull(local.mtpe_hourly),
    lso: numOrNull(local.lso),

    context_matches: numOrNull(local.context_matches),
    repetitions: numOrNull(local.repetitions),
    match_100: numOrNull(local.match_100),
    match_95_99: numOrNull(local.match_95_99),
    match_85_94: numOrNull(local.match_85_94),
    match_75_84: numOrNull(local.match_75_84),
    match_50_74: numOrNull(local.match_50_74),
    no_match: numOrNull(local.no_match),
  };

  return (
    <div className="rounded-3xl border border-gray-100 bg-gray-50 p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xl font-extrabold text-gray-900">
          {pairLabel(rate.source_lang, rate.target_lang)}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={onDelete}
          className="rounded-2xl border border-rose-200 bg-white px-5 py-3 text-base font-extrabold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
        >
          Delete price list
        </button>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Field
          label="PRF hourly"
          value={local.prf_hourly}
          onChange={(v) => setLocal({ ...local, prf_hourly: v })}
        />
        <Field
          label="MTPE hourly"
          value={local.mtpe_hourly}
          onChange={(v) => setLocal({ ...local, mtpe_hourly: v })}
        />
        <Field
          label="LSO (optional)"
          value={local.lso}
          onChange={(v) => setLocal({ ...local, lso: v })}
        />
      </div>

      <div className="mt-8">
        <div className="text-lg font-extrabold text-gray-900">Match Category</div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Field label="Context Matches" value={local.context_matches} onChange={(v) => setLocal({ ...local, context_matches: v })} />
          <Field label="Repetitions" value={local.repetitions} onChange={(v) => setLocal({ ...local, repetitions: v })} />
          <Field label="100% Matches" value={local.match_100} onChange={(v) => setLocal({ ...local, match_100: v })} />
          <Field label="95% - 99% Matches" value={local.match_95_99} onChange={(v) => setLocal({ ...local, match_95_99: v })} />
          <Field label="85% - 94% Matches" value={local.match_85_94} onChange={(v) => setLocal({ ...local, match_85_94: v })} />
          <Field label="75% - 84% Matches" value={local.match_75_84} onChange={(v) => setLocal({ ...local, match_75_84: v })} />
          <Field label="50% - 74% Matches" value={local.match_50_74} onChange={(v) => setLocal({ ...local, match_50_74: v })} />
          <Field label="No Match" value={local.no_match} onChange={(v) => setLocal({ ...local, no_match: v })} />
        </div>
      </div>

      <button
        disabled={saving}
        onClick={() => onSave(patch)}
        className="mt-7 rounded-2xl bg-gray-900 px-6 py-3 text-base font-extrabold text-white shadow-sm hover:bg-gray-800 disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save Prices"}
      </button>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-extrabold text-gray-800">
        {label}
      </label>
      <input
        className={inputCls}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="—"
      />
    </div>
  );
}
