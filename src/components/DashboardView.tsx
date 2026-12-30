import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import type {
  Assessment,
  CalendarEvent,
  CareerAnalysis,
  LearningRoadmap,
  NavSection,
  RoadmapTask,
  StudentSkill,
  UserProfile,
} from '../lib/types.ts';
import { DOMAINS, SKILL_LEVEL_META, getDomainById } from '../lib/domains.ts';
import { formatFirestoreTime } from '../lib/utils.ts';

interface DashboardViewProps {
  profile: UserProfile;
  assessments: Assessment[];
  skills: StudentSkill[];
  careerAnalyses: CareerAnalysis[];
  roadmaps: LearningRoadmap[];
  roadmapTasks: RoadmapTask[];
  calendarEvents: CalendarEvent[];
  onNavigate: (nav: NavSection) => void;
  onViewAssessment: (assessment: Assessment) => void;
}

export function DashboardView({
  profile,
  assessments,
  skills,
  careerAnalyses,
  roadmaps,
  roadmapTasks,
  calendarEvents,
  onNavigate,
  onViewAssessment,
}: DashboardViewProps) {
  const completedAssessments = assessments.filter((a) => a.status === 'completed');
  const firstName = (profile.displayName || 'Student').split(/\s+/)[0];

  const assessedDomainCount = new Set(skills.map((s) => s.domain)).size;
  const remainingDomainCount = Math.max(0, DOMAINS.length - assessedDomainCount);

  const activeRoadmap = roadmaps[0];
  const completedTasksCount = roadmapTasks.filter((t) => t.completed).length;
  const pendingTasksCount = roadmapTasks.filter((t) => !t.completed).length;
  const roadmapPercent =
    roadmapTasks.length > 0 ? Math.round((completedTasksCount / roadmapTasks.length) * 100) : 0;

  const latestCareer = careerAnalyses[0];
  const readinessPercent = latestCareer ? latestCareer.readinessPercent : profile.careerReadiness || 0;

  const latestLevelMeta = SKILL_LEVEL_META[profile.overallLevel] || SKILL_LEVEL_META['Not Assessed'];

  // Score trend series (chronological)
  const scoreHistoryData = [...completedAssessments]
    .reverse()
    .map((a, idx) => ({
      attempt: `#${idx + 1}`,
      overall: a.overallScore,
      mcq: a.mcqScore,
      coding: a.codingScore,
      domain: a.domain,
    }));

  // Domain average skill mastery
  const domainMap = new Map<string, { total: number; count: number }>();
  skills.forEach((s) => {
    const prev = domainMap.get(s.domain) || { total: 0, count: 0 };
    domainMap.set(s.domain, { total: prev.total + s.bestScore, count: prev.count + 1 });
  });
  const domainChartData = Array.from(domainMap.entries()).map(([domain, agg]) => ({
    name: getDomainById(domain)?.shortName || domain.slice(0, 14),
    score: Math.round(agg.total / agg.count),
  }));

  const upcomingEvents = [...calendarEvents]
    .filter((e) => e.status === 'pending')
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.startTime.localeCompare(b.startTime))
    .slice(0, 5);

  const recentCompletedTasks = roadmapTasks.filter((t) => t.completed).slice(0, 4);
  const selectedDomainNames = (profile.selectedDomains || [])
    .map((id) => getDomainById(id)?.shortName || id)
    .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Welcome & Selected Career Domains */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">
            Welcome back, {firstName}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Target role: <span className="font-medium text-[#0F172A]">{profile.targetRole || 'Not set'}</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            Domains: <span className="text-slate-700">{selectedDomainNames.length ? selectedDomainNames.join(', ') : 'None selected yet'}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('career-gap')}
            className="px-4 py-2 text-sm font-medium border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Analyze Job Description
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assessment')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
          >
            New Assessment
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Overall Skill Level</p>
          <p className="font-display text-2xl font-bold text-[#0F172A] mt-2">
            {latestLevelMeta.label}
          </p>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {completedAssessments.length} completed attempt{completedAssessments.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Career Readiness</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-2">
            {readinessPercent}%
          </p>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2.5 overflow-hidden">
            <div
              className="h-full bg-[#1D4ED8] rounded-full transition-all"
              style={{ width: `${Math.min(100, readinessPercent)}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5 truncate">
            {latestCareer ? latestCareer.jobRole : 'Run a JD analysis to score'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Skills Coverage</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-2">
            {skills.length} assessed
          </p>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {assessedDomainCount} of {DOMAINS.length} domains · {remainingDomainCount} remaining
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Roadmap Progress</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-2">
            {roadmapPercent}%
          </p>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2.5 overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all"
              style={{ width: `${Math.min(100, roadmapPercent)}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {completedTasksCount} done · {pendingTasksCount} pending
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Assessment Score Trend
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Overall, MCQ, and coding scores across your completed attempts
              </p>
            </div>
            {scoreHistoryData.length >= 2 && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <TrendingUp className="w-3.5 h-3.5" />
                {scoreHistoryData[scoreHistoryData.length - 1].overall - scoreHistoryData[0].overall >= 0 ? '+' : ''}
                {scoreHistoryData[scoreHistoryData.length - 1].overall - scoreHistoryData[0].overall} pts
              </span>
            )}
          </div>

          {scoreHistoryData.length > 0 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={scoreHistoryData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overallGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="attempt" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area type="monotone" dataKey="overall" name="Overall %" stroke="#1D4ED8" strokeWidth={2.5} fill="url(#overallGrad)" />
                  <Area type="monotone" dataKey="mcq" name="MCQ %" stroke="#047857" strokeWidth={1.5} fill="none" />
                  <Area type="monotone" dataKey="coding" name="Coding %" stroke="#B45309" strokeWidth={1.5} fill="none" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[240px] flex flex-col items-center justify-center text-center px-6 bg-slate-50 rounded-lg border border-dashed border-slate-200">
              <ClipboardCheck className="w-7 h-7 text-slate-400 mb-2.5" />
              <p className="text-sm font-medium text-slate-800">No assessment trend yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Complete your first 10-MCQ + 2-coding assessment to chart progress over time.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('assessment')}
                className="mt-4 px-4 py-2 text-xs font-medium bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF]"
              >
                Start First Assessment
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-5">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Domain Skill Mastery
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Best verified score by technical domain
            </p>
          </div>

          {domainChartData.length > 0 ? (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={domainChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="score" name="Best Score %" fill="#1D4ED8" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[240px] flex flex-col items-center justify-center text-center px-6 bg-slate-50 rounded-lg border border-dashed border-slate-200">
              <p className="text-sm font-medium text-slate-800">No domains evaluated yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Scores automatically populate here after each evaluated assessment.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Recent Assessments + Upcoming Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Recent Assessment Results
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('assessment')}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
            >
              Take new
            </button>
          </div>

          {completedAssessments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Domain</th>
                    <th className="py-3 px-3 text-right">MCQ</th>
                    <th className="py-3 px-3 text-right">Coding</th>
                    <th className="py-3 px-3 text-right">Overall</th>
                    <th className="py-3 px-6">Level</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {completedAssessments.slice(0, 6).map((a) => (
                    <tr
                      key={a.id}
                      onClick={() => onViewAssessment(a)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-6">
                        <p className="font-medium text-[#0F172A] truncate max-w-[200px]">{a.domain}</p>
                        <p className="text-xs text-slate-400">{formatFirestoreTime(a.updatedAt || a.createdAt)}</p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{a.mcqScore}%</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">{a.codingScore}%</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0F172A]">{a.overallScore}%</td>
                      <td className="py-3 px-6 text-xs font-medium text-slate-700">{a.skillLevel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">You have not completed an assessment yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('assessment')}
                className="mt-3 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
              >
                Launch your first assessment →
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Upcoming Learning Activities
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF]"
            >
              Open calendar
            </button>
          </div>

          <div className="p-5 flex-1">
            {upcomingEvents.length > 0 ? (
              <ul className="space-y-3">
                {upcomingEvents.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3 pb-3 border-b border-slate-100 last:border-0 last:pb-0">
                    <Circle className="w-4 h-4 text-slate-300 mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#0F172A] truncate">{ev.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {ev.dateKey} · {ev.startTime} · {ev.durationMinutes} min
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="py-6 text-center">
                <CalendarClock className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-600">No upcoming sessions scheduled</p>
                <button
                  type="button"
                  onClick={() => onNavigate(activeRoadmap ? 'calendar' : 'roadmap')}
                  className="mt-2.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                >
                  {activeRoadmap ? 'Add study session →' : 'Generate a learning roadmap →'}
                </button>
              </div>
            )}

            {recentCompletedTasks.length > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <p className="text-xs font-medium text-slate-500 mb-2.5">Recently completed</p>
                <ul className="space-y-2">
                  {recentCompletedTasks.slice(0, 3).map((t) => (
                    <li key={t.id} className="flex items-center gap-2 text-xs text-slate-600">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate line-through decoration-slate-300">{t.title}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
