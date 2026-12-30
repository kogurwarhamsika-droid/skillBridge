import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Loader2,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { CareerAnalysis, StudentSkill } from '../lib/types.ts';
import { analyzeCareerApi } from '../lib/api.ts';
import {
  deleteCareerAnalysis,
  saveCareerAnalysis,
  updateUserProfile,
} from '../lib/firestore-service.ts';
import { cn, formatFirestoreTime } from '../lib/utils.ts';

interface CareerGapViewProps {
  uid: string;
  defaultRole: string;
  skills: StudentSkill[];
  analyses: CareerAnalysis[];
  onDataChanged: () => Promise<void>;
  onBuildRoadmapFromAnalysis: (role: string, missingSkills: string[], improveSkills: string[]) => void;
}

const SAMPLE_JD = `We are seeking a Full Stack Developer comfortable with HTML, CSS, JavaScript (ES6+), React, Node.js, Express, REST APIs, SQL databases (PostgreSQL), Git version control, and basic automated testing. Experience with Docker or cloud deployment and strong communication skills are a plus.`;

export function CareerGapView({
  uid,
  defaultRole,
  skills,
  analyses,
  onDataChanged,
  onBuildRoadmapFromAnalysis,
}: CareerGapViewProps) {
  const [jobRole, setJobRole] = useState(defaultRole || '');
  const [jobDescription, setJobDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CareerAnalysis | null>(analyses[0] || null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobRole.trim() || jobDescription.trim().length < 20) {
      setError('Please enter both a desired job role and a job description (at least 20 characters).');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const result = await analyzeCareerApi({
        jobRole: jobRole.trim(),
        jobDescription: jobDescription.trim(),
        studentSkills: skills.map((s) => ({
          skillName: s.skillName,
          domain: s.domain,
          level: s.level,
          bestScore: s.bestScore,
        })),
      });

      const payload: Omit<CareerAnalysis, 'id' | 'uid' | 'createdAt' | 'updatedAt'> = {
        jobRole: jobRole.trim(),
        jobDescription: jobDescription.trim(),
        readinessPercent: result.readinessPercent,
        summary: result.summary,
        skillsHave: result.skillsHave,
        skillsToImprove: result.skillsToImprove,
        missingSkills: result.missingSkills,
        gapExplanations: result.gapExplanations,
        roadmapPhases: result.roadmapPhases,
      };

      const newId = await saveCareerAnalysis(uid, payload);
      await updateUserProfile(uid, {
        targetRole: jobRole.trim().slice(0, 120),
        careerReadiness: result.readinessPercent,
      });

      const savedDoc: CareerAnalysis = { ...payload, id: newId, uid, createdAt: new Date() };
      setSelected(savedDoc);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze this job description.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteCareerAnalysis(uid, id);
      if (selected?.id === id) {
        setSelected(analyses.find((a) => a.id !== id) || null);
      }
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove saved analysis.');
    } finally {
      setDeletingId(null);
    }
  };

  const active = selected || analyses[0] || null;

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form */}
        <form onSubmit={handleAnalyze} className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Analyze a target job description
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Compares JD requirements strictly against your {skills.length} verified assessed skill{skills.length === 1 ? '' : 's'}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setJobRole('Full Stack Developer');
                setJobDescription(SAMPLE_JD);
              }}
              className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
            >
              Load example JD
            </button>
          </div>

          <div>
            <label htmlFor="job-role-input" className="block text-xs font-medium text-slate-700 mb-1.5">
              Desired Job Role
            </label>
            <input
              id="job-role-input"
              type="text"
              value={jobRole}
              onChange={(e) => setJobRole(e.target.value)}
              placeholder="e.g., Full Stack Developer, Data Analyst, Cloud Engineer"
              maxLength={140}
              className="w-full h-10 px-3.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <div>
            <label htmlFor="jd-textarea" className="block text-xs font-medium text-slate-700 mb-1.5">
              Job Description
            </label>
            <textarea
              id="jd-textarea"
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the complete job description, qualifications, and responsibilities here..."
              rows={6}
              maxLength={8000}
              className="w-full p-3.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8] resize-y"
            />
          </div>

          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
          >
            {analyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing Skill Gaps...
              </>
            ) : (
              <>
                Run Career Gap Analysis
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Saved Analyses List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h3 className="font-display text-base font-semibold text-[#0F172A] mb-3">
            Saved Career Analyses ({analyses.length})
          </h3>
          {analyses.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 bg-slate-50 border border-dashed border-slate-200 rounded-lg">
              <Briefcase className="w-6 h-6 text-slate-400 mb-2" />
              <p className="text-sm text-slate-600">No saved analyses yet</p>
              <p className="text-xs text-slate-500 mt-1">Compare multiple roles to prioritize what to learn.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-y-auto max-h-[300px]">
              {analyses.map((a) => {
                const isSelected = active?.id === a.id;
                return (
                  <li key={a.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelected(a)}
                      className={cn(
                        'flex-1 min-w-0 text-left rounded-lg px-2.5 py-2 transition-colors',
                        isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                      )}
                    >
                      <p className={cn('text-sm font-semibold truncate', isSelected ? 'text-[#1E3A8A]' : 'text-[#0F172A]')}>
                        {a.jobRole}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {a.readinessPercent}% ready · {a.missingSkills.length} missing · {formatFirestoreTime(a.createdAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(a.id)}
                      disabled={deletingId === a.id}
                      aria-label={`Delete analysis for ${a.jobRole}`}
                      className="p-2 text-slate-400 hover:text-rose-600 rounded-md shrink-0 disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Active Analysis Result */}
      {active && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#1D4ED8] mb-1">Career Analysis Report</p>
              <h2 className="font-display text-2xl font-bold text-[#0F172A]">{active.jobRole}</h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{active.summary}</p>
            </div>
            <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
              <div className="lg:text-right">
                <p className="text-xs text-slate-500">Weighted Career Readiness</p>
                <p className="font-mono tabular-nums text-3xl font-bold text-[#0F172A] mt-0.5">
                  {active.readinessPercent}%
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onBuildRoadmapFromAnalysis(
                    active.jobRole,
                    active.missingSkills.map((s) => s.skill),
                    active.skillsToImprove.map((s) => s.skill)
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F172A] text-white rounded-lg hover:bg-slate-800 whitespace-nowrap"
              >
                Generate Gap-Bridging Roadmap
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3-Column Skill Classification */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Have */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-100">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <h3 className="font-display text-base font-semibold text-[#0F172A]">
                  Skills You Have ({active.skillsHave.length})
                </h3>
              </div>
              {active.skillsHave.length === 0 ? (
                <p className="text-xs text-slate-500">No verified skills matched yet. Complete domain assessments to validate what you know.</p>
              ) : (
                <ul className="space-y-3">
                  {active.skillsHave.map((item, i) => (
                    <li key={i} className="text-xs">
                      <p className="font-semibold text-[#0F172A]">
                        {item.skill} <span className="font-normal text-slate-400">· {item.importance}</span>
                      </p>
                      <p className="text-slate-600 mt-0.5">{item.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Improve */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-100">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <h3 className="font-display text-base font-semibold text-[#0F172A]">
                  Skills to Improve ({active.skillsToImprove.length})
                </h3>
              </div>
              {active.skillsToImprove.length === 0 ? (
                <p className="text-xs text-slate-500">No partial-match skills flagged for this role.</p>
              ) : (
                <ul className="space-y-3">
                  {active.skillsToImprove.map((item, i) => (
                    <li key={i} className="text-xs">
                      <p className="font-semibold text-[#0F172A]">
                        {item.skill} <span className="font-normal text-slate-400">· {item.importance}</span>
                      </p>
                      <p className="text-slate-500 tabular-nums mt-0.5">
                        {item.currentLevel} → {item.targetLevel}
                      </p>
                      <p className="text-slate-600 mt-0.5">{item.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Missing */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-100">
                <XCircle className="w-4 h-4 text-rose-600" />
                <h3 className="font-display text-base font-semibold text-[#0F172A]">
                  Missing Skills ({active.missingSkills.length})
                </h3>
              </div>
              {active.missingSkills.length === 0 ? (
                <p className="text-xs text-slate-500">No missing requirements detected for this JD.</p>
              ) : (
                <ul className="space-y-3">
                  {active.missingSkills.map((item, i) => (
                    <li key={i} className="text-xs">
                      <p className="font-semibold text-[#0F172A]">
                        {item.skill} <span className="font-normal text-rose-700">· {item.importance}</span>
                      </p>
                      <p className="text-slate-600 mt-0.5">{item.note}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Gap Explanations & Bridging Plan */}
          {active.gapExplanations.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-[#0F172A] mb-4">
                Detailed Gap Explanations
              </h3>
              <div className="divide-y divide-slate-100">
                {active.gapExplanations.map((g, i) => (
                  <div key={i} className="py-3 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-2 text-xs">
                    <div className="md:col-span-3">
                      <p className="font-semibold text-[#0F172A]">{g.skill}</p>
                      <p className="text-slate-400 capitalize">{g.category === 'have' ? 'Strong match' : g.category === 'improve' ? 'Needs depth' : 'Missing'}</p>
                    </div>
                    <p className="md:col-span-5 text-slate-600 leading-relaxed">{g.explanation}</p>
                    <p className="md:col-span-4 text-slate-800 leading-relaxed">{g.recommendedAction}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {active.roadmapPhases.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h3 className="font-display text-base font-semibold text-[#0F172A] mb-4">
                Recommended Bridging Sequence
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {active.roadmapPhases.map((ph, i) => (
                  <div key={i} className="pt-3 border-t border-slate-200">
                    <p className="font-mono text-xs text-[#1D4ED8] tabular-nums">
                      Phase {i + 1} · {ph.durationWeeks} wk{ph.durationWeeks === 1 ? '' : 's'}
                    </p>
                    <p className="font-display text-sm font-semibold text-[#0F172A] mt-1">{ph.phaseTitle}</p>
                    <p className="text-xs text-slate-600 mt-1">{ph.outcome}</p>
                    <p className="text-[11px] text-slate-400 mt-2">{ph.focusSkills.join(' · ')}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
