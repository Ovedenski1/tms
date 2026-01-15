"use client";

import { useMemo, useState } from "react";
import { pairLabel } from "@/lib/data/languages";

type Rate = {
  id: string;
  source_lang: string;
  target_lang: string;

  prf_hourly: number | null;
  mtpe_hourly: number | null;
  lso: number | null;

  context_matches: number | null;
  repetitions: number | null;
  match_100: number | null;
  match_95_99: number | null;
  match_85_94: number | null;
  match_75_84: number | null;
  match_50_74: number | null;
  no_match: number | null;
};

function v(x: number | null | undefined) {
  if (x === null || x === undefined) return "—";
  return `${x}`;
}

function Card({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5">
      <div className="text-sm font-bold text-gray-500">{title}</div>
      <div className="mt-1 text-xl font-extrabold text-gray-900">{value}</div>
    </div>
  );
}

export default function LinguistPricesSection({ rates }: { rates: Rate[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(rates[0]?.id ?? null);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return rates.find((r) => r.id === selectedId) ?? null;
  }, [rates, selectedId]);

  return (
    <section className="mt-8 rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold md:text-3xl">Prices by language pair</h2>
          <p className="mt-2 text-base text-gray-600">
            Read-only here. Manage price lists in <span className="font-bold">Edit profile</span>.
          </p>
        </div>

        <div className="text-base font-bold text-gray-500">{rates.length} pair(s)</div>
      </div>

      {rates.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-6 text-base text-gray-700">
          No price lists yet. Click <span className="font-bold">Edit profile</span> to add your first language pair.
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-wrap gap-3">
            {rates.map((r) => {
              const active = r.id === selectedId;
              return (
                <button
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  className={[
                    "rounded-2xl px-5 py-3 text-base font-extrabold shadow-sm transition",
                    active
                      ? "bg-gray-900 text-white"
                      : "border border-gray-200 bg-white text-gray-900 hover:bg-gray-50",
                  ].join(" ")}
                >
                  {pairLabel(r.source_lang, r.target_lang)}
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="mt-6 rounded-3xl border border-gray-100 bg-gray-50 p-6">
              <div className="text-xl font-extrabold">{pairLabel(selected.source_lang, selected.target_lang)}</div>

              <div className="mt-6 grid gap-4 md:grid-cols-3">
                <Card title="PRF hourly" value={v(selected.prf_hourly)} />
                <Card title="MTPE hourly" value={v(selected.mtpe_hourly)} />
                <Card title="LSO" value={v(selected.lso)} />
              </div>

              <div className="mt-8">
                <div className="text-lg font-extrabold">Match Category</div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Card title="Context Matches" value={v(selected.context_matches)} />
                  <Card title="Repetitions" value={v(selected.repetitions)} />
                  <Card title="100% Matches" value={v(selected.match_100)} />
                  <Card title="95% - 99% Matches" value={v(selected.match_95_99)} />
                  <Card title="85% - 94% Matches" value={v(selected.match_85_94)} />
                  <Card title="75% - 84% Matches" value={v(selected.match_75_84)} />
                  <Card title="50% - 74% Matches" value={v(selected.match_50_74)} />
                  <Card title="No Match" value={v(selected.no_match)} />
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
