import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import PmProfileEditor from "@/components/pm/PmProfileEditor";

function safePath(p: string | null | undefined) {
  const v = (p ?? "").trim();
  return v.length ? v : null;
}

export default async function PmProfileEditPage() {
  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("user_id,role,full_name,title,contact_email,phone,birthday,avatar_url")
    .eq("user_id", user.id)
    .single();

  if (!profile) redirect("/dashboard");
  if (profile.role !== "pm") redirect("/dashboard");

  let avatarSignedUrl: string | null = null;
  const avatarPath = safePath(profile.avatar_url);
  if (avatarPath) {
    const { data } = await supabase.storage.from("avatars").createSignedUrl(avatarPath, 60 * 60);
    avatarSignedUrl = data?.signedUrl ?? null;
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="mx-auto max-w-6xl px-5 py-10 md:px-10 md:py-14">
        <PmProfileEditor initialProfile={profile} initialAvatarSignedUrl={avatarSignedUrl} />
      </div>
    </main>
  );
}
