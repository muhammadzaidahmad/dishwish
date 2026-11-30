import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, FlaskConical, Gauge, Network, RefreshCw, ShieldCheck, Target, TrendingUp, Trophy, Users } from 'lucide-react';
import { Bar, Card, ErrorNote, PageHeader, Spinner, StatCard } from '../../components/ui';
import { engineEvaluation, graphInsights, type EvalReport, type EvalRow, type GraphInsights } from '../../lib/adminApi';

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
const COLORS: Record<string, string> = {
  'Random order': '#a8a29e', 'Coverage only': '#fb923c', 'Graph only': '#f59e0b', 'Without TF-IDF': '#f472b6', 'Without graph': '#a78bfa', 'Full engine': '#e11d36',
};
const NOTES: Record<string, string> = {
  'Random order': 'Baseline: recipes that share an ingredient, in random order',
  'Coverage only': 'Only counts how many of the dish\'s ingredients you have',
  'Graph only': 'Only the NetworkX ingredient-pairing weights',
  'Without TF-IDF': 'Full engine with the TF-IDF similarity switched off',
  'Without graph': 'Full engine with the NetworkX pairing switched off; the graph still drives suggestions, swaps and explanations',
  'Full engine': 'The weights currently used for every cook',
};

export function MethodRow({ row, best }: { row: EvalRow; best: boolean }) {
  return (
    <li className={`rounded-2xl border p-3.5 ${best ? 'border-rose-200 bg-rose-50/70' : 'border-stone-100 bg-white'}`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{row.method}{best && <span className="badge badge-red ml-2 !text-[0.75rem]"><Trophy size={12} /> Best</span>}</p>
        <p className="text-sm text-stone-600">MRR <b className="text-stone-900">{row.mrr.toFixed(3)}</b></p>
      </div>
      <p className="mb-2 text-xs text-stone-500">{NOTES[row.method] ?? ''}</p>
      <div className="grid gap-1.5 sm:grid-cols-3">
        {(['hit@1', 'hit@3', 'hit@5'] as const).map((k) => (
          <div key={k}>
            <div className="mb-0.5 flex justify-between text-xs"><span>{k.replace('hit@', 'Top ')}</span><b>{pct(row[k])}</b></div>
            <Bar value={row[k]} max={1} color={COLORS[row.method] ?? '#e11d36'} label={`${row.method} ${k}`} />
          </div>
        ))}
      </div>
    </li>
  );
}

const GROUP_COLORS = ['#e11d48', '#0f766e', '#4338ca', '#b45309', '#7e22ce', '#047857', '#be185d', '#1d4ed8'];

/** NetworkX analysis of the ingredient graph: structure, hubs, bridges, communities and a pairing path. */
export function GraphInsightsCard() {
  const [data, setData] = useState<GraphInsights | null>(null);
  const [error, setError] = useState('');
  const [a, setA] = useState('Mutton');
  const [b, setB] = useState('Lemon');
  const [path, setPath] = useState<string[] | null | undefined>(undefined);
  useEffect(() => { graphInsights().then(setData, (e) => setError(e instanceof Error ? e.message : 'Could not load the graph analysis.')); }, []);
  const findPath = async () => {
    try { setPath((await graphInsights(a, b)).path ?? null); setError(''); } catch (e) { setError(e instanceof Error ? e.message : 'Unknown ingredient.'); }
  };
  return (
    <Card title="Ingredient graph analysis (NetworkX)" icon={Network}>
      {error && <p className="mb-2 text-sm text-crimson">{error}</p>}
      {!data ? (!error && <Spinner label="Analysing the ingredient graph" />) : (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Graph structure">
            {([['Ingredients linked', data.connected_ingredients], ['Links', data.edges], ['Density', data.density.toFixed(3)],
               ['Components', data.components], ['Groups found', data.communities.length], ['Modularity', data.modularity?.toFixed(2) ?? '—']] as const).map(([l, v]) => (
              <div key={l} className="rounded-xl border border-stone-200 bg-white p-2 text-center"><p className="text-lg font-bold text-stone-900">{v}</p><p className="text-xs text-stone-600">{l}</p></div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1.5 font-semibold">Hubs <span className="text-xs font-normal text-stone-600">(weighted degree: pairs with the most ingredients)</span></p>
              <ul className="space-y-1 text-sm">
                {data.hubs.map((h) => <li key={h.name} className="flex items-center gap-2"><span className="w-40 truncate">{h.name}</span>
                  <Bar value={h.strength} max={data.hubs[0].strength} color="#0f766e" label={`${h.name} strength`} /><b className="w-14 text-right">{h.links} links</b></li>)}
              </ul>
            </div>
            <div>
              <p className="mb-1.5 font-semibold">Bridges <span className="text-xs font-normal text-stone-600">(betweenness: connect different kinds of dishes)</span></p>
              <ul className="space-y-1 text-sm">
                {data.bridges.map((h) => <li key={h.name} className="flex items-center gap-2"><span className="w-40 truncate">{h.name}</span>
                  <Bar value={h.betweenness} max={data.bridges[0].betweenness || 1} color="#4338ca" label={`${h.name} betweenness`} /><b className="w-14 text-right">{h.betweenness.toFixed(2)}</b></li>)}
              </ul>
            </div>
          </div>
          <div>
            <p className="mb-1.5 font-semibold">Ingredient groups <span className="text-xs font-normal text-stone-600">(greedy modularity communities: used together in dishes)</span></p>
            <ul className="grid gap-2 md:grid-cols-2" aria-label="Ingredient groups">
              {data.communities.map((c, i) => (
                <li key={i} className="rounded-xl border p-2.5 text-sm" style={{ borderColor: GROUP_COLORS[i % GROUP_COLORS.length] }}>
                  <b style={{ color: GROUP_COLORS[i % GROUP_COLORS.length] }}>Group {i + 1} · {c.size} ingredients</b>
                  <p className="text-stone-700">{c.top.join(', ')}</p>
                </li>
              ))}
            </ul>
          </div>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void findPath(); }}>
            <label className="text-sm">From<input className="field mt-1 py-2 text-sm" value={a} onChange={(e) => setA(e.target.value)} aria-label="From ingredient" /></label>
            <label className="text-sm">To<input className="field mt-1 py-2 text-sm" value={b} onChange={(e) => setB(e.target.value)} aria-label="To ingredient" /></label>
            <button type="submit" className="btn-primary">Strongest pairing path</button>
            {path !== undefined && <p className="w-full text-sm text-stone-700">{path ? path.join(' → ') : 'These two ingredients are not connected in the graph.'}</p>}
          </form>
          <p className="text-xs text-stone-600">Read-only analysis of the {data.data_source} catalog graph; it does not change the ranking.</p>
        </div>
      )}
    </Card>
  );
}

export function AdminEvaluationPage() {
  const [report, setReport] = useState<EvalReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (fresh = false) => {
    setBusy(true); setError('');
    try { setReport(await engineEvaluation(fresh)); } catch (e) { setError(e instanceof Error ? e.message : 'Could not run the evaluation.'); }
    setBusy(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const full = report?.methods.find((m) => m.method === 'Full engine');
  const random = report?.methods.find((m) => m.method === 'Random order');

  return (
    <div className="space-y-4">
      <PageHeader title="Engine" accent="Evaluation" icon={FlaskConical} subtitle="How accurately the recommender finds the right recipe, compared with simpler methods."
        actions={<button type="button" className="btn-primary" onClick={() => void load(true)} disabled={busy}>
          <RefreshCw size={16} className={busy ? 'animate-spin' : ''} /> {busy ? 'Running…' : 'Run again'}</button>} />
      {error && <ErrorNote onRetry={() => void load()}>{error}</ErrorNote>}
      {!report && !error && <Spinner label="Running the offline evaluation (a few seconds)" />}
      {report && full && random && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard icon={Target} value={pct(full['hit@5'])} label="Original recipe in the top 5 (offline)" tone="red" note={`${full.trials} test cases`} />
            <StatCard icon={Gauge} value={full.mrr.toFixed(3)} label="Mean reciprocal rank (MRR)" tone="purple" note="1.0 = always first" />
            <StatCard icon={TrendingUp} value={report.lift_hit5_vs_random ? `${report.lift_hit5_vs_random}×` : '—'} label="Better than the random-order baseline (top 5)" tone="green" note={`Random: ${pct(random['hit@5'])}`} />
            <StatCard icon={ShieldCheck} value={report.safety.violations} label="Allergen violations (simulated profiles)" tone={report.safety.violations ? 'red' : 'green'}
              note={`${report.safety.profiles} allergy profiles · ${report.safety.recipes_checked} results checked`} />
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
            <Card title="Method comparison" icon={Trophy}>
              <ul className="space-y-2.5" aria-label="Accuracy of each method">
                {report.methods.map((row) => <MethodRow key={row.method} row={row} best={row.method === report.best} />)}
              </ul>
            </Card>
            <div className="space-y-4">
              <Card title="How the test works" icon={FlaskConical}>
                <ol className="list-decimal space-y-2 pl-5 text-[0.95rem] text-stone-700">
                  <li>For each of the {report.eligible_recipes ?? report.recipes} recipes with at least three main ingredients (of {report.recipes} published), keep its main ingredient and a random half of the other main ingredients.</li>
                  <li>Give only those ingredients to each method and rank all recipes.</li>
                  <li>Record where the real recipe lands. Repeated with {report.seeds.length} random seeds.</li>
                  <li><b>Top k</b> = share of tests with the real recipe in the first k results. <b>MRR</b> = average of 1 ÷ its position.</li>
                </ol>
              </Card>
              {report.personalization && (
                <Card title="Personalisation (simulated cooks)" icon={Users}>
                  <p className="mb-3 text-[0.95rem] text-stone-700">{report.personalization.users} simulated cooks with hidden preferences each cooked {report.personalization.history_per_user} recipes.
                    The model learned from those choices and then predicted their next favourite ({report.personalization.test_cases} new cases).</p>
                  {([['Global weights', report.personalization.hit1_global, '#a8a29e'], ['Learned personal weights', report.personalization.hit1_personal, '#e11d36']] as const).map(([label, v, c]) => (
                    <div key={label} className="mb-2"><div className="mb-0.5 flex justify-between text-sm"><span>{label}</span><b>{pct(v)} first-choice accuracy</b></div><Bar value={v} max={1} color={c} label={label} /></div>
                  ))}
                  <p className="mt-2 text-xs text-stone-500">Live setting: {report.personalization.enabled ? `on, strength ${report.personalization.strength}` : 'off'} (change it in Settings → Recommendation Engine).</p>
                </Card>
              )}
              <Card title="Safety test" icon={ShieldCheck} iconClass="text-green-600">
                <p className="flex items-start gap-2 text-[0.95rem] text-stone-700">
                  <CheckCircle2 size={20} className={`mt-0.5 shrink-0 ${report.safety.violations ? 'text-crimson' : 'text-green-600'}`} />
                  {report.safety.violations
                    ? `${report.safety.violations} returned recipes contained an excluded allergen. Check the ingredient allergen tags.`
                    : `Across ${report.safety.profiles} random allergy profiles, no returned recipe contained an excluded allergen.`}
                </p>
              </Card>
              <Card title="Weights evaluated" icon={Gauge}>
                <ul className="space-y-1.5 text-sm">
                  {Object.entries(report.weights).map(([k, w]) => (
                    <li key={k} className="flex items-center gap-2"><span className="w-28 capitalize">{k}</span><Bar value={w} max={1} label={`${k} weight`} /><b className="w-10 text-right">{w.toFixed(2)}</b></li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-stone-500">Data: {report.data_source} catalog · computed in {report.seconds}s. With more recipes the test becomes harder and more informative.</p>
              </Card>
            </div>
          </div>
        </>
      )}
      <GraphInsightsCard />
    </div>
  );
}
