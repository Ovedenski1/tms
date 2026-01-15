"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createSupabaseClient } from "@/lib/supabase/client";

type ClientRow = {
  id: string;
  name: string | null;
  updated_at: string | null;
  logo_path: string | null;
};

export default function ClientsList({ clients }: { clients: ClientRow[] }) {
  const supabase = useMemo(() => createSupabaseClient(), []);
  const [q, setQ] = useState("");

  // id -> signed url
  const [logoMap, setLogoMap] = useState<Record<string, string>>({});

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return clients;
    return clients.filter((c) => (c.name ?? "").toLowerCase().includes(needle));
  }, [clients, q]);

  useEffect(() => {
    let alive = true;

    async function run() {
      const need = visible.filter((c) => c.logo_path && !logoMap[c.id]);
      if (need.length === 0) return;

      const results = await Promise.all(
        need.map(async (c) => {
          const { data } = await supabase.storage
            .from("client-logos")
            .createSignedUrl(c.logo_path as string, 60 * 60);
          return [c.id, data?.signedUrl ?? ""] as const;
        })
      );

      if (!alive) return;

      setLogoMap((prev) => {
        const next = { ...prev };
        for (const [id, url] of results) {
          if (url) next[id] = url;
        }
        return next;
      });
    }

    run();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, supabase]);

  return (
    <section className="rounded-3xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-6 py-5">
        <div className="text-xs font-extrabold uppercase tracking-wider text-gray-500">
          Clients ({visible.length})
        </div>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search clients..."
          className="w-full max-w-[420px] rounded-2xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2"
        />
      </div>

      {visible.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="text-lg font-extrabold">No clients</div>
          <p className="mt-2 text-sm font-semibold text-gray-600">
            Click “Add client” to create one.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {visible.map((c) => (
            <Link
              key={c.id}
              href={`/pm/clients/${c.id}`}
              className="flex items-center justify-between gap-4 px-6 py-6 hover:bg-gray-50"
            >
              <div className="flex items-center gap-4">
                {/* Logo (no bubble, bigger) */}
                <div className="h-16 w-28 overflow-hidden">
                  {logoMap[c.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoMap[c.id]}
                      alt="logo"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="h-full w-full" />
                  )}
                </div>

                <div>
                  <div className="text-xl font-extrabold text-gray-900">
                    {c.name || "Unnamed client"}
                  </div>
                  <div className="mt-2 text-sm font-semibold text-gray-500">
                    Last updated:{" "}
                    {c.updated_at ? new Date(c.updated_at).toLocaleString() : "—"}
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
