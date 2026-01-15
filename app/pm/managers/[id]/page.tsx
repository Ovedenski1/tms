import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function initials(name?: string | null) {
  const n = (name ?? "").trim();
  if (!n) return "U";
  const parts = n.split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "U";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (a + b).toUpperCase();
}

function safePath(p: string | null | undefined) {
  const v = (p ?? "").trim();
  return v.length ? v : null;
}

function InfoCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-5">
      <div className="text-sm font-bold text-gray-500">{title}</div>
      <div className="mt-1 text-lg font-extrabold text-gray-900">{value}</div>
    </div>
  );
}

function fmtBirthday(d: string | null) {
  if (!d) return "—";
  const dt = new Date(`${d}T00:00:00`);
  return dt.toLocaleDateString();
}

export default async function PmManagerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (!me || me.role !== "pm") redirect("/dashboard");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("user_id,role,full_name,title,contact_email,phone,birthday,avatar_url")
    .eq("user_id", id)
    .single();

  if (error || !profile) redirect("/pm/managers");
  if (profile.role !== "pm") redirect("/pm/managers");

  let avatarSignedUrl: string | null = null;
  const avatarPath = safePath(profile.avatar_url);
  if (avatarPath) {
    const { data } = await supabase.storage.from("avatars").createSignedUrl(avatarPath, 60 * 60);
    avatarSignedUrl = data?.signedUrl ?? null;
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight md:text-6xl">Manager Profile</h1>
            <p className="mt-2 text-base text-gray-600 md:text-lg">Read-only view for PMs.</p>
          </div>

          <Link
            href="/pm/managers"
            className="rounded-2xl border border-gray-200 bg-white px-6 py-3 text-base font-bold shadow-sm hover:bg-gray-50"
          >
            Back to managers
          </Link>
        </div>

        <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-6">
              <div className="relative h-24 w-24 overflow-hidden rounded-3xl border border-gray-200 bg-gray-100">
                {avatarSignedUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarSignedUrl} alt="avatar" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl font-extrabold text-gray-600">
                    {initials(profile.full_name)}
                  </div>
                )}
              </div>

              <div>
                <div className="text-2xl font-extrabold md:text-3xl">
                  {profile.full_name?.trim() ? profile.full_name : "No name yet"}
                </div>
                <div className="mt-2 text-base font-semibold text-gray-600">
                  {profile.title ?? "—"}
                </div>
              </div>
            </div>

            <div className="grid gap-4 text-base text-gray-800 md:grid-cols-2 lg:min-w-[560px]">
              <InfoCard title="Email" value={profile.contact_email ?? "—"} />
              <InfoCard title="Phone" value={profile.phone ?? "—"} />
              <InfoCard title="Birthday" value={fmtBirthday(profile.birthday ?? null)} />
              <InfoCard title="Title" value={profile.title ?? "—"} />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
