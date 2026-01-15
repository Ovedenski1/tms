import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import AssignProjectPage from "@/components/AssignProjectPage";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function Page({ params }: Props) {
  const { id } = await params;

  const supabase = await createSupabaseServerClient();

  // auth
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login");

  // role guard (keep if you want only PMs)
  const { data: profile } = await supabase
    .from("profiles")
    .select("user_id,role,full_name")
    .eq("user_id", user.id)
    .single();

  if (!profile) redirect("/login");
  if (profile.role !== "pm") redirect("/dashboard");

  // project (include langs + owner_id)
  const { data: project } = await supabase
    .from("projects")
    .select("id,project_no,name,client_id,source_lang,target_lang,owner_id")
    .eq("id", id)
    .single();

  if (!project) redirect("/dashboard");

  // client name
  const { data: client } = await supabase
    .from("clients")
    .select("name")
    .eq("id", project.client_id)
    .single();

  const clientName = client?.name ?? "—";

  // PMs for dropdown
  const { data: pms } = await supabase
    .from("profiles")
    .select("user_id,full_name")
    .eq("role", "pm")
    .order("full_name", { ascending: true });

  // linguists for dropdown (adjust role value if your DB uses different naming)
  const { data: linguists } = await supabase
    .from("profiles")
    .select("user_id,full_name")
    .eq("role", "linguist")
    .order("full_name", { ascending: true });

  // initial steps + totals
  const { data: steps } = await supabase
    .from("project_steps")
    .select("id,project_id,kind,seq,title,pm_id,linguist_id,notes,deadline")
    .eq("project_id", project.id)
    .order("kind", { ascending: true })
    .order("seq", { ascending: true });

  // project budget total (from your existing totals table)
  const { data: budgetTotalRow } = await supabase
    .from("project_budget_totals")
    .select("total")
    .eq("project_id", project.id)
    .single();

  const projectBudgetTotal = Number(budgetTotalRow?.total ?? 0);

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      <div className="mx-auto max-w-7xl px-6 py-10 md:px-12">
        <AssignProjectPage
          me={{
            user_id: profile.user_id,
            full_name: profile.full_name ?? "—",
          }}
          project={{
            id: project.id,
            project_no: project.project_no,
            name: project.name,
            clientName,
            source_lang: project.source_lang,
            target_lang: project.target_lang,
            owner_id: project.owner_id,
          }}
          pms={(pms ?? []) as any}
          linguists={(linguists ?? []) as any}
          initialSteps={(steps ?? []) as any}
          projectBudgetTotal={projectBudgetTotal}
        />
      </div>
    </main>
  );
}
