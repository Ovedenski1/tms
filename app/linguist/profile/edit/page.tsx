import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import LinguistProfileEditor from "@/components/linguist/LinguistProfileEditor";

export default async function LinguistProfileEditPage() {
  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("user_id,role,first_name,middle_name,last_name,contact_email,email2,email3,phone,availability,avatar_url")
    .eq("user_id", user.id)
    .single();

  if (!profile || profile.role !== "linguist") redirect("/dashboard");

  const { data: rates } = await supabase
    .from("linguist_rates")
    .select("id,user_id,source_lang,target_lang,prf_hourly,mtpe_hourly,lso,context_matches,repetitions,match_100,match_95_99,match_85_94,match_75_84,match_50_74,no_match")
    .eq("user_id", user.id)
    .order("source_lang", { ascending: true })
    .order("target_lang", { ascending: true });

  let avatarSignedUrl: string | null = null;
  if (profile.avatar_url) {
    const { data } = await supabase.storage.from("avatars").createSignedUrl(profile.avatar_url, 60 * 60);
    avatarSignedUrl = data?.signedUrl ?? null;
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
        <LinguistProfileEditor
          initialProfile={profile}
          initialRates={rates ?? []}
          initialAvatarSignedUrl={avatarSignedUrl}
        />
      </div>
    </main>
  );
}
