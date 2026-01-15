import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("project_budget_items")
    .select("id,project_id,service,unit,qty,rate,sort")
    .eq("project_id", id)
    .order("sort", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ items: data ?? [] });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));

  const payload = {
    project_id: id,
    service: String(body?.service ?? "project_price"),
    unit: String(body?.unit ?? ""),
    qty: Number(body?.qty ?? 1),
    rate: Number(body?.rate ?? 0),
    sort: Number(body?.sort ?? 0),
  };

  const { data, error } = await supabase
    .from("project_budget_items")
    .insert(payload)
    .select("id,project_id,service,unit,qty,rate,sort")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ item: data });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const item_id = String(body?.item_id ?? "");
  const patch = (body?.patch ?? {}) as Record<string, unknown>;

  if (!item_id) return NextResponse.json({ error: "Missing item_id" }, { status: 400 });

  const allowed = new Set(["qty", "rate", "service", "unit", "sort"]);
  const cleaned: Record<string, unknown> = {};
  for (const k of Object.keys(patch)) {
    if (!allowed.has(k)) continue;
    cleaned[k] = patch[k];
  }

  const { data, error } = await supabase
    .from("project_budget_items")
    .update(cleaned)
    .eq("id", item_id)
    .eq("project_id", id)
    .select("id,project_id,service,unit,qty,rate,sort")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ item: data });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const item_id = String(body?.item_id ?? "");
  if (!item_id) return NextResponse.json({ error: "Missing item_id" }, { status: 400 });

  const { error } = await supabase.from("project_budget_items").delete().eq("id", item_id).eq("project_id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
