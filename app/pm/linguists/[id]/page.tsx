// app/pm/linguists/[id]/page.tsx
import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import LinguistPricesSection from "@/components/linguist/LinguistPricesSection";

function initials(first?: string | null, last?: string | null) {
  const a = (first ?? "").trim()[0] ?? "";
  const b = (last ?? "").trim()[0] ?? "";
  const res = (a + b).toUpperCase();
  return res.length ? res : "U";
}

function safePath(p: string | null | undefined) {
  const v = (p ?? "").trim();
  return v.length > 0 ? v : null;
}

function InfoCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50 p-5">
      <div className="text-sm font-bold text-gray-500">{title}</div>
      <div className="mt-1 text-lg font-extrabold text-gray-900">{value}</div>
    </div>
  );
}

export default async function PmLinguistProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // ✅ IMPORTANT (Next can give params as Promise)
  const { id } = await params;

  const supabase = await createSupabaseServerClient();

  // auth
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  const user = userData.user;
  if (userErr || !user) redirect("/login");

  // must be PM (and show error instead of redirect loops)
  const { data: me, error: meErr } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .single();

  if (meErr) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
        <div className="mx-auto max-w-3xl px-5 py-12">
          <h1 className="text-3xl font-extrabold">Cannot open linguist</h1>
          <p className="mt-2 text-rose-600 font-bold">
            profiles select failed: {meErr.message}
          </p>
          <Link
            className="mt-6 inline-block font-bold underline"
            href="/pm/linguists"
          >
            Back
          </Link>
        </div>
      </main>
    );
  }

  if (!me || me.role !== "pm") redirect("/dashboard");

  // linguist profile by id
  const { data: profile, error: profErr } = await supabase
    .from("profiles")
    .select(
      "user_id,role,first_name,middle_name,last_name,contact_email,email2,email3,phone,availability,avatar_url"
    )
    .eq("user_id", id)
    .single();

  if (profErr || !profile) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
        <div className="mx-auto max-w-3xl px-5 py-12">
          <h1 className="text-3xl font-extrabold">Linguist not found</h1>
          <p className="mt-2 text-rose-600 font-bold">
            profiles lookup failed for user_id={id}
            {profErr ? ` — ${profErr.message}` : ""}
          </p>
          <Link
            className="mt-6 inline-block font-bold underline"
            href="/pm/linguists"
          >
            Back to directory
          </Link>
        </div>
      </main>
    );
  }

  if (profile.role !== "linguist") {
    return (
      <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
        <div className="mx-auto max-w-3xl px-5 py-12">
          <h1 className="text-3xl font-extrabold">This user is not a linguist</h1>
          <p className="mt-2 text-gray-700">
            user_id={id} has role: <b>{String(profile.role)}</b>
          </p>
          <Link
            className="mt-6 inline-block font-bold underline"
            href="/pm/linguists"
          >
            Back to directory
          </Link>
        </div>
      </main>
    );
  }

  const { data: rates, error: ratesErr } = await supabase
    .from("linguist_rates")
    .select(
      "id,source_lang,target_lang,prf_hourly,mtpe_hourly,lso,context_matches,repetitions,match_100,match_95_99,match_85_94,match_75_84,match_50_74,no_match"
    )
    .eq("user_id", id)
    .order("source_lang", { ascending: true })
    .order("target_lang", { ascending: true });

  const fullName =
    [profile.first_name, profile.middle_name, profile.last_name]
      .filter(Boolean)
      .join(" ") || "No name yet";

  const avatarPath = safePath(profile.avatar_url);
  let avatarSignedUrl: string | null = null;

  if (avatarPath) {
    const { data } = await supabase.storage
      .from("avatars")
      .createSignedUrl(avatarPath, 60 * 60);
    avatarSignedUrl = data?.signedUrl ?? null;
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">
              Linguist Profile
            </h1>
            <p className="mt-2 text-base text-gray-600 md:text-lg">
              Read-only view for PM.
            </p>
          </div>

          <Link
            href="/pm/linguists"
            className="rounded-2xl border border-gray-200 bg-white px-6 py-3 text-base font-bold shadow-sm hover:bg-gray-50"
          >
            Back to directory
          </Link>
        </div>

        {ratesErr && (
          <p className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-700 font-bold">
            Could not load rates: {ratesErr.message}
          </p>
        )}

        <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-6">
              <div className="relative h-24 w-24 overflow-hidden rounded-3xl border border-gray-200 bg-gray-100">
                {avatarSignedUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarSignedUrl}
                    alt="avatar"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl font-extrabold text-gray-600">
                    {initials(profile.first_name, profile.last_name)}
                  </div>
                )}
              </div>

              <div>
                <div className="text-2xl font-extrabold md:text-3xl">
                  {fullName}
                </div>

                <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-gray-100 px-4 py-2 text-sm font-bold text-gray-800">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  {profile.availability ?? "—"}
                </div>
              </div>
            </div>

            <div className="grid gap-4 text-base text-gray-800 md:grid-cols-2 lg:min-w-[560px]">
              <InfoCard title="Email" value={profile.contact_email ?? "—"} />
              <InfoCard title="Phone" value={profile.phone ?? "—"} />
              <InfoCard title="Email 2" value={profile.email2 ?? "—"} />
              <InfoCard title="Email 3" value={profile.email3 ?? "—"} />
            </div>
          </div>
        </section>

        <LinguistPricesSection rates={rates ?? []} />
      </div>
    </main>
  );
}
