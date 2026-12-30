import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageSquare, Send, Trash2 } from 'lucide-react';
import type {
  Assessment,
  CareerAnalysis,
  ChatMessage,
  LearningRoadmap,
  RoadmapTask,
  StudentSkill,
  UserProfile,
} from '../lib/types.ts';
import { sendChatMessageApi } from '../lib/api.ts';
import { clearChatMessages, saveChatMessage } from '../lib/firestore-service.ts';
import { cn } from '../lib/utils.ts';

interface ChatbotViewProps {
  uid: string;
  profile: UserProfile;
  assessments: Assessment[];
  skills: StudentSkill[];
  careerAnalyses: CareerAnalysis[];
  roadmaps: LearningRoadmap[];
  roadmapTasks: RoadmapTask[];
  messages: ChatMessage[];
  onDataChanged: () => Promise<void>;
}

const SUGGESTED_QUESTIONS = [
  'How much progress have I made so far?',
  'Which skills should I improve next?',
  'What should I learn today?',
  'How much of my roadmap is completed?',
  'Am I ready for my desired job role?',
  'Which topics should I revise before retaking an assessment?',
];

export function ChatbotView({
  uid,
  profile,
  assessments,
  skills,
  careerAnalyses,
  roadmaps,
  roadmapTasks,
  messages,
  onDataChanged,
}: ChatbotViewProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localPendingUser, setLocalPendingUser] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, localPendingUser, sending]);

  const studentContext = useMemo(() => {
    const completed = assessments.filter((a) => a.status === 'completed');
    const latestCareer = careerAnalyses[0];
    const doneTasks = roadmapTasks.filter((t) => t.completed);
    const pendingTasks = roadmapTasks.filter((t) => !t.completed);

    return {
      studentName: profile.displayName,
      targetRole: profile.targetRole,
      selectedDomains: profile.selectedDomains,
      overallLevel: profile.overallLevel,
      weeklyHours: profile.weeklyHours,
      completedAssessmentsCount: completed.length,
      recentAssessments: completed.slice(0, 6).map((a) => ({
        domain: a.domain,
        overallScore: a.overallScore,
        mcqScore: a.mcqScore,
        codingScore: a.codingScore,
        skillLevel: a.skillLevel,
        strongAreas: a.strongAreas,
        weakAreas: a.weakAreas,
      })),
      assessedSkills: skills.slice(0, 25).map((s) => ({
        skill: s.skillName,
        domain: s.domain,
        level: s.level,
        bestScore: s.bestScore,
        attempts: s.attempts,
      })),
      roadmapSummary: {
        activeRoadmaps: roadmaps.length,
        latestRoadmapTitle: roadmaps[0]?.title || null,
        completedTasksCount: doneTasks.length,
        pendingTasksCount: pendingTasks.length,
        completionPercent:
          roadmapTasks.length > 0 ? Math.round((doneTasks.length / roadmapTasks.length) * 100) : 0,
        nextPendingTasks: pendingTasks.slice(0, 5).map((t) => ({
          title: t.title,
          topic: t.topic,
          dueDate: t.dueDate,
          estimatedMinutes: t.estimatedMinutes,
        })),
      },
      latestCareerGap: latestCareer
        ? {
            jobRole: latestCareer.jobRole,
            readinessPercent: latestCareer.readinessPercent,
            skillsHave: latestCareer.skillsHave.map((s) => s.skill),
            skillsToImprove: latestCareer.skillsToImprove.map((s) => s.skill),
            missingSkills: latestCareer.missingSkills.map((s) => s.skill),
          }
        : null,
    };
  }, [profile, assessments, skills, careerAnalyses, roadmaps, roadmapTasks]);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    setInput('');
    setLocalPendingUser(text);

    try {
      const history = messages.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      await saveChatMessage(uid, 'user', text);
      const { reply } = await sendChatMessageApi({
        message: text,
        history,
        studentContext,
      });
      await saveChatMessage(uid, 'assistant', reply);
      setLocalPendingUser(null);
      await onDataChanged();
    } catch (err) {
      setLocalPendingUser(null);
      setError(err instanceof Error ? err.message : 'Unable to reach SkillBridge AI Assistant.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    if (messages.length === 0) return;
    setClearing(true);
    setConfirmClear(false);
    try {
      await clearChatMessages(
        uid,
        messages.map((m) => m.id)
      );
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clear conversation.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-[calc(100vh-148px)] min-h-[540px] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            SkillBridge AI Assistant
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Answers grounded strictly in your saved assessments, skills, roadmap, and career gap reports.
          </p>
        </div>

        {messages.length > 0 && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={clearing}
                  className="px-3 py-1.5 text-xs font-semibold bg-rose-700 text-white rounded-md hover:bg-rose-800"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
        )}
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4 bg-[#F8FAFC]">
        {messages.length === 0 && !localPendingUser && (
          <div className="max-w-xl mx-auto py-8 text-center">
            <MessageSquare className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">
              Ask about your real progress
            </h3>
            <p className="text-sm text-slate-600 mt-1.5 mb-6">
              Choose a suggested prompt below or ask any question about your skill gaps, next study task, or job readiness.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="p-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}
          >
            <div
              className={cn(
                'max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap',
                m.role === 'user'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'bg-white border border-slate-200 text-slate-800'
              )}
            >
              {m.content}
            </div>
          </div>
        ))}

        {localPendingUser && !messages.some((m) => m.role === 'user' && m.content === localPendingUser && sending) && (
          <div className="flex justify-end">
            <div className="max-w-[82%] rounded-xl px-4 py-3 text-sm bg-[#1D4ED8] text-white">
              {localPendingUser}
            </div>
          </div>
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500 inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8]" />
              Reviewing your SkillBridge data...
            </div>
          </div>
        )}

        {error && (
          <div className="max-w-lg bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-4 py-2.5 text-xs">
            {error}
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="px-4 py-3 bg-white border-t border-slate-200 flex items-center gap-3 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your scores, weak areas, roadmap, or readiness..."
          maxLength={2000}
          className="flex-1 h-10 px-4 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#1D4ED8]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 h-10 px-4 text-sm font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] transition-colors disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </form>
    </div>
  );
}
