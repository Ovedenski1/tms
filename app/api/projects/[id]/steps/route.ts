import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string }> };

function isUuid(v: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
}

export async function GET(_req: Request, ctx: Ctx) {
  const { id: projectId } = await ctx.params;
  if (!isUuid(projectId)) return NextResponse.json({ error: "Invalid project id" }, { status: 400 });

  const supabase = await createSupabaseServerClient();

  const { data: steps, error } = await supabase
    .from("project_steps")
    .select("id,project_id,kind,idx,title,pm_id,linguist_id,notes,deadline,created_at,updated_at")
    .eq("project_id", projectId)
    .order("kind", { ascending: true })
    .order("idx", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // totals per step
  const stepIds = (steps ?? []).map((s) => s.id);
  let totalsByStep: Record<string, number> = {};
  if (stepIds.length) {
    const { data: items } = await supabase
      .from("project_step_items")
      .select("step_id,qty,rate")
      .in("step_id", stepIds);

    totalsByStep = (items ?? []).reduce((acc: Record<string, number>, it: any) => {
      const k = it.step_id as string;
      const add = Number(it.qty ?? 0) * Number(it.rate ?? 0);
      acc[k] = (acc[k] ?? 0) + add;
      return acc;
    }, {});
  }

  return NextResponse.json({ steps: steps ?? [], totals_by_step: totalsByStep });
}

export async function POST(req: Request, ctx: Ctx) {
  const { id: projectId } = await ctx.params;
  if (!isUuid(projectId)) return NextResponse.json({ error: "Invalid project id" }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const body = await req.json().catch(() => ({}));

  const kind = body.kind as "translation" | "proofreading";
  if (kind !== "translation" && kind !== "proofreading") {
    return NextResponse.json({ error: "Invalid kind" }, { status: 400 });
  }

  // next idx for this kind
  const { data: last } = await supabase
    .from("project_steps")
    .select("idx")
    .eq("project_id", projectId)
    .eq("kind", kind)
    .order("idx", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextIdx = (last?.idx ?? 0) + 1;
  const title = `${kind === "translation" ? "Translation" : "Proofreading"} ${nextIdx}`;

  const { error: insErr } = await supabase.from("project_steps").insert({
    project_id: projectId,
    kind,
    idx: nextIdx,
    title,
  });

  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });

  // return fresh list + totals
  const { data: steps, error } = await supabase
    .from("project_steps")
    .select("id,project_id,kind,idx,title,pm_id,linguist_id,notes,deadline,created_at,updated_at")
    .eq("project_id", projectId)
    .order("kind", { ascending: true })
    .order("idx", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const stepIds = (steps ?? []).map((s) => s.id);
  let totalsByStep: Record<string, number> = {};
  if (stepIds.length) {
    const { data: items } = await supabase
      .from("project_step_items")
      .select("step_id,qty,rate")
      .in("step_id", stepIds);

    totalsByStep = (items ?? []).reduce((acc: Record<string, number>, it: any) => {
      const k = it.step_id as string;
      const add = Number(it.qty ?? 0) * Number(it.rate ?? 0);
      acc[k] = (acc[k] ?? 0) + add;
      return acc;
    }, {});
  }

  return NextResponse.json({ steps: steps ?? [], totals_by_step: totalsByStep });
}
