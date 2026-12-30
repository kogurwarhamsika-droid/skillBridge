import { useState } from 'react';
import { Check, CheckCircle2, LogOut } from 'lucide-react';
import type { CodingLanguage, DifficultyLevel, UserProfile } from '../lib/types.ts';
import { DOMAINS, LANGUAGE_LABELS, SCORE_THRESHOLDS } from '../lib/domains.ts';
import { updateUserProfile } from '../lib/firestore-service.ts';
import { cn } from '../lib/utils.ts';

interface ProfileViewProps {
  profile: UserProfile;
  onProfileUpdated: (patch: Partial<UserProfile>) => void;
  onLogout: () => Promise<void>;
}

export function ProfileView({ profile, onProfileUpdated, onLogout }: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [targetRole, setTargetRole] = useState(profile.targetRole || '');
  const [selectedDomains, setSelectedDomains] = useState<string[]>(profile.selectedDomains || []);
  const [weeklyHours, setWeeklyHours] = useState(profile.weeklyHours || 8);
  const [preferredDifficulty, setPreferredDifficulty] = useState<DifficultyLevel>(
    profile.preferredDifficulty || 'Adaptive'
  );
  const [preferredLanguage, setPreferredLanguage] = useState<CodingLanguage>(
    profile.preferredLanguage || 'python'
  );

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDomain = (id: string) => {
    setSelectedDomains((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 6)
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    setError(null);
    setSavedMsg(false);
    try {
      const patch = {
        displayName: displayName.trim().slice(0, 120),
        targetRole: targetRole.trim().slice(0, 120),
        selectedDomains: selectedDomains.length > 0 ? selectedDomains : ['web-development'],
        weeklyHours: Math.min(50, Math.max(2, Number(weeklyHours) || 8)),
        preferredDifficulty,
        preferredLanguage,
      };
      await updateUserProfile(profile.uid, patch);
      onProfileUpdated(patch);
      setSavedMsg(true);
      window.setTimeout(() => setSavedMsg(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
          {profile.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center font-display text-lg font-bold text-slate-700">
              {(profile.displayName || 'S').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">{profile.displayName}</h2>
            <p className="text-xs text-slate-500">{profile.email}</p>
          </div>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-lg px-4 py-2.5 text-sm">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg px-4 py-2.5 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            Preferences saved to your account.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={120}
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label htmlFor="prof-role" className="block text-xs font-medium text-slate-700 mb-1.5">
              Target Career Role
            </label>
            <input
              id="prof-role"
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              maxLength={120}
              placeholder="e.g., Backend Engineer"
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label htmlFor="prof-lang" className="block text-xs font-medium text-slate-700 mb-1.5">
              Default Coding Language
            </label>
            <select
              id="prof-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as CodingLanguage)}
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              {(Object.keys(LANGUAGE_LABELS) as CodingLanguage[]).map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="prof-hours" className="block text-xs font-medium text-slate-700 mb-1.5">
              Weekly Study Hours Target
            </label>
            <input
              id="prof-hours"
              type="number"
              min={2}
              max={50}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value) || 8)}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>
          <div>
            <label htmlFor="prof-diff" className="block text-xs font-medium text-slate-700 mb-1.5">
              Default Assessment Difficulty
            </label>
            <select
              id="prof-diff"
              value={preferredDifficulty}
              onChange={(e) => setPreferredDifficulty(e.target.value as DifficultyLevel)}
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            >
              <option value="Adaptive">Adaptive</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-700 mb-2">Selected Career Domains (up to 6)</p>
          <div className="flex flex-wrap gap-2">
            {DOMAINS.map((d) => {
              const active = selectedDomains.includes(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleDomain(d.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors',
                    active
                      ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#1E3A8A]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {active && <Check className="w-3 h-3" />}
                  {d.shortName}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </form>

      {/* Transparent Evaluation Rubric Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="font-display text-base font-semibold text-[#0F172A] mb-2">
          Assessment Classification Rubric
        </h3>
        <p className="text-xs text-slate-600 mb-4">
          All attempts use an equal 50% MCQ accuracy and 50% coding evaluation score with fixed thresholds.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
            <p className="font-semibold text-rose-800">Beginner</p>
            <p className="font-mono tabular-nums text-rose-700 mt-0.5">0% – {SCORE_THRESHOLDS.average - 1}%</p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
            <p className="font-semibold text-amber-900">Average</p>
            <p className="font-mono tabular-nums text-amber-800 mt-0.5">{SCORE_THRESHOLDS.average}% – {SCORE_THRESHOLDS.good - 1}%</p>
          </div>
          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
            <p className="font-semibold text-blue-900">Good</p>
            <p className="font-mono tabular-nums text-blue-800 mt-0.5">{SCORE_THRESHOLDS.good}% – {SCORE_THRESHOLDS.pro - 1}%</p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
            <p className="font-semibold text-emerald-900">Pro</p>
            <p className="font-mono tabular-nums text-emerald-800 mt-0.5">{SCORE_THRESHOLDS.pro}% – 100%</p>
          </div>
        </div>
      </div>
    </div>
  );
}
