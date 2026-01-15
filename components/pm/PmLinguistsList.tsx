"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LANGS, pairLabel } from "@/lib/data/languages";

type LinguistRow = {
  user_id: string;
  role: "linguist";
  full_name: string | null;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  availability: "available" | "unavailable" | "busy";
  avatarSignedUrl: string | null;
};

type RateMini = {
  id: string;
  user_id: string;
  source_lang: string;
  target_lang: string;
  prf_hourly: number | null;
};

function initials(name: string) {
  const n = name.trim();
  if (!n) return "U";
  const parts = n.split(/\s+/).filter(Boolean);
  const a = parts[0]?.[0] ?? "U";
  const b = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return (a + b).toUpperCase();
}

function displayName(l: LinguistRow) {
  if (l.full_name?.trim()) return l.full_name.trim();
  return [l.first_name, l.middle_name, l.last_name].filter(Boolean).join(" ") || "No name";
}

export default function PmLinguistsList({
  linguists,
  rates,
}: {
  linguists: LinguistRow[];
  rates: RateMini[];
}) {
  const [src, setSrc] = useState<string>("all");
  const [tgt, setTgt] = useState<string>("all");
  const [maxPrice, setMaxPrice] = useState<string>(""); // PRF hourly max
  const [sort, setSort] = useState<"name" | "price">("name");

  const ratesByUser = useMemo(() => {
    const m = new Map<string, RateMini[]>();
    for (const r of rates) {
      const arr = m.get(r.user_id) ?? [];
      arr.push(r);
      m.set(r.user_id, arr);
    }
    return m;
  }, [rates]);

  const filtered = useMemo(() => {
    const max = maxPrice.trim() === "" ? null : Number(maxPrice.replace(",", "."));
    const hasMax = max !== null && Number.isFinite(max);

    return linguists
      .map((l) => {
        const rs = ratesByUser.get(l.user_id) ?? [];
        const prices = rs.map((x) => x.prf_hourly).filter((x): x is number => typeof x === "number");
        const minPrice = prices.length ? Math.min(...prices) : null;
        const pairs = rs.map((x) => `${x.source_lang}-${x.target_lang}`);
        return { l, rs, minPrice, pairs };
      })
      .filter(({ rs, minPrice }) => {
        // language pair filter
        if (src !== "all" || tgt !== "all") {
          const ok = rs.some((r) => {
            const sOk = src === "all" ? true : r.source_lang === src;
            const tOk = tgt === "all" ? true : r.target_lang === tgt;
            return sOk && tOk;
          });
          if (!ok) return false;
        }

        // max price filter (min PRF hourly <= max)
        if (hasMax) {
          if (minPrice === null) return false;
          if (minPrice > (max as number)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sort === "name") {
          return displayName(a.l).localeCompare(displayName(b.l));
        }
        // sort by price
        const ap = a.minPrice ?? Number.POSITIVE_INFINITY;
        const bp = b.minPrice ?? Number.POSITIVE_INFINITY;
        if (ap !== bp) return ap - bp;
        return displayName(a.l).localeCompare(displayName(b.l));
      });
  }, [linguists, ratesByUser, src, tgt, maxPrice, sort]);

  return (
    <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold md:text-3xl">Directory</h2>
          <p className="mt-2 text-base text-gray-600">
            Filter by language pair, price, and sort.
          </p>
        </div>
        <div className="text-base font-bold text-gray-500">{filtered.length} result(s)</div>
      </div>

      {/* Filters */}
      <div className="mt-6 grid gap-4 md:grid-cols-4">
        <select
          className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base font-semibold"
          value={src}
          onChange={(e) => setSrc(e.target.value)}
        >
          <option value="all">All source languages</option>
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.flag} {l.label} ({l.code.toUpperCase()})
            </option>
          ))}
        </select>

        <select
          className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base font-semibold"
          value={tgt}
          onChange={(e) => setTgt(e.target.value)}
        >
          <option value="all">All target languages</option>
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.flag} {l.label} ({l.code.toUpperCase()})
            </option>
          ))}
        </select>

        <input
          className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base font-semibold"
          placeholder="Max PRF hourly (e.g. 30 or 0,10)"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
        />

        <select
          className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base font-semibold"
          value={sort}
          onChange={(e) => setSort(e.target.value as any)}
        >
          <option value="name">Sort: A → Z</option>
          <option value="price">Sort: cheapest first</option>
        </select>
      </div>

      {/* List */}
      <div className="mt-6 grid gap-4">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-6 text-base text-gray-700">
            No linguists match your filters.
          </div>
        ) : (
          filtered.map(({ l, rs, minPrice }) => {
            const name = displayName(l);
            const pairs = rs
              .slice()
              .sort((a, b) => pairLabel(a.source_lang, a.target_lang).localeCompare(pairLabel(b.source_lang, b.target_lang)))
              .slice(0, 4);

            return (
              <Link
                key={l.user_id}
                href={`/pm/linguists/${l.user_id}`}
                className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm transition hover:bg-gray-50"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-center gap-5">
                    <div className="relative h-16 w-16 overflow-hidden rounded-2xl border border-gray-200 bg-gray-100">
                      {l.avatarSignedUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={l.avatarSignedUrl} alt="avatar" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-lg font-extrabold text-gray-600">
                          {initials(name)}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="text-xl font-extrabold">{name}</div>
                      <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-sm font-bold text-gray-800">
                        <span
                          className={[
                            "h-2.5 w-2.5 rounded-full",
                            l.availability === "available"
                              ? "bg-emerald-500"
                              : l.availability === "busy"
                              ? "bg-amber-500"
                              : "bg-gray-400",
                          ].join(" ")}
                        />
                        {l.availability}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 md:items-end">
                    <div className="text-sm font-bold text-gray-500">Min PRF hourly</div>
                    <div className="text-xl font-extrabold">{minPrice === null ? "—" : String(minPrice)}</div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {pairs.length === 0 ? (
                    <span className="text-sm font-semibold text-gray-500">No price lists yet</span>
                  ) : (
                    pairs.map((p) => (
                      <span
                        key={p.id}
                        className="rounded-full border border-gray-200 bg-white px-3 py-1 text-sm font-bold text-gray-800"
                      >
                        {pairLabel(p.source_lang, p.target_lang)}
                      </span>
                    ))
                  )}
                  {rs.length > 4 && (
                    <span className="text-sm font-semibold text-gray-500">+{rs.length - 4} more</span>
                  )}
                </div>
              </Link>
            );
          })
        )}
      </div>
    </section>
  );
}
