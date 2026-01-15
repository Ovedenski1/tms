import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import ProjectsDashboard from "@/components/ProjectsDashboard";

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("profiles")
    .select("user_id,role,full_name")
    .eq("user_id", user.id)
    .single();

  if (!me) redirect("/login");
  if (me.role !== "pm") redirect("/dashboard");

  const { data: clients } = await supabase
    .from("clients")
    .select("id,name")
    .order("updated_at", { ascending: false });

  const { data: subclients } = await supabase
    .from("client_subclients")
    .select("id,client_id,name")
    .order("created_at", { ascending: true });

  const { data: contacts } = await supabase
    .from("client_contacts")
    .select("id,client_id,name,email,phone")
    .order("created_at", { ascending: true });

  const { data: rates } = await supabase
    .from("client_rates")
    .select("id,client_id,service,unit,rate,currency")
    .order("created_at", { ascending: true });

  const { data: pms } = await supabase
    .from("profiles")
    .select("user_id,role,full_name")
    .eq("role", "pm")
    .order("full_name", { ascending: true });

  const { data: projects } = await supabase
    .from("projects")
    .select(
      "id,project_no,name,client_id,subclient_id,contact_id,source_lang,target_lang,created_by,owner_id,qa_id,deadline,status,created_at"
    )
    .order("created_at", { ascending: false });

  // totals for dashboard
  const { data: totals } = await supabase.rpc("get_project_totals");

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      {/* ✅ FULL WIDTH like before */}
      <div className="w-full px-6 py-10 md:px-12">
        <ProjectsDashboard
  meUserId={me.user_id}
  clients={clients ?? []}
  subclients={subclients ?? []}
  contacts={contacts ?? []}
  pms={(pms ?? []) as any}
  rates={rates ?? []}
  initialProjects={(projects ?? []) as any}
  initialBudgets={(totals ?? []) as any}
/>

      </div>
    </main>
  );
}
