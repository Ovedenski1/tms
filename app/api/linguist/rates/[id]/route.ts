import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function DELETE(
  _req: Request,
  context: { params: { id: string } | Promise<{ id: string }> }
) {
  // ✅ Next 15 can pass params as a Promise
  const params = await Promise.resolve(context.params as any);
  const id = params?.id as string | undefined;

  if (!id) {
    return NextResponse.json({ error: "Missing rate id" }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = userData.user.id;

  const { error } = await supabase
    .from("linguist_rates")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
