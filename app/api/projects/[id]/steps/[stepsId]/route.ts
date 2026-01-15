import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string; stepsId: string }> };

function isUuid(v: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { id: projectId, stepsId } = await ctx.params;

  if (!isUuid(projectId)) return NextResponse.json({ error: "Invalid project id" }, { status: 400 });
  if (!isUuid(stepsId)) return NextResponse.json({ error: "Invalid stepsId" }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const body = await req.json().catch(() => ({}));
  const patch = (body.patch ?? {}) as Record<string, any>;

  // Only allow known fields
  const allowed: Record<string, any> = {};
  if ("pm_id" in patch) allowed.pm_id = patch.pm_id || null;
  if ("linguist_id" in patch) allowed.linguist_id = patch.linguist_id || null;
  if ("notes" in patch) allowed.notes = patch.notes ?? null;
  if ("deadline" in patch) allowed.deadline = patch.deadline ?? null;

  const { data: step, error } = await supabase
    .from("project_steps")
    .update(allowed)
    .eq("id", stepsId)
    .eq("project_id", projectId)
    .select("id,project_id,kind,idx,title,pm_id,linguist_id,notes,deadline")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ step });
}
