import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type {
  Assessment,
  CodingLanguage,
  CodingSubmission,
  DifficultyLevel,
  StudentSkill,
  TestCaseResult,
} from '../lib/types.ts';
import {
  DOMAINS,
  LANGUAGE_LABELS,
  SKILL_LEVEL_META,
  classifyScore,
} from '../lib/domains.ts';
import {
  evaluateAssessmentApi,
  generateAssessmentApi,
  runCodeApi,
} from '../lib/api.ts';
import {
  completeAssessment,
  createAssessment,
  updateAssessmentProgress,
  updateUserProfile,
  upsertStudentSkills,
} from '../lib/firestore-service.ts';
import { cn, formatFirestoreTime, formatTimer, safeExternalUrl } from '../lib/utils.ts';
import { CodeEditor } from './CodeEditor.tsx';

interface AssessmentViewProps {
  uid: string;
  defaultLanguage: CodingLanguage;
  defaultDomains: string[];
  assessments: Assessment[];
  selectedResult: Assessment | null;
  onClearSelectedResult: () => void;
  onDataChanged: () => Promise<void>;
  onCreateRoadmapFromGaps: (weakAreas: string[], domains: string[]) => void;
}

type Stage = 'setup' | 'active' | 'results';

export function AssessmentView({
  uid,
  defaultLanguage,
  defaultDomains,
  assessments,
  selectedResult,
  onClearSelectedResult,
  onDataChanged,
  onCreateRoadmapFromGaps,
}: AssessmentViewProps) {
  const [stage, setStage] = useState<Stage>(selectedResult ? 'results' : 'setup');
  const [selectedDomainIds, setSelectedDomainIds] = useState<string[]>(
    defaultDomains.length ? defaultDomains.slice(0, 2) : ['web-development']
  );
  const [selectedSubtopics, setSelectedSubtopics] = useState<string[]>([]);
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Adaptive');

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [runningCode, setRunningCode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Active assessment state
  const [activeAssessment, setActiveAssessment] = useState<Assessment | null>(null);
  const [activeSection, setActiveSection] = useState<'mcq' | 'coding'>('mcq');
  const [mcqIndex, setMcqIndex] = useState(0);
  const [codingIndex, setCodingIndex] = useState(0);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [codingSubmissions, setCodingSubmissions] = useState<Record<string, CodingSubmission>>({});
  const [remainingSeconds, setRemainingSeconds] = useState<number>(1800);
  const [showSubmitWarning, setShowSubmitWarning] = useState(false);
  const [sampleResults, setSampleResults] = useState<Record<string, TestCaseResult[]>>({});
  const [savingDraft, setSavingDraft] = useState(false);
  const [resultView, setResultView] = useState<Assessment | null>(selectedResult);
  const [showMcqReview, setShowMcqReview] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    if (selectedResult) {
      setResultView(selectedResult);
      setStage('results');
    }
  }, [selectedResult]);

  const selectedDomains = useMemo(
    () => DOMAINS.filter((d) => selectedDomainIds.includes(d.id)),
    [selectedDomainIds]
  );

  const availableSubtopics = useMemo(
    () => selectedDomains.flatMap((d) => d.subtopics.map((s) => ({ domain: d.shortName, label: s }))),
    [selectedDomains]
  );

  const toggleDomain = (id: string) => {
    setSelectedDomainIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id].slice(0, 4);
    });
  };

  const toggleSubtopic = (sub: string) => {
    setSelectedSubtopics((prev) =>
      prev.includes(sub) ? prev.filter((x) => x !== sub) : [...prev, sub].slice(0, 12)
    );
  };

  // Debounced autosave during active attempt
  const scheduleDraftSave = useCallback(
    (
      assessmentId: string,
      nextMcq: Record<string, number>,
      nextCode: Record<string, CodingSubmission>,
      remSec: number
    ) => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          setSavingDraft(true);
          await updateAssessmentProgress(uid, assessmentId, {
            mcqAnswers: nextMcq,
            codingSubmissions: nextCode,
            remainingSeconds: remSec,
          });
        } catch (err) {
          console.error('Draft save skipped:', err);
        } finally {
          setSavingDraft(false);
        }
      }, 1500);
    },
    [uid]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleSubmitAssessment = useCallback(
    async (forcedAuto = false) => {
      if (!activeAssessment || submitting) return;
      if (!forcedAuto && !showSubmitWarning) {
        setShowSubmitWarning(true);
        return;
      }
      setShowSubmitWarning(false);
      setSubmitting(true);
      setError(null);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);

      try {
        const evalPayload = await evaluateAssessmentApi({
          domains: activeAssessment.domains,
          mcqs: activeAssessment.mcqs,
          mcqAnswers,
          codingProblems: activeAssessment.codingProblems,
          codingSubmissions: Object.fromEntries(
            Object.entries(codingSubmissions).map(([k, v]) => [k, { language: v.language, code: v.code }])
          ),
        });

        await completeAssessment(uid, activeAssessment.id, {
          mcqAnswers,
          codingSubmissions,
          mcqScore: evalPayload.mcqScore,
          codingScore: evalPayload.codingScore,
          overallScore: evalPayload.overallScore,
          skillLevel: evalPayload.skillLevel,
          strongAreas: evalPayload.strongAreas,
          weakAreas: evalPayload.weakAreas,
          improvementTopics: evalPayload.improvementTopics,
          codingEvaluations: evalPayload.codingEvaluations,
          recommendations: evalPayload.recommendations,
        });

        // Update student_skills records & overall profile level
        const skillUpdates = (evalPayload.topicScores || []).map((ts) => ({
          domain: ts.domain,
          skillName: ts.topic,
          score: ts.score,
          level: classifyScore(ts.score) as StudentSkill['level'],
        }));
        if (skillUpdates.length > 0) {
          await upsertStudentSkills(uid, skillUpdates);
        }
        await updateUserProfile(uid, { overallLevel: evalPayload.skillLevel });

        const completedDoc: Assessment = {
          ...activeAssessment,
          status: 'completed',
          mcqAnswers,
          codingSubmissions,
          mcqScore: evalPayload.mcqScore,
          codingScore: evalPayload.codingScore,
          overallScore: evalPayload.overallScore,
          skillLevel: evalPayload.skillLevel,
          strongAreas: evalPayload.strongAreas,
          weakAreas: evalPayload.weakAreas,
          improvementTopics: evalPayload.improvementTopics,
          codingEvaluations: evalPayload.codingEvaluations,
          recommendations: evalPayload.recommendations,
          updatedAt: new Date(),
        };
        setResultView(completedDoc);
        setActiveAssessment(null);
        setStage('results');
        await onDataChanged();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to evaluate assessment.');
      } finally {
        setSubmitting(false);
      }
    },
    [activeAssessment, submitting, showSubmitWarning, mcqAnswers, codingSubmissions, uid, onDataChanged]
  );

  // Countdown timer
  useEffect(() => {
    if (stage !== 'active' || !activeAssessment) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleSubmitAssessment(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, activeAssessment, handleSubmitAssessment]);

  const handleStartAssessment = async () => {
    if (selectedDomains.length === 0) return;
    setGenerating(true);
    setError(null);
    autoSubmittedRef.current = false;

    const safeDuration = Math.max(30, durationMinutes);
    const domainNames = selectedDomains.map((d) => d.shortName);
    try {
      const { mcqs, codingProblems } = await generateAssessmentApi({
        domains: selectedDomains.map((d) => d.name),
        subtopics: selectedSubtopics,
        difficulty,
        durationMinutes: safeDuration,
      });

      const initialSubs: Record<string, CodingSubmission> = {};
      codingProblems.forEach((p) => {
        initialSubs[p.id] = {
          language: defaultLanguage,
          code: p.starterCode[defaultLanguage] || p.starterCode.python || '',
        };
      });

      const draftPayload: Omit<Assessment, 'id' | 'uid' | 'createdAt' | 'updatedAt'> = {
        domain: domainNames.join(' + '),
        domains: domainNames,
        subtopics: selectedSubtopics,
        difficulty,
        durationMinutes: safeDuration,
        status: 'in_progress',
        mcqs,
        codingProblems,
        mcqAnswers: {},
        codingSubmissions: initialSubs,
        mcqScore: 0,
        codingScore: 0,
        overallScore: 0,
        skillLevel: 'Not Assessed',
        strongAreas: [],
        weakAreas: [],
        improvementTopics: [],
        codingEvaluations: [],
        recommendations: [],
        remainingSeconds: safeDuration * 60,
      };

      const newId = await createAssessment(uid, draftPayload);
      const live: Assessment = { ...draftPayload, id: newId, uid };
      setActiveAssessment(live);
      setMcqAnswers({});
      setCodingSubmissions(initialSubs);
      setSampleResults({});
      setRemainingSeconds(safeDuration * 60);
      setActiveSection('mcq');
      setMcqIndex(0);
      setCodingIndex(0);
      setStage('active');
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate assessment.');
    } finally {
      setGenerating(false);
    }
  };

  const handleResumeAssessment = (a: Assessment) => {
    autoSubmittedRef.current = false;
    setActiveAssessment(a);
    setMcqAnswers(a.mcqAnswers || {});
    setCodingSubmissions(a.codingSubmissions || {});
    setRemainingSeconds(Math.max(60, a.remainingSeconds || a.durationMinutes * 60));
    setActiveSection('mcq');
    setMcqIndex(0);
    setCodingIndex(0);
    setSampleResults({});
    setError(null);
    setStage('active');
  };

  const handleSelectMcqOption = (questionId: string, optionIdx: number) => {
    if (!activeAssessment) return;
    const next = { ...mcqAnswers, [questionId]: optionIdx };
    setMcqAnswers(next);
    scheduleDraftSave(activeAssessment.id, next, codingSubmissions, remainingSeconds);
  };

  const handleCodeChange = (problemId: string, code: string) => {
    if (!activeAssessment) return;
    const prev = codingSubmissions[problemId] || { language: defaultLanguage, code: '' };
    const next = { ...codingSubmissions, [problemId]: { ...prev, code } };
    setCodingSubmissions(next);
    scheduleDraftSave(activeAssessment.id, mcqAnswers, next, remainingSeconds);
  };

  const handleLanguageChange = (problemId: string, lang: CodingLanguage) => {
    if (!activeAssessment) return;
    const prob = activeAssessment.codingProblems.find((p) => p.id === problemId);
    const starter = prob?.starterCode[lang] || '';
    const next = {
      ...codingSubmissions,
      [problemId]: { language: lang, code: starter },
    };
    setCodingSubmissions(next);
    scheduleDraftSave(activeAssessment.id, mcqAnswers, next, remainingSeconds);
  };

  const handleRunCode = async () => {
    if (!activeAssessment) return;
    const problem = activeAssessment.codingProblems[codingIndex];
    const sub = codingSubmissions[problem.id];
    if (!problem || !sub) return;

    setRunningCode(true);
    setError(null);
    try {
      const { results } = await runCodeApi({
        problemTitle: problem.title,
        problemDescription: problem.description,
        language: sub.language,
        code: sub.code,
        testCases: problem.testCases,
      });
      setSampleResults((prev) => ({ ...prev, [problem.id]: results }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run sample tests.');
    } finally {
      setRunningCode(false);
    }
  };

  // ---------- Stage: Setup ----------
  if (stage === 'setup') {
    const inProgress = assessments.filter((a) => a.status === 'in_progress');
    const completed = assessments.filter((a) => a.status === 'completed');

    return (
      <div className="space-y-6">
        {error && (
          <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Resume Banner */}
        {inProgress.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-amber-900">
                Unfinished assessment: {inProgress[0].domain}
              </p>
              <p className="text-xs text-amber-800 mt-0.5 tabular-nums">
                {Object.keys(inProgress[0].mcqAnswers || {}).length}/10 MCQs answered ·{' '}
                {formatTimer(inProgress[0].remainingSeconds || inProgress[0].durationMinutes * 60)} remaining
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleResumeAssessment(inProgress[0])}
              className="px-4 py-2 text-xs font-semibold bg-amber-900 text-white rounded-lg hover:bg-amber-950 whitespace-nowrap"
            >
              Resume Attempt
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Domain & Subtopic Selection */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                1. Select technical domains
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Pick up to 4 domains to include in a single assessment.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                {DOMAINS.map((domain) => {
                  const active = selectedDomainIds.includes(domain.id);
                  return (
                    <button
                      key={domain.id}
                      type="button"
                      onClick={() => toggleDomain(domain.id)}
                      className={cn(
                        'p-3.5 rounded-lg border text-left transition-colors',
                        active
                          ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className={cn('text-sm font-semibold', active ? 'text-[#1E3A8A]' : 'text-[#0F172A]')}>
                          {domain.shortName}
                        </p>
                        {active && <Check className="w-4 h-4 text-[#1D4ED8] shrink-0" />}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{domain.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {availableSubtopics.length > 0 && (
              <div className="pt-5 border-t border-slate-100">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Optional subtopic focus
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 mb-3">
                  Leave empty to test broadly across the selected domains.
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableSubtopics.map((sub) => {
                    const active = selectedSubtopics.includes(sub.label);
                    return (
                      <button
                        key={`${sub.domain}-${sub.label}`}
                        type="button"
                        onClick={() => toggleSubtopic(sub.label)}
                        className={cn(
                          'px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap',
                          active
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        )}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Configuration Summary */}
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  2. Configure session
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Minimum duration is strictly 30 minutes.
                </p>
              </div>

              <div>
                <label htmlFor="duration-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Assessment Duration
                </label>
                <select
                  id="duration-select"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Math.max(30, Number(e.target.value)))}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                >
                  <option value={30}>30 minutes (Minimum)</option>
                  <option value={45}>45 minutes (Recommended)</option>
                  <option value={60}>60 minutes</option>
                  <option value={90}>90 minutes</option>
                </select>
              </div>

              <div>
                <label htmlFor="difficulty-select" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Difficulty Profile
                </label>
                <select
                  id="difficulty-select"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                >
                  <option value="Adaptive">Adaptive (Balanced mix)</option>
                  <option value="Beginner">Beginner (Fundamentals)</option>
                  <option value="Intermediate">Intermediate (Applied)</option>
                  <option value="Advanced">Advanced (Interview depth)</option>
                </select>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>Multiple Choice Questions</span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">10 MCQs</span>
                </div>
                <div className="flex justify-between">
                  <span>Programming Challenges</span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">2 Problems</span>
                </div>
                <div className="flex justify-between">
                  <span>Scoring Weight</span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">50% / 50%</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartAssessment}
                disabled={generating || selectedDomains.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating Questions...
                  </>
                ) : (
                  <>
                    Start Assessment
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>

            {completed.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Past Attempts</h3>
                <ul className="divide-y divide-slate-100">
                  {completed.slice(0, 5).map((a) => (
                    <li key={a.id} className="py-2.5 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        onClick={() => {
                          setResultView(a);
                          setStage('results');
                        }}
                        className="w-full flex items-center justify-between text-left hover:text-[#1D4ED8] transition-colors"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="text-xs font-medium text-[#0F172A] truncate">{a.domain}</p>
                          <p className="text-[11px] text-slate-400">{formatFirestoreTime(a.updatedAt || a.createdAt)}</p>
                        </div>
                        <span className="font-mono tabular-nums text-xs font-semibold text-slate-700 shrink-0">
                          {a.overallScore}% · {a.skillLevel}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------- Stage: Active Assessment ----------
  if (stage === 'active' && activeAssessment) {
    const answeredMcqCount = Object.keys(mcqAnswers).length;
    const currentMcq = activeAssessment.mcqs[mcqIndex];
    const currentProblem = activeAssessment.codingProblems[codingIndex];
    const currentSubmission = currentProblem ? codingSubmissions[currentProblem.id] : undefined;
    const currentSampleRes = currentProblem ? sampleResults[currentProblem.id] || [] : [];
    const lowTime = remainingSeconds < 300;

    return (
      <div className="space-y-5">
        {error && (
          <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Top Control Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveSection('mcq')}
              className={cn(
                'px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap',
                activeSection === 'mcq' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
              )}
            >
              MCQs ({answeredMcqCount}/10)
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('coding')}
              className={cn(
                'px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap',
                activeSection === 'coding' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
              )}
            >
              Coding (2 Problems)
            </button>
          </div>

          <div className="flex items-center gap-4">
            {savingDraft && <span className="text-xs text-slate-400">Saving...</span>}
            <div
              className={cn(
                'inline-flex items-center gap-1.5 font-mono tabular-nums text-sm font-semibold px-3 py-1.5 rounded-lg border',
                lowTime
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-slate-50 text-[#0F172A] border-slate-200'
              )}
            >
              <Clock className="w-4 h-4" />
              {formatTimer(remainingSeconds)}
            </div>
            <button
              type="button"
              onClick={() => setShowSubmitWarning(true)}
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {submitting ? 'Evaluating...' : 'Submit Assessment'}
            </button>
          </div>
        </div>

        {/* Submit Confirmation Panel (replaces window.confirm) */}
        {showSubmitWarning && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-amber-950">Ready to submit your assessment?</p>
                <p className="text-xs text-amber-900 mt-0.5 tabular-nums">
                  You have answered {answeredMcqCount} of 10 MCQs. Unanswered questions score 0. Once submitted, this attempt will be evaluated and locked.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowSubmitWarning(false)}
                className="px-3.5 py-2 text-xs font-medium border border-amber-300 bg-white text-amber-900 rounded-lg hover:bg-amber-100/50"
              >
                Keep Working
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitAssessment(true)}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F172A] text-white rounded-lg hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm & Evaluate
              </button>
            </div>
          </div>
        )}

        {/* MCQ Section */}
        {activeSection === 'mcq' && currentMcq && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between min-h-[380px]">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-4">
                  <span className="font-mono tabular-nums font-semibold text-[#1D4ED8]">
                    Question {mcqIndex + 1} of 10
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{currentMcq.topic}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentMcq.difficulty}</span>
                </div>

                <h2 className="font-display text-lg font-semibold text-[#0F172A] leading-snug mb-6">
                  {currentMcq.question}
                </h2>

                <div className="space-y-3">
                  {currentMcq.options.map((opt, idx) => {
                    const selected = mcqAnswers[currentMcq.id] === idx;
                    const letter = ['A', 'B', 'C', 'D'][idx];
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectMcqOption(currentMcq.id, idx)}
                        className={cn(
                          'w-full flex items-start gap-3.5 p-4 rounded-lg border text-left transition-colors',
                          selected
                            ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#0F172A]'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                        )}
                      >
                        <span
                          className={cn(
                            'w-6 h-6 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0',
                            selected ? 'bg-[#1D4ED8] text-white' : 'bg-slate-100 text-slate-600'
                          )}
                        >
                          {letter}
                        </span>
                        <span className="text-sm leading-relaxed">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMcqIndex((i) => Math.max(0, i - 1))}
                  disabled={mcqIndex === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                {mcqIndex < 9 ? (
                  <button
                    type="button"
                    onClick={() => setMcqIndex((i) => Math.min(9, i + 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0F172A] text-white rounded-lg hover:bg-slate-800"
                  >
                    Next Question
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveSection('coding')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF]"
                  >
                    Proceed to Coding
                    <Code2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Question Navigator */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 h-fit">
              <h3 className="text-sm font-semibold text-[#0F172A] mb-3">Question Navigator</h3>
              <div className="grid grid-cols-5 gap-2">
                {activeAssessment.mcqs.map((q, idx) => {
                  const answered = mcqAnswers[q.id] !== undefined;
                  const current = idx === mcqIndex;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setMcqIndex(idx)}
                      className={cn(
                        'h-10 rounded-lg font-mono tabular-nums text-xs font-semibold border transition-colors',
                        current
                          ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                          : answered
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-4 text-xs text-slate-500">
                <span className="tabular-nums">Answered: {answeredMcqCount}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Unanswered: {10 - answeredMcqCount}</span>
              </div>
            </div>
          </div>
        )}

        {/* Coding Section */}
        {activeSection === 'coding' && currentProblem && currentSubmission && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              {activeAssessment.codingProblems.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setCodingIndex(idx)}
                  className={cn(
                    'px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap',
                    codingIndex === idx
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  )}
                >
                  Problem {idx + 1}: {p.title}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Problem Specification */}
              <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div>
                  <p className="text-xs text-slate-500 mb-1">
                    {currentProblem.topic} · {currentProblem.difficulty}
                  </p>
                  <h2 className="font-display text-lg font-bold text-[#0F172A]">
                    {currentProblem.title}
                  </h2>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {currentProblem.description}
                </p>

                <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                  <p className="font-semibold text-[#0F172A]">Input Format</p>
                  <p className="text-slate-600">{currentProblem.inputFormat}</p>
                  <p className="font-semibold text-[#0F172A] pt-2">Output Format</p>
                  <p className="text-slate-600">{currentProblem.outputFormat}</p>
                </div>

                {currentProblem.constraints.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-[#0F172A] mb-1.5">Constraints</p>
                    <ul className="list-disc list-inside text-xs text-slate-600 space-y-1 font-mono">
                      {currentProblem.constraints.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 space-y-2.5">
                  <p className="text-xs font-semibold text-[#0F172A]">Sample Test Cases</p>
                  {currentProblem.testCases
                    .filter((tc) => !tc.isHidden)
                    .map((tc, i) => (
                      <div key={i} className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-mono space-y-1">
                        <p className="text-slate-500 font-sans font-medium">{tc.description}</p>
                        <p><span className="text-slate-500">Input:</span> {tc.input}</p>
                        <p><span className="text-slate-500">Expected:</span> {tc.expectedOutput}</p>
                      </div>
                    ))}
                </div>
              </div>

              {/* Editor + Run Code Output */}
              <div className="xl:col-span-7 space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <select
                      aria-label="Programming language"
                      value={currentSubmission.language}
                      onChange={(e) => handleLanguageChange(currentProblem.id, e.target.value as CodingLanguage)}
                      className="h-9 px-3 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                    >
                      {(Object.keys(LANGUAGE_LABELS) as CodingLanguage[]).map((lang) => (
                        <option key={lang} value={lang}>
                          {LANGUAGE_LABELS[lang]}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLanguageChange(currentProblem.id, currentSubmission.language)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Starter
                      </button>
                      <button
                        type="button"
                        onClick={handleRunCode}
                        disabled={runningCode}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-60"
                      >
                        {runningCode ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        Run Sample Tests
                      </button>
                    </div>
                  </div>

                  <CodeEditor
                    language={currentSubmission.language}
                    value={currentSubmission.code}
                    onChange={(code) => handleCodeChange(currentProblem.id, code)}
                    heightClass="h-[360px]"
                  />
                  <p className="text-[11px] text-slate-500">
                    Drafts save automatically. Run Sample Tests uses automated AI execution tracing across visible cases; final submission evaluates both visible and hidden edge cases.
                  </p>
                </div>

                {currentSampleRes.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <p className="text-xs font-semibold text-[#0F172A]">Sample Test Output</p>
                    {currentSampleRes.map((res, idx) => (
                      <div
                        key={idx}
                        className={cn(
                          'p-3 rounded-lg border text-xs space-y-1',
                          res.passed
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-rose-50 border-rose-200 text-rose-950'
                        )}
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          {res.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-700" />
                          )}
                          Case {idx + 1}: {res.passed ? 'Passed' : 'Failed'}
                        </div>
                        <p className="font-mono text-[11px]">
                          Input: {res.input} | Expected: {res.expectedOutput} | Actual: {res.actualOutput}
                        </p>
                        <p className="text-slate-700">{res.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------- Stage: Evaluation Results ----------
  if (stage === 'results' && resultView) {
    const levelMeta = SKILL_LEVEL_META[resultView.skillLevel] || SKILL_LEVEL_META['Average'];

    // Compare with previous attempt in same domain if available
    const previousSame = assessments.find(
      (a) => a.status === 'completed' && a.id !== resultView.id && a.domain === resultView.domain
    );
    const delta = previousSame ? resultView.overallScore - previousSame.overallScore : null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              onClearSelectedResult();
              setResultView(null);
              setStage('setup');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0F172A]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Assessment Setup
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onCreateRoadmapFromGaps(resultView.weakAreas, resultView.domains)}
              className="px-4 py-2 text-xs font-semibold border border-slate-200 bg-white text-[#0F172A] rounded-lg hover:bg-slate-50"
            >
              Build Roadmap from Weak Areas
            </button>
            <button
              type="button"
              onClick={() => {
                onClearSelectedResult();
                setResultView(null);
                setStage('setup');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake Assessment
            </button>
          </div>
        </div>

        {/* Score Summary Banner */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <p className="text-xs text-slate-500">
                {resultView.domain} · {formatFirestoreTime(resultView.updatedAt || resultView.createdAt)}
              </p>
              <div className="flex flex-wrap items-baseline gap-3 mt-1.5">
                <h2 className="font-display text-3xl font-bold text-[#0F172A]">
                  {levelMeta.label}
                </h2>
                {delta !== null && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <TrendingUp className="w-3.5 h-3.5" />
                    {delta >= 0 ? '+' : ''}
                    {delta} pts vs previous attempt ({previousSame?.overallScore}%)
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-600 mt-1 max-w-xl">{levelMeta.description}</p>
            </div>

            <div className="grid grid-cols-3 gap-6 lg:border-l lg:border-slate-200 lg:pl-8 shrink-0">
              <div>
                <p className="text-xs text-slate-500">Overall</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-[#1D4ED8] mt-1">
                  {resultView.overallScore}%
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">MCQs (50%)</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-1">
                  {resultView.mcqScore}%
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Coding (50%)</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-1">
                  {resultView.codingScore}%
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Strong / Weak Areas */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-[#0F172A] mb-3">
              Strong Areas (70%+)
            </h3>
            {resultView.strongAreas.length > 0 ? (
              <ul className="space-y-2 text-sm text-slate-700">
                {resultView.strongAreas.map((s) => (
                  <li key={s} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No topics reached the 70% mastery threshold on this attempt.</p>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display text-base font-semibold text-[#0F172A] mb-3">
              Topics to Improve
            </h3>
            {resultView.weakAreas.length > 0 ? (
              <ul className="space-y-2 text-sm text-slate-700">
                {resultView.weakAreas.map((w) => (
                  <li key={w} className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Every assessed topic met or exceeded 70%.</p>
            )}
          </div>
        </div>

        {/* Coding Evaluation Breakdown */}
        {resultView.codingEvaluations.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              Coding Problem Evaluations
            </h3>
            {resultView.codingEvaluations.map((ev) => (
              <div key={ev.problemId} className="pt-4 border-t border-slate-100 first:border-0 first:pt-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display text-base font-semibold text-[#0F172A]">{ev.title}</h4>
                  <span className="font-mono tabular-nums text-sm font-semibold text-[#0F172A]">
                    {ev.score}% · {ev.passedCount}/{ev.totalCount} tests passed
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Correctness</p>
                    <p>{ev.correctnessFeedback}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Edge Cases</p>
                    <p>{ev.edgeCaseFeedback}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 mb-1">Code Quality</p>
                    <p>{ev.codeQualityFeedback}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ev.testResults.map((tr, i) => (
                    <div
                      key={i}
                      className={cn(
                        'p-2.5 rounded-lg border text-xs',
                        tr.passed
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      )}
                    >
                      <p className="font-semibold">
                        {tr.passed ? 'Passed' : 'Failed'} · Case {i + 1} {tr.isHidden ? '(Edge)' : '(Sample)'}
                      </p>
                      <p className="mt-0.5 text-[11px]">{tr.explanation}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Personalised Learning Recommendations */}
        {resultView.recommendations.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              Personalised Improvement Plan & Resources
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {resultView.recommendations.map((rec, idx) => (
                <div key={idx} className="border border-slate-200 rounded-lg p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-display text-base font-semibold text-[#0F172A]">{rec.topic}</h4>
                    <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      {rec.priority} priority
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{rec.whyItMatters}</p>
                  {rec.conceptsToRevise.length > 0 && (
                    <p className="text-xs text-slate-700">
                      <span className="font-semibold">Revise:</span> {rec.conceptsToRevise.join(', ')}
                    </p>
                  )}
                  {rec.resources.length > 0 && (
                    <ul className="space-y-1.5 pt-2 border-t border-slate-100">
                      {rec.resources.map((r, ri) => (
                        <li key={ri}>
                          <a
                            href={safeExternalUrl(r.url)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline"
                          >
                            <ExternalLink className="w-3 h-3 shrink-0" />
                            <span>{r.title}</span>
                            <span className="text-slate-400 font-normal">· {r.provider} ({r.type})</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                  {rec.suggestedExercise && (
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-md p-2.5">
                      <span className="font-semibold text-slate-800">Practice:</span> {rec.suggestedExercise}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MCQ Answer Key Review */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              MCQ Answer Review (10 Questions)
            </h3>
            <button
              type="button"
              onClick={() => setShowMcqReview((v) => !v)}
              className="text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
            >
              {showMcqReview ? 'Hide review' : 'Show review'}
            </button>
          </div>
          {showMcqReview && (
            <div className="mt-5 divide-y divide-slate-100 space-y-4">
              {resultView.mcqs.map((q, idx) => {
                const chosen = resultView.mcqAnswers?.[q.id];
                const isCorrect = chosen === q.correctIndex;
                return (
                  <div key={q.id} className="pt-4 first:pt-0 text-sm space-y-1.5">
                    <div className="flex items-start gap-2">
                      {isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                      )}
                      <p className="font-medium text-[#0F172A]">
                        {idx + 1}. {q.question}
                      </p>
                    </div>
                    <p className="pl-6 text-xs text-slate-600">
                      Your answer:{' '}
                      <span className={isCorrect ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                        {chosen !== undefined ? q.options[chosen] : 'Unanswered'}
                      </span>
                      {!isCorrect && (
                        <>
                          {' · '}Correct answer:{' '}
                          <span className="text-emerald-700 font-semibold">{q.options[q.correctIndex]}</span>
                        </>
                      )}
                    </p>
                    <p className="pl-6 text-xs text-slate-500">{q.explanation}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
