import { useState } from 'react';
import { Award, ArrowRight } from 'lucide-react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { Assessment, NavSection, StudentSkill } from '../lib/types.ts';
import { DOMAINS, SKILL_LEVEL_META, getDomainById } from '../lib/domains.ts';
import { cn, formatFirestoreTime } from '../lib/utils.ts';

interface SkillsViewProps {
  skills: StudentSkill[];
  assessments: Assessment[];
  onNavigate: (nav: NavSection) => void;
}

export function SkillsView({ skills, assessments, onNavigate }: SkillsViewProps) {
  const [filter, setFilter] = useState<'all' | 'have' | 'improve' | 'missing'>('all');

  const filtered = filter === 'all' ? skills : skills.filter((s) => s.status === filter);
  const completed = assessments.filter((a) => a.status === 'completed');

  const domainAgg = new Map<string, { sum: number; count: number }>();
  skills.forEach((s) => {
    const prev = domainAgg.get(s.domain) || { sum: 0, count: 0 };
    domainAgg.set(s.domain, { sum: prev.sum + s.bestScore, count: prev.count + 1 });
  });

  const radarData = DOMAINS.slice(0, 8).map((d) => {
    const found =
      domainAgg.get(d.shortName) ||
      domainAgg.get(d.name) ||
      domainAgg.get(d.id);
    return {
      domain: d.shortName,
      score: found ? Math.round(found.sum / found.count) : 0,
    };
  });

  const attemptHistory = [...completed]
    .reverse()
    .map((a, idx) => ({
      name: `#${idx + 1}`,
      mcq: a.mcqScore,
      coding: a.codingScore,
      overall: a.overallScore,
    }));

  const unassessedDomains = DOMAINS.filter(
    (d) =>
      !skills.some(
        (s) =>
          s.domain.toLowerCase().includes(d.shortName.toLowerCase()) ||
          s.domain.toLowerCase() === d.id
      )
  );

  return (
    <div className="space-y-6">
      {skills.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Award className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-xl font-semibold text-[#0F172A]">
            No verified skills recorded yet
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto mt-2">
            Every skill in your profile is populated from evaluated assessment attempts so your
            strengths and learning gaps remain evidence-based.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('assessment')}
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF]"
          >
            Take Your First Assessment
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Domain Comparison Radar
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 mb-4">
                Best verified score across core computer science domains
              </p>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#E2E8F0" />
                    <PolarAngleAxis dataKey="domain" tick={{ fontSize: 11, fill: '#475569' }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94A3B8' }} />
                    <Radar
                      name="Score %"
                      dataKey="score"
                      stroke="#1D4ED8"
                      fill="#1D4ED8"
                      fillOpacity={0.2}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                MCQ vs Coding Comparison
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 mb-4">
                Conceptual accuracy compared against implementation scores
              </p>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={attemptHistory} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="mcq" name="MCQ %" fill="#1D4ED8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="coding" name="Coding %" fill="#047857" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Skills Inventory Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Assessed Topic Breakdown
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'have', label: 'Strong' },
                    { id: 'improve', label: 'Developing' },
                    { id: 'missing', label: 'Needs Focus' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={cn(
                      'px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap',
                      filter === tab.id ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Skill / Topic</th>
                    <th className="py-3 px-4">Domain</th>
                    <th className="py-3 px-4 text-right">Latest</th>
                    <th className="py-3 px-4 text-right">Best</th>
                    <th className="py-3 px-4 text-right">Attempts</th>
                    <th className="py-3 px-6">Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((s) => {
                    const meta = SKILL_LEVEL_META[s.level];
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-6 font-medium text-[#0F172A]">{s.skillName}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {getDomainById(s.domain)?.shortName || s.domain}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{s.latestScore}%</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F172A]">{s.bestScore}%</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">{s.attempts}</td>
                        <td className="py-3 px-6">
                          <span className={cn('text-xs font-semibold', meta.textClass)}>
                            {meta.label}
                          </span>
                          <span className="text-[11px] text-slate-400 ml-2">
                            {formatFirestoreTime(s.updatedAt)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {unassessedDomains.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-3">
                <h3 className="font-display text-base font-semibold text-[#0F172A]">
                  Domains Yet to Be Assessed ({unassessedDomains.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('assessment')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                >
                  Assess now →
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {unassessedDomains.map((d) => d.shortName).join(' · ')}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
