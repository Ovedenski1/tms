import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string; stepsId: string }> };

function isUuid(v: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
}

async function computeStepTotal(supabase: any, stepId: string) {
  const { data } = await supabase
    .from("project_step_items")
    .select("qty,rate")
    .eq("step_id", stepId);

  return (data ?? []).reduce((sum: number, it: any) => sum + Number(it.qty ?? 0) * Number(it.rate ?? 0), 0);
}

export async function GET(_req: Request, ctx: Ctx) {
  const { stepsId } = await ctx.params;
  if (!isUuid(stepsId)) return NextResponse.json({ error: "Invalid stepsId" }, { status: 400 });

  const supabase = await createSupabaseServerClient();

  const { data: lines, error } = await supabase
    .from("project_step_items")
    .select("id,step_id,label,unit,qty,rate,sort")
    .eq("step_id", stepsId)
    .order("sort", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ lines: lines ?? [] });
}

export async function POST(req: Request, ctx: Ctx) {
  const { stepsId } = await ctx.params;
  if (!isUuid(stepsId)) return NextResponse.json({ error: "Invalid stepsId" }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const body = await req.json().catch(() => ({}));

  const kind = body.kind as "template_translation" | "template_proofread" | "custom";

  // Find step kind (translation / proofreading)
  const { data: step, error: stepErr } = await supabase
    .from("project_steps")
    .select("id,kind,linguist_id")
    .eq("id", stepsId)
    .single();

  if (stepErr) return NextResponse.json({ error: stepErr.message }, { status: 400 });

  // next sort
  const { data: last } = await supabase
    .from("project_step_items")
    .select("sort")
    .eq("step_id", stepsId)
    .order("sort", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSort = (last?.sort ?? -1) + 1;

  let label = "custom";
  let unit = "words";
  let qty = 0;
  let rate = 0;

  if (kind === "template_translation") label = "translation (50%)";
  if (kind === "template_proofread") label = "proofreading (hour)";
  if (kind === "custom") label = "custom";

  // OPTIONAL: try to preload rate from linguist_rates (if you want)
  // You can remove this block if your column names differ.
  if (step?.linguist_id) {
    const { data: lr } = await supabase
      .from("linguist_rates")
      .select("prf_hourly, mtpe_hourly")
      .eq("user_id", step.linguist_id)
      .limit(1)
      .maybeSingle();

    if (step.kind === "proofreading" && lr?.prf_hourly != null) rate = Number(lr.prf_hourly);
    if (step.kind === "translation" && lr?.mtpe_hourly != null) rate = Number(lr.mtpe_hourly);
  }

  const { error: insErr } = await supabase.from("project_step_items").insert({
    step_id: stepsId,
    label,
    unit,
    qty,
    rate,
    sort: nextSort,
  });

  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });

  const { data: lines, error } = await supabase
    .from("project_step_items")
    .select("id,step_id,label,unit,qty,rate,sort")
    .eq("step_id", stepsId)
    .order("sort", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const step_total = await computeStepTotal(supabase, stepsId);

  return NextResponse.json({ lines: lines ?? [], step_total });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { stepsId } = await ctx.params;
  if (!isUuid(stepsId)) return NextResponse.json({ error: "Invalid stepsId" }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const body = await req.json().catch(() => ({}));

  const lineId = body.line_id as string;
  const patch = (body.patch ?? {}) as Record<string, any>;

  if (!isUuid(lineId)) return NextResponse.json({ error: "Invalid line id" }, { status: 400 });

  const allowed: Record<string, any> = {};
  if ("label" in patch) allowed.label = patch.label;
  if ("unit" in patch) allowed.unit = patch.unit ?? "";
  if ("qty" in patch) allowed.qty = Number(patch.qty ?? 0);
  if ("rate" in patch) allowed.rate = Number(patch.rate ?? 0);

  const { error: upErr } = await supabase
    .from("project_step_items")
    .update(allowed)
    .eq("id", lineId)
    .eq("step_id", stepsId);

  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });

  const { data: lines, error } = await supabase
    .from("project_step_items")
    .select("id,step_id,label,unit,qty,rate,sort")
    .eq("step_id", stepsId)
    .order("sort", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const step_total = await computeStepTotal(supabase, stepsId);

  return NextResponse.json({ lines: lines ?? [], step_total });
}

export async function DELETE(req: Request, ctx: Ctx) {
  const { stepsId } = await ctx.params;
  if (!isUuid(stepsId)) return NextResponse.json({ error: "Invalid stepsId" }, { status: 400 });

  const supabase = await createSupabaseServerClient();
  const body = await req.json().catch(() => ({}));

  const lineId = body.line_id as string;
  if (!isUuid(lineId)) return NextResponse.json({ error: "Invalid line id" }, { status: 400 });

  const { error: delErr } = await supabase
    .from("project_step_items")
    .delete()
    .eq("id", lineId)
    .eq("step_id", stepsId);

  if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 });

  const { data: lines, error } = await supabase
    .from("project_step_items")
    .select("id,step_id,label,unit,qty,rate,sort")
    .eq("step_id", stepsId)
    .order("sort", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const step_total = await computeStepTotal(supabase, stepsId);

  return NextResponse.json({ lines: lines ?? [], step_total });
}
