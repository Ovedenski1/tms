import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import PmLinguistsList from "@/components/pm/PmLinguistsList";

function safePath(p: string | null | undefined) {
  const v = (p ?? "").trim();
  return v.length ? v : null;
}

export default async function PmLinguistsPage() {
  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login");

  const { data: me } = await supabase.from("profiles").select("role").eq("user_id", user.id).single();
  if (!me || me.role !== "pm") redirect("/dashboard");

  // Linguists
  const { data: linguists, error: linguistsErr } = await supabase
    .from("profiles")
    .select("user_id,role,full_name,first_name,middle_name,last_name,availability,avatar_url")
    .eq("role", "linguist")
    .order("full_name", { ascending: true });

  if (linguistsErr) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
          <h1 className="text-4xl font-extrabold">Linguists</h1>
          <p className="mt-3 text-rose-600 font-bold">{linguistsErr.message}</p>
        </div>
      </main>
    );
  }

  const ids = (linguists ?? []).map((l) => l.user_id);

  // Rates for those linguists
  const { data: rates } = await supabase
    .from("linguist_rates")
    .select("id,user_id,source_lang,target_lang,prf_hourly")
    .in("user_id", ids);

  // Signed avatar urls (best-effort)
  const withAvatars = await Promise.all(
    (linguists ?? []).map(async (l) => {
      const path = safePath(l.avatar_url);
      if (!path) return { ...l, avatarSignedUrl: null as string | null };

      const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60);
      return { ...l, avatarSignedUrl: data?.signedUrl ?? null };
    })
  );

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">Linguists</h1>
            <p className="mt-2 text-base text-gray-600 md:text-lg">
              Browse linguists and open their profiles.
            </p>
          </div>
        </div>

        <PmLinguistsList linguists={withAvatars} rates={rates ?? []} />
      </div>
    </main>
  );
}
