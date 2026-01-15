"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type ManagerRow = {
  user_id: string;
  role: "pm";
  full_name: string | null;
  title: string | null;
  contact_email: string | null;
  phone: string | null;
  birthday: string | null;
  avatar_url: string | null;
  avatarSignedUrl: string | null;
};

function initials(name?: string | null) {
  const n = (name ?? "").trim();
  if (!n) return "U";
  const parts = n.split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "U";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (a + b).toUpperCase();
}

function fmtBirthday(d: string | null) {
  if (!d) return "—";
  const dt = new Date(`${d}T00:00:00`);
  return dt.toLocaleDateString();
}

export default function PmManagersList({ managers }: { managers: ManagerRow[] }) {
  const [q, setQ] = useState("");

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return managers;

    return managers.filter((m) => {
      const name = (m.full_name ?? "").toLowerCase();
      const title = (m.title ?? "").toLowerCase();
      const email = (m.contact_email ?? "").toLowerCase();
      return name.includes(needle) || title.includes(needle) || email.includes(needle);
    });
  }, [managers, q]);

  return (
    <section className="rounded-3xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-6 py-5">
        <div className="text-xs font-extrabold uppercase tracking-wider text-gray-500">
          Managers ({visible.length})
        </div>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search managers..."
          className="w-full max-w-[420px] rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
        />
      </div>

      {visible.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="text-lg font-extrabold">No managers</div>
          <p className="mt-2 text-sm font-semibold text-gray-600">Nothing matches your search.</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {visible.map((m) => (
            <Link
              key={m.user_id}
              href={`/pm/managers/${m.user_id}`}
              className="flex items-center justify-between gap-4 px-6 py-6 hover:bg-gray-50"
            >
              <div className="flex items-center gap-4">
                <div className="relative h-14 w-14 overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
                  {m.avatarSignedUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.avatarSignedUrl} alt="avatar" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-sm font-extrabold text-gray-700">
                      {initials(m.full_name)}
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="truncate text-xl font-extrabold text-gray-900">
                    {m.full_name?.trim() ? m.full_name : "Unnamed PM"}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-gray-600">
                    {m.title ?? "—"} · {m.contact_email ?? "—"} · {m.phone ?? "—"} · {fmtBirthday(m.birthday)}
                  </div>
                </div>
              </div>

              <div className="text-sm font-extrabold text-gray-600">Open</div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
