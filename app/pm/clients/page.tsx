import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import ClientsList from "@/components/clients/ClientsList";

export default async function ClientsPage() {
  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", userData.user.id)
    .single();

  if (profile?.role !== "pm") redirect("/dashboard");

  const { data: clients, error } = await supabase
    .from("clients")
    .select("id,name,updated_at,logo_path")
    .order("updated_at", { ascending: false });

  if (error) {
    return (
      <section className="min-h-screen w-full bg-gray-50 text-gray-900 px-6 py-8 md:px-12">
        <h1 className="text-5xl font-extrabold text-gray-900">Clients</h1>
        <pre className="mt-6 overflow-auto rounded-2xl border border-red-200 bg-red-50 p-4 text-sm">
          {JSON.stringify(error, null, 2)}
        </pre>
      </section>
    );
  }

  return (
    <section className="min-h-screen w-full bg-gray-50 text-gray-900 px-6 py-8 md:px-12">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-extrabold text-gray-900">Clients</h1>
          <p className="mt-2 text-base font-semibold text-gray-600">
            Add, search and open client profiles.
          </p>
        </div>

        <Link
          href="/pm/clients/new"
          className="rounded-2xl bg-gray-900 px-5 py-3 text-sm font-extrabold text-white hover:bg-black"
        >
          Add client
        </Link>
      </div>

      <div className="mt-8">
        <ClientsList clients={clients ?? []} />
      </div>
    </section>
  );
}
