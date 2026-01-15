import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function makeProjectNo() {
  const y = new Date().getFullYear();
  const n = Math.floor(10000 + Math.random() * 89999);
  return `P-${y}-${n}`;
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));

  const project_no = makeProjectNo();

  const payload = {
    project_no,
    name: project_no,

    client_id: body.client_id,
    subclient_id: body.subclient_id ?? null,
    contact_id: body.contact_id ?? null,

    source_lang: body.source_lang ?? "en",
    target_lang: body.target_lang ?? "bg",

    created_by: body.created_by,
    owner_id: body.owner_id,
    qa_id: body.qa_id ?? null,

    status: body.status ?? "Waiting",
    deadline: body.deadline ?? null,
  };

  const { data, error } = await supabase.from("projects").insert(payload).select("*").single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ project: data });
}
