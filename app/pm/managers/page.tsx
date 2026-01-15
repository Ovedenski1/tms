import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import PmManagersList from "@/components/pm/PmManagersList";

function safePath(p: string | null | undefined) {
  const v = (p ?? "").trim();
  return v.length ? v : null;
}

export default async function PmManagersPage() {
  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login");

  const { data: me } = await supabase.from("profiles").select("role").eq("user_id", user.id).single();
  if (!me || me.role !== "pm") redirect("/dashboard");

  const { data: pms, error } = await supabase
    .from("profiles")
    .select("user_id,role,full_name,title,contact_email,phone,birthday,avatar_url")
    .eq("role", "pm")
    .order("full_name", { ascending: true });

  if (error) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
        <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
          <h1 className="text-4xl font-extrabold">Managers</h1>
          <p className="mt-3 text-rose-600 font-bold">{error.message}</p>
        </div>
      </main>
    );
  }

  const withAvatars = await Promise.all(
    (pms ?? []).map(async (pm) => {
      const path = safePath(pm.avatar_url);
      if (!path) return { ...pm, avatarSignedUrl: null as string | null };

      const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60);
      return { ...pm, avatarSignedUrl: data?.signedUrl ?? null };
    })
  );

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white text-gray-900">
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">Managers</h1>
          <p className="mt-2 text-base text-gray-600 md:text-lg">Browse PMs and open their profiles.</p>
        </div>

        <div className="mt-8">
          <PmManagersList managers={withAvatars} />
        </div>
      </div>
    </main>
  );
}
