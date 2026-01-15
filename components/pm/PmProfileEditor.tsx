"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createSupabaseClient } from "@/lib/supabase/client";

type PmProfile = {
  user_id: string;
  role: "pm";
  full_name: string | null;
  title: string | null;
  contact_email: string | null;
  phone: string | null;
  birthday: string | null; // YYYY-MM-DD (date)
  avatar_url: string | null; // storage path
};

function initials(name?: string | null) {
  const n = (name ?? "").trim();
  if (!n) return "U";
  const parts = n.split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "U";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (a + b).toUpperCase();
}

const inp =
  "w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base text-gray-900 placeholder:text-gray-400 outline-none focus:border-gray-400";

export default function PmProfileEditor({
  initialProfile,
  initialAvatarSignedUrl,
}: {
  initialProfile: PmProfile;
  initialAvatarSignedUrl: string | null;
}) {
  const router = useRouter();
  const supabase = createSupabaseClient();

  const [profile, setProfile] = useState<PmProfile>(initialProfile);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(initialAvatarSignedUrl);

  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function saveProfile() {
    setMsg(null);
    setSaving(true);

    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: profile.full_name,
        title: profile.title,
        contact_email: profile.contact_email,
        phone: profile.phone,
        birthday: profile.birthday, // YYYY-MM-DD or null
        avatar_url: profile.avatar_url,
      })
      .eq("user_id", profile.user_id);

    setSaving(false);
    setMsg(error ? error.message : "Saved ✅");
  }

  async function onAvatarChange(file: File | null) {
    if (!file) return;

    setMsg(null);
    setUploading(true);

    const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase();
    const path = `${profile.user_id}/pm-avatar.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });

    if (uploadErr) {
      setUploading(false);
      setMsg(uploadErr.message);
      return;
    }

    const { error: saveErr } = await supabase
      .from("profiles")
      .update({ avatar_url: path })
      .eq("user_id", profile.user_id);

    if (saveErr) {
      setUploading(false);
      setMsg(saveErr.message);
      return;
    }

    const { data: signed } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60);

    setProfile((p) => ({ ...p, avatar_url: path }));
    setAvatarPreview(signed?.signedUrl ?? null);

    setUploading(false);
    setMsg("Photo saved ✅");
  }

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">Edit PM Profile</h1>
          <p className="mt-2 text-lg text-gray-600">Name, title, email, phone, birthday and photo.</p>
        </div>

        <button
          onClick={() => router.push("/pm/profile")}
          className="rounded-2xl border border-gray-200 bg-white px-6 py-3 text-base font-bold shadow-sm hover:bg-gray-50"
        >
          Back
        </button>
      </div>

      <section className="rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
        <h2 className="text-2xl font-extrabold">Profile</h2>
        <p className="mt-2 text-base text-gray-600">This is what other PMs see in “Managers”.</p>

        <div className="mt-6 grid gap-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="relative h-24 w-24 overflow-hidden rounded-3xl border border-gray-200 bg-gray-100">
              {avatarPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarPreview} alt="avatar" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-extrabold text-gray-600">
                  {initials(profile.full_name)}
                </div>
              )}
            </div>

            <div className="flex-1">
              <div className="text-base font-extrabold">Photo</div>
              <input
                type="file"
                accept="image/*"
                className="mt-2 block w-full cursor-pointer text-sm file:mr-4 file:rounded-2xl file:border-0 file:bg-gray-900 file:px-5 file:py-3 file:text-base file:font-extrabold file:text-white hover:file:bg-gray-800"
                onChange={(e) => onAvatarChange(e.target.files?.[0] ?? null)}
              />
              <p className="mt-1 text-sm text-gray-500">
                {uploading ? "Uploading..." : "PNG/JPG. Upload saves automatically."}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <input
              className={inp}
              placeholder="Full name"
              value={profile.full_name ?? ""}
              onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
            />
            <input
              className={inp}
              placeholder="Title (e.g. Project Manager)"
              value={profile.title ?? ""}
              onChange={(e) => setProfile({ ...profile, title: e.target.value })}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <input
              className={inp}
              placeholder="Email"
              value={profile.contact_email ?? ""}
              onChange={(e) => setProfile({ ...profile, contact_email: e.target.value })}
            />
            <input
              className={inp}
              placeholder="Phone"
              value={profile.phone ?? ""}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <input
              className={inp}
              type="date"
              value={profile.birthday ?? ""}
              onChange={(e) =>
                setProfile({ ...profile, birthday: e.target.value ? e.target.value : null })
              }
            />
            <div className="text-sm font-semibold text-gray-500 self-center">
              Birthday is optional.
            </div>
          </div>

          <button
            onClick={saveProfile}
            disabled={saving || uploading}
            className="w-fit rounded-2xl bg-gray-900 px-6 py-3 text-base font-extrabold text-white shadow-sm hover:bg-gray-800 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save"}
          </button>

          {msg && (
            <p className={`text-base font-bold ${msg.includes("✅") ? "text-emerald-600" : "text-rose-600"}`}>
              {msg}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
