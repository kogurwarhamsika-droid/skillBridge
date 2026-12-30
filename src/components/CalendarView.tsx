import { useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Plus,
  Trash2,
} from 'lucide-react';
import type { CalendarEvent, EventType, RoadmapTask } from '../lib/types.ts';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  rescheduleTaskAndEvent,
  toggleRoadmapTaskCompletion,
  updateCalendarEvent,
} from '../lib/firestore-service.ts';
import { cn, toDateKey } from '../lib/utils.ts';

interface CalendarViewProps {
  uid: string;
  events: CalendarEvent[];
  roadmapTasks: RoadmapTask[];
  weeklyHours: number;
  onDataChanged: () => Promise<void>;
}

type CalMode = 'month' | 'week' | 'day';

export function CalendarView({
  uid,
  events,
  roadmapTasks,
  weeklyHours,
  onDataChanged,
}: CalendarViewProps) {
  const [mode, setMode] = useState<CalMode>('month');
  const [cursorDate, setCursorDate] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newTime, setNewTime] = useState('18:00');
  const [newDuration, setNewDuration] = useState(60);
  const [newType, setNewType] = useState<EventType>('study');
  const [newNotes, setNewNotes] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('');
  const [error, setError] = useState<string | null>(null);

  const selectedKey = toDateKey(selectedDate);
  const dailyTargetMinutes = Math.max(45, Math.round((weeklyHours * 60) / 5));

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    events.forEach((ev) => {
      const list = map.get(ev.dateKey) || [];
      list.push(ev);
      map.set(ev.dateKey, list);
    });
    map.forEach((list) => list.sort((a, b) => a.startTime.localeCompare(b.startTime)));
    return map;
  }, [events]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate));
    const end = endOfWeek(endOfMonth(cursorDate));
    const out: Date[] = [];
    let d = start;
    while (d <= end) {
      out.push(d);
      d = addDays(d, 1);
    }
    return out;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursorDate]);

  const selectedEvents = eventsByDate.get(selectedKey) || [];
  const selectedDoneMinutes = selectedEvents
    .filter((e) => e.status === 'completed')
    .reduce((sum, e) => sum + e.durationMinutes, 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setError(null);
    try {
      await createCalendarEvent(uid, {
        title: newTitle.trim(),
        topic: newTopic.trim() || 'Self-study',
        dateKey: selectedKey,
        startTime: newTime,
        durationMinutes: Math.max(15, Math.min(300, newDuration)),
        status: 'pending',
        eventType: newType,
        notes: newNotes.trim(),
      });
      setNewTitle('');
      setNewTopic('');
      setNewNotes('');
      setShowAddForm(false);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save session.');
    }
  };

  const handleToggleEvent = async (ev: CalendarEvent) => {
    try {
      const nextStatus = ev.status === 'completed' ? 'pending' : 'completed';
      const linkedTask = ev.taskId ? roadmapTasks.find((t) => t.id === ev.taskId) : undefined;
      if (linkedTask) {
        const siblings = roadmapTasks.filter((t) => t.roadmapId === linkedTask.roadmapId);
        const nextCount = siblings.filter((t) =>
          t.id === linkedTask.id ? nextStatus === 'completed' : t.completed
        ).length;
        await toggleRoadmapTaskCompletion(uid, linkedTask, nextStatus === 'completed', nextCount, ev.id);
      } else {
        await updateCalendarEvent(uid, ev.id, { status: nextStatus });
      }
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update session.');
    }
  };

  const handleSaveReschedule = async (ev: CalendarEvent) => {
    if (!reschedDate) return;
    try {
      await rescheduleTaskAndEvent(uid, ev.id, reschedDate, reschedTime || ev.startTime, ev.taskId);
      setEditingId(null);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reschedule session.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCalendarEvent(uid, id);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete session.');
    }
  };

  const handlePrev = () => {
    if (mode === 'month') setCursorDate((d) => subMonths(d, 1));
    else if (mode === 'week') setCursorDate((d) => addDays(d, -7));
    else {
      const next = addDays(selectedDate, -1);
      setSelectedDate(next);
      setCursorDate(next);
    }
  };

  const handleNext = () => {
    if (mode === 'month') setCursorDate((d) => addMonths(d, 1));
    else if (mode === 'week') setCursorDate((d) => addDays(d, 7));
    else {
      const next = addDays(selectedDate, 1);
      setSelectedDate(next);
      setCursorDate(next);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {/* Calendar Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous period"
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next period"
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            {mode === 'day' ? format(selectedDate, 'MMMM d, yyyy') : format(cursorDate, 'MMMM yyyy')}
          </h2>
          <button
            type="button"
            onClick={() => {
              const today = new Date();
              setCursorDate(today);
              setSelectedDate(today);
            }}
            className="text-xs font-medium text-[#1D4ED8] hover:underline ml-1"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['month', 'week', 'day'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cn(
                  'px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors',
                  mode === m ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
                )}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Schedule Session
          </button>
        </div>
      </div>

      {/* Add Form */}
      {showAddForm && (
        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <p className="text-sm font-semibold text-[#0F172A]">Add study activity for {selectedKey}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              placeholder="Session title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
              maxLength={180}
              className="lg:col-span-2 h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
            <input
              type="text"
              placeholder="Topic"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              maxLength={100}
              className="h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="h-10 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as EventType)}
              className="h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              <option value="study">Study</option>
              <option value="practice">Practice</option>
              <option value="project">Project</option>
              <option value="assessment">Assessment</option>
              <option value="deadline">Deadline</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="number"
              min={15}
              max={300}
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value) || 60)}
              aria-label="Duration in minutes"
              className="w-28 h-9 px-3 text-xs font-mono border border-slate-200 rounded-lg"
            />
            <span className="text-xs text-slate-500">minutes</span>
            <input
              type="text"
              placeholder="Optional notes..."
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="flex-1 min-w-[200px] h-9 px-3 text-xs border border-slate-200 rounded-lg"
            />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0F172A] text-white rounded-lg hover:bg-slate-800">
              Save
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Calendar Grid */}
        <div className={cn('bg-white border border-slate-200 rounded-xl overflow-hidden', mode === 'day' ? 'lg:col-span-12' : 'lg:col-span-8')}>
          {mode === 'month' && (
            <>
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-medium text-slate-500">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                  <div key={day} className="py-2.5">{day}</div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((day) => {
                  const key = toDateKey(day);
                  const list = eventsByDate.get(key) || [];
                  const isToday = isSameDay(day, new Date());
                  const isSelected = isSameDay(day, selectedDate);
                  const inMonth = isSameMonth(day, cursorDate);
                  const hasDeadline = list.some((e) => e.eventType === 'deadline' && e.status === 'pending');

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      className={cn(
                        'min-h-[88px] p-2 border-r border-b border-slate-100 text-left flex flex-col transition-colors',
                        !inMonth && 'bg-slate-50/70 text-slate-400',
                        isSelected && 'bg-[#EFF6FF] ring-1 ring-inset ring-[#1D4ED8]',
                        !isSelected && 'hover:bg-slate-50'
                      )}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span
                          className={cn(
                            'font-mono tabular-nums text-xs font-medium',
                            isToday ? 'text-[#1D4ED8] font-bold' : inMonth ? 'text-[#0F172A]' : 'text-slate-400'
                          )}
                        >
                          {format(day, 'd')}
                        </span>
                        {hasDeadline && (
                          <span className="text-[10px] font-semibold text-rose-700">Due</span>
                        )}
                      </div>
                      <div className="space-y-1 w-full">
                        {list.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className={cn(
                              'text-[10px] px-1.5 py-0.5 rounded truncate',
                              ev.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-800 line-through'
                                : ev.eventType === 'deadline'
                                ? 'bg-rose-50 text-rose-800'
                                : 'bg-slate-100 text-slate-800'
                            )}
                          >
                            {ev.title}
                          </div>
                        ))}
                        {list.length > 2 && (
                          <p className="text-[10px] text-slate-500 pl-1 tabular-nums">+{list.length - 2} more</p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {mode === 'week' && (
            <div className="grid grid-cols-1 sm:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              {weekDays.map((day) => {
                const key = toDateKey(day);
                const list = eventsByDate.get(key) || [];
                const isSelected = isSameDay(day, selectedDate);
                return (
                  <div
                    key={key}
                    onClick={() => setSelectedDate(day)}
                    className={cn('p-3 min-h-[260px] cursor-pointer', isSelected && 'bg-[#EFF6FF]/60')}
                  >
                    <p className="text-xs text-slate-500">{format(day, 'EEE')}</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#0F172A] mb-3">
                      {format(day, 'MMM d')}
                    </p>
                    <div className="space-y-2">
                      {list.map((ev) => (
                        <div
                          key={ev.id}
                          className={cn(
                            'p-2 rounded-md border text-xs',
                            ev.status === 'completed'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-white border-slate-200 text-slate-800'
                          )}
                        >
                          <p className="font-medium truncate">{ev.title}</p>
                          <p className="text-[10px] text-slate-500 font-mono tabular-nums mt-0.5">
                            {ev.startTime} · {ev.durationMinutes}m
                          </p>
                        </div>
                      ))}
                      {list.length === 0 && <p className="text-[11px] text-slate-400">Open</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {mode === 'day' && (
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">
                    Schedule for {format(selectedDate, 'EEEE, MMMM d, yyyy')}
                  </h3>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    Daily target: {dailyTargetMinutes} min · Completed today: {selectedDoneMinutes} min
                  </p>
                </div>
              </div>
              {selectedEvents.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">No study activities scheduled for this date.</p>
              ) : (
                <ul className="space-y-3">
                  {selectedEvents.map((ev) => (
                    <li key={ev.id} className="p-4 border border-slate-200 rounded-lg flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <button type="button" onClick={() => handleToggleEvent(ev)} className="mt-0.5 shrink-0">
                          {ev.status === 'completed' ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                          ) : (
                            <Circle className="w-5 h-5 text-slate-300" />
                          )}
                        </button>
                        <div>
                          <p className={cn('text-sm font-semibold', ev.status === 'completed' && 'line-through text-slate-400')}>
                            {ev.title}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {ev.startTime} · {ev.durationMinutes} min · {ev.eventType} · {ev.topic}
                          </p>
                          {ev.notes && <p className="text-xs text-slate-600 mt-1.5">{ev.notes}</p>}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        aria-label="Delete session"
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Selected Day Agenda Sidebar */}
        {mode !== 'day' && (
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit">
            <div>
              <p className="text-xs font-medium text-[#1D4ED8]">{format(selectedDate, 'EEEE')}</p>
              <h3 className="font-display text-lg font-bold text-[#0F172A]">
                {format(selectedDate, 'MMMM d, yyyy')}
              </h3>
              <div className="mt-3">
                <div className="flex justify-between text-xs text-slate-500 mb-1 tabular-nums">
                  <span>Daily Study Target</span>
                  <span>{selectedDoneMinutes}/{dailyTargetMinutes} min</span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1D4ED8] rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.round((selectedDoneMinutes / dailyTargetMinutes) * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            {selectedEvents.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
                No tasks scheduled on this day. Click "Schedule Session" to add one.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {selectedEvents.map((ev) => (
                  <li key={ev.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <button type="button" onClick={() => handleToggleEvent(ev)} className="mt-0.5 shrink-0">
                        {ev.status === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-300" />
                        )}
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className={cn('text-sm font-medium', ev.status === 'completed' ? 'line-through text-slate-400' : 'text-[#0F172A]')}>
                          {ev.title}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                          {ev.startTime} · {ev.durationMinutes} min · {ev.eventType}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        aria-label="Delete session"
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {editingId === ev.id ? (
                      <div className="pl-6 flex flex-wrap items-center gap-2">
                        <input
                          type="date"
                          value={reschedDate}
                          onChange={(e) => setReschedDate(e.target.value)}
                          className="h-8 px-2 text-xs border border-slate-200 rounded-md"
                        />
                        <input
                          type="time"
                          value={reschedTime}
                          onChange={(e) => setReschedTime(e.target.value)}
                          className="h-8 px-2 text-xs border border-slate-200 rounded-md"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveReschedule(ev)}
                          className="px-2.5 py-1 text-xs font-semibold bg-[#0F172A] text-white rounded-md"
                        >
                          Move
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="text-xs text-slate-500 hover:underline"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(ev.id);
                          setReschedDate(ev.dateKey);
                          setReschedTime(ev.startTime);
                        }}
                        className="pl-6 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                      >
                        Reschedule
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
