import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function NewClientPage() {
  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", userData.user.id)
    .single();

  if (profile?.role !== "pm") redirect("/dashboard");

  const { data, error } = await supabase
    .from("clients")
    .insert({ name: "New client" })
    .select("id")
    .single();

  if (error || !data?.id) {
    return (
      <section className="min-h-screen w-full bg-gray-50 text-gray-900 px-6 py-10 md:px-12">
        <div className="rounded-3xl border border-red-200 bg-red-50 p-8">
          <div className="text-2xl font-extrabold text-gray-900">Could not create client</div>
          <p className="mt-2 text-sm font-semibold text-gray-700">
            This is usually RLS / permissions.
          </p>
          <pre className="mt-6 overflow-auto rounded-2xl border border-red-200 bg-white p-4 text-xs">
            {JSON.stringify(error, null, 2)}
          </pre>
          <a
            href="/pm/clients"
            className="mt-6 inline-flex rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-extrabold text-gray-900 hover:bg-gray-50"
          >
            Back to Clients
          </a>
        </div>
      </section>
    );
  }

  redirect(`/pm/clients/${data.id}`);
}
