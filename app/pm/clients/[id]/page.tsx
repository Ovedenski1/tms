import { createSupabaseServerClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import ClientEditor from "@/components/clients/ClientEditor";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ClientPage({ params }: Props) {
  const { id } = await params;

  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", userData.user.id)
    .single();

  if (profile?.role !== "pm") redirect("/dashboard");

  const { data: client } = await supabase
    .from("clients")
    .select("id,name,logo_path,email1,email2,email3,phone,note")
    .eq("id", id)
    .single();

  if (!client) redirect("/pm/clients");

  const { data: subclients } = await supabase
    .from("client_subclients")
    .select("id,name")
    .eq("client_id", id)
    .order("created_at", { ascending: true });

  const { data: contacts } = await supabase
    .from("client_contacts")
    .select("id,name,email,phone")
    .eq("client_id", id)
    .order("created_at", { ascending: true });

  const { data: rates } = await supabase
    .from("client_rates")
    .select("id,service,unit,rate,currency")
    .eq("client_id", id)
    .order("created_at", { ascending: true });

  return (
    <section className="min-h-screen w-full bg-gray-50 text-gray-900 px-6 py-8 md:px-12">
      <ClientEditor
        mode="edit"
        client={client}
        subclients={subclients ?? []}
        contacts={contacts ?? []}
        rates={rates ?? []}
      />
    </section>
  );
}
