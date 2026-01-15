import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function initials(first?: string | null, last?: string | null) {
  const a = (first ?? "").trim()[0] ?? "";
  const b = (last ?? "").trim()[0] ?? "";
  const res = (a + b).toUpperCase();
  return res.length ? res : "U";
}

function safePath(p: string | null | undefined) {
  const v = (p ?? "").trim();
  return v.length ? v : null;
}

function NavItem({
  label,
  href,
  enabled,
}: {
  label: string;
  href?: string;
  enabled?: boolean;
}) {
  if (!enabled || !href) {
    return (
      <span className="select-none rounded-xl px-3 py-2 text-sm font-extrabold text-gray-400">
        {label}
      </span>
    );
  }

  return (
    <Link
      href={href}
      className="rounded-xl px-3 py-2 text-sm font-extrabold text-gray-700 hover:bg-gray-100 hover:text-gray-900"
    >
      {label}
    </Link>
  );
}

export default async function Navbar() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;

  if (!user) {
    return (
      <header className="border-b border-gray-200 bg-white">
        <div className="flex w-full items-center justify-between px-6 py-4 md:px-12">
          <div className="text-lg font-extrabold text-gray-900">TMS</div>
          <Link
            href="/login"
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-extrabold text-gray-900 hover:bg-gray-50"
          >
            Login
          </Link>
        </div>
      </header>
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role,first_name,last_name,avatar_url")
    .eq("user_id", user.id)
    .single();

  const role = profile?.role ?? "linguist";
  const isPm = role === "pm";

  const profileHref = isPm ? "/pm/profile" : "/linguist/profile";

  // PM routes
  const clientsHref = "/pm/clients";
  const vendorsHref = "/pm/linguists";
  const managersHref = "/pm/managers"; // ✅ NEW

  // avatar signed url
  let avatarSignedUrl: string | null = null;
  const avatarPath = safePath(profile?.avatar_url);

  if (avatarPath) {
    const { data: signed } = await supabase.storage
      .from("avatars")
      .createSignedUrl(avatarPath, 60 * 60);
    avatarSignedUrl = signed?.signedUrl ?? null;
  }

  const initialsText = initials(profile?.first_name, profile?.last_name);

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="flex w-full items-center justify-between gap-4 px-6 py-4 md:px-12">
        {/* LEFT */}
        <Link href="/" className="text-lg font-extrabold text-gray-900">
          TMS
        </Link>

        {/* CENTER */}
        <nav className="hidden items-center gap-1 md:flex">
          <NavItem label="Clients" href={clientsHref} enabled={isPm} />
          <NavItem label="Vendors" href={vendorsHref} enabled={isPm} />
          <NavItem label="Managers" href={managersHref} enabled={isPm} /> {/* ✅ NEW */}
          <NavItem label="HR" enabled={false} />
          <NavItem label="Finance" enabled={false} />
          <NavItem label="Guides" enabled={false} />
        </nav>

        {/* RIGHT */}
        <div className="flex items-center gap-3">
          {/* Mobile: show PM links only if PM */}
          {isPm && (
            <div className="flex items-center gap-1 md:hidden">
              <NavItem label="Clients" href={clientsHref} enabled />
              <NavItem label="Vendors" href={vendorsHref} enabled />
              <NavItem label="Managers" href={managersHref} enabled /> {/* ✅ NEW */}
            </div>
          )}

          {/* Avatar */}
          <Link
            href={profileHref}
            className="relative h-9 w-9 overflow-hidden rounded-full border border-gray-200 bg-gray-100"
            title="My profile"
          >
            {avatarSignedUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarSignedUrl}
                alt="avatar"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs font-extrabold text-gray-800">
                {initialsText}
              </div>
            )}
          </Link>

          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
