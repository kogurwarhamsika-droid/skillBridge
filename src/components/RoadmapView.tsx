import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  RefreshCw,
} from 'lucide-react';
import type {
  CalendarEvent,
  LearningRoadmap,
  RoadmapTask,
  UserProfile,
} from '../lib/types.ts';
import { generateRoadmapApi } from '../lib/api.ts';
import {
  saveRoadmapWithTasksAndEvents,
  toggleRoadmapTaskCompletion,
} from '../lib/firestore-service.ts';
import { cn, safeExternalUrl, toDateKey } from '../lib/utils.ts';

interface RoadmapSeedIntent {
  targetRole: string;
  focusDomains: string[];
  weakAreas: string[];
  missingSkills: string[];
  sourceType: 'assessment' | 'career_gap';
}

interface RoadmapViewProps {
  uid: string;
  profile: UserProfile;
  roadmaps: LearningRoadmap[];
  tasks: RoadmapTask[];
  calendarEvents: CalendarEvent[];
  seedIntent: RoadmapSeedIntent | null;
  onClearSeedIntent: () => void;
  onDataChanged: () => Promise<void>;
}

export function RoadmapView({
  uid,
  profile,
  roadmaps,
  tasks,
  calendarEvents,
  seedIntent,
  onClearSeedIntent,
  onDataChanged,
}: RoadmapViewProps) {
  const [targetRole, setTargetRole] = useState(seedIntent?.targetRole || profile.targetRole || 'Full Stack Developer');
  const [focusText, setFocusText] = useState(
    seedIntent
      ? [...seedIntent.weakAreas, ...seedIntent.missingSkills].slice(0, 8).join(', ')
      : ''
  );
  const [weeklyHours, setWeeklyHours] = useState(profile.weeklyHours || 8);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRoadmapId, setSelectedRoadmapId] = useState<string>(roadmaps[0]?.id || '');
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [showGenerator, setShowGenerator] = useState(roadmaps.length === 0 || Boolean(seedIntent));

  useEffect(() => {
    if (seedIntent) {
      setTargetRole(seedIntent.targetRole || profile.targetRole || 'Full Stack Developer');
      setFocusText([...seedIntent.weakAreas, ...seedIntent.missingSkills].slice(0, 10).join(', '));
      setShowGenerator(true);
    }
  }, [seedIntent, profile.targetRole]);

  useEffect(() => {
    if (!selectedRoadmapId && roadmaps.length > 0) {
      setSelectedRoadmapId(roadmaps[0].id);
    }
  }, [roadmaps, selectedRoadmapId]);

  const activeRoadmap = roadmaps.find((r) => r.id === selectedRoadmapId) || roadmaps[0] || null;
  const activeTasks = activeRoadmap
    ? tasks.filter((t) => t.roadmapId === activeRoadmap.id).sort((a, b) => a.taskOrder - b.taskOrder)
    : [];

  const completedCount = activeTasks.filter((t) => t.completed).length;
  const progressPercent = activeTasks.length > 0 ? Math.round((completedCount / activeTasks.length) * 100) : 0;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRole.trim()) return;
    setGenerating(true);
    setError(null);
    try {
      const parsedTopics = focusText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const generated = await generateRoadmapApi({
        targetRole: targetRole.trim(),
        focusDomains: seedIntent?.focusDomains || profile.selectedDomains,
        weakAreas: seedIntent?.weakAreas || parsedTopics,
        missingSkills: seedIntent?.missingSkills || parsedTopics,
        weeklyHours,
        startDate: toDateKey(new Date()),
      });

      const newId = await saveRoadmapWithTasksAndEvents(
        uid,
        {
          title: generated.title,
          targetRole: targetRole.trim(),
          focusDomains: seedIntent?.focusDomains || profile.selectedDomains,
          phases: generated.phases,
          sourceType: seedIntent?.sourceType || 'custom',
        },
        generated.tasks
      );

      setSelectedRoadmapId(newId);
      setShowGenerator(false);
      onClearSeedIntent();
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate roadmap.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (task: RoadmapTask) => {
    if (!activeRoadmap) return;
    setTogglingId(task.id);
    try {
      const nextCompleted = !task.completed;
      const nextCount = activeTasks.filter((t) => (t.id === task.id ? nextCompleted : t.completed)).length;
      const linkedEvent = calendarEvents.find((ev) => ev.taskId === task.id);
      await toggleRoadmapTaskCompletion(uid, task, nextCompleted, nextCount, linkedEvent?.id);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task status.');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Header bar / roadmap switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {roadmaps.length > 0 && (
            <select
              aria-label="Select roadmap"
              value={activeRoadmap?.id || ''}
              onChange={(e) => setSelectedRoadmapId(e.target.value)}
              className="h-10 px-3 text-sm font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              {roadmaps.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowGenerator((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {showGenerator ? 'Hide Generator' : 'Generate New Roadmap'}
        </button>
      </div>

      {/* Generator Panel */}
      {showGenerator && (
        <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">
              Generate a personalised learning roadmap
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Generated tasks are automatically scheduled across upcoming dates on your study calendar based on your weekly hours.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="rm-role" className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Role
              </label>
              <input
                id="rm-role"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                required
                maxLength={140}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="rm-focus" className="block text-xs font-medium text-slate-700 mb-1.5">
                Priority Gaps / Topics (comma separated)
              </label>
              <input
                id="rm-focus"
                type="text"
                value={focusText}
                onChange={(e) => setFocusText(e.target.value)}
                placeholder="e.g., SQL Joins, Dynamic Programming, React Hooks"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="rm-hours" className="block text-xs font-medium text-slate-700 mb-1.5">
                Weekly Study Hours
              </label>
              <input
                id="rm-hours"
                type="number"
                min={2}
                max={45}
                value={weeklyHours}
                onChange={(e) => setWeeklyHours(Math.min(45, Math.max(2, Number(e.target.value) || 8)))}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#0F172A] text-white rounded-lg hover:bg-slate-800 disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Building Roadmap & Schedule...
              </>
            ) : (
              'Create Roadmap & Sync Calendar'
            )}
          </button>
        </form>
      )}

      {/* Active Roadmap */}
      {!activeRoadmap ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <MapIcon className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">No roadmap created yet</h2>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            Generate your first structured learning roadmap above to get ordered phases, verified learning resources, mini-projects, and calendar dates.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0F172A]">{activeRoadmap.title}</h2>
              <p className="text-xs text-slate-500 mt-1">
                Target: {activeRoadmap.targetRole} · {activeRoadmap.phases.length} phases · {activeTasks.length} scheduled tasks
              </p>
            </div>
            <div className="w-full sm:w-56">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-500">Completion</span>
                <span className="font-mono tabular-nums font-semibold text-[#0F172A]">
                  {completedCount}/{activeTasks.length} ({progressPercent}%)
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          <div className="space-y-5">
            {activeRoadmap.phases.map((phase) => {
              const phaseTasks = activeTasks.filter((t) => t.phaseOrder === phase.order);
              const phaseDone = phaseTasks.filter((t) => t.completed).length;
              return (
                <div key={phase.order} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-[#1D4ED8] tabular-nums">
                        Phase {phase.order} · ~{phase.estimatedHours} hrs
                      </p>
                      <h3 className="font-display text-base font-semibold text-[#0F172A] mt-0.5">
                        {phase.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">{phase.goal}</p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-medium text-slate-600">
                      {phaseDone}/{phaseTasks.length} completed
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {phaseTasks.map((task) => (
                      <div key={task.id} className="px-6 py-4 flex items-start gap-3.5 hover:bg-slate-50/50 transition-colors">
                        <button
                          type="button"
                          onClick={() => handleToggleTask(task)}
                          disabled={togglingId === task.id}
                          aria-label={task.completed ? 'Mark task pending' : 'Mark task complete'}
                          className="mt-0.5 shrink-0 text-slate-400 hover:text-[#1D4ED8] disabled:opacity-50"
                        >
                          {task.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          ) : (
                            <Circle className="w-5 h-5" />
                          )}
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p
                              className={cn(
                                'text-sm font-semibold',
                                task.completed ? 'text-slate-400 line-through' : 'text-[#0F172A]'
                              )}
                            >
                              {task.title}
                            </p>
                            <p className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                              {task.dueDate} · {task.estimatedMinutes} min
                            </p>
                          </div>
                          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{task.description}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span className="text-slate-500">{task.topic}</span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <a
                              href={safeExternalUrl(task.resourceUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] hover:underline"
                            >
                              <ExternalLink className="w-3 h-3" />
                              {task.resourceTitle} ({task.resourceType})
                            </a>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {phase.miniProject && (
                    <div className="px-6 py-3 bg-[#F8FAFC] border-t border-slate-200 text-xs text-slate-700">
                      <span className="font-semibold text-[#0F172A]">Phase Mini-Project:</span> {phase.miniProject}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
