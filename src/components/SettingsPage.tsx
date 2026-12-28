import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Database,
  Loader2,
  Save,
} from 'lucide-react';
import {
  USER_ROLES,
  type SystemInfoResponse,
  type UserProfile,
  type UserRole,
} from '../types/lifeflow';
import { fetchSystemInfo } from '../lib/api';

interface SettingsPageProps {
  profile: UserProfile;
  userEmail: string;
  onSavePreferences: (prefs: {
    displayName: string;
    userRole: UserRole;
    defaultStartTime: string;
    defaultEndTime: string;
    breakMinutes: number;
  }) => Promise<void>;
  onLoadDemoData: () => Promise<void>;
  loadingDemo: boolean;
  onRunScenarioPrompt: (prompt: string) => void;
}

export function SettingsPage({
  profile,
  userEmail,
  onSavePreferences,
  onLoadDemoData,
  loadingDemo,
  onRunScenarioPrompt,
}: SettingsPageProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [userRole, setUserRole] = useState<UserRole>(profile.userRole);
  const [defaultStartTime, setDefaultStartTime] = useState(profile.defaultStartTime);
  const [defaultEndTime, setDefaultEndTime] = useState(profile.defaultEndTime);
  const [breakMinutes, setBreakMinutes] = useState(profile.breakMinutes);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');

  const [sysInfo, setSysInfo] = useState<SystemInfoResponse | null>(null);
  const [sysError, setSysError] = useState('');

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUserRole(profile.userRole);
    setDefaultStartTime(profile.defaultStartTime);
    setDefaultEndTime(profile.defaultEndTime);
    setBreakMinutes(profile.breakMinutes);
  }, [profile]);

  useEffect(() => {
    fetchSystemInfo()
      .then(setSysInfo)
      .catch((err) => setSysError(err instanceof Error ? err.message : 'Unable to load agent spec.'));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSavedNotice('');
    if (!displayName.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    if (defaultEndTime <= defaultStartTime) {
      setError('Default workday end time must be later than start time.');
      return;
    }
    setSaving(true);
    try {
      await onSavePreferences({
        displayName,
        userRole,
        defaultStartTime,
        defaultEndTime,
        breakMinutes: Number(breakMinutes),
      });
      setSavedNotice('Preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* User & Scheduling Preferences */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Account &amp; Schedule Preferences</h2>
          <p className="text-xs text-[#64748B]">
            Signed in as {userEmail}. These preferences personalize AI scheduling and priority advice.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pref-name" className="block text-xs font-medium text-[#334155] mb-1">
                Display name
              </label>
              <input
                id="pref-name"
                type="text"
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="pref-role" className="block text-xs font-medium text-[#334155] mb-1">
                Your role (tailors AI reasoning)
              </label>
              <select
                id="pref-role"
                value={userRole}
                onChange={(e) => setUserRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              >
                {USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="pref-start" className="block text-xs font-medium text-[#334155] mb-1">
                Default start
              </label>
              <input
                id="pref-start"
                type="time"
                value={defaultStartTime}
                onChange={(e) => setDefaultStartTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="pref-end" className="block text-xs font-medium text-[#334155] mb-1">
                Default end
              </label>
              <input
                id="pref-end"
                type="time"
                value={defaultEndTime}
                onChange={(e) => setDefaultEndTime(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="pref-break" className="block text-xs font-medium text-[#334155] mb-1">
                Break buffer (min)
              </label>
              <input
                id="pref-break"
                type="number"
                min={0}
                max={60}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
          {savedNotice && (
            <p className="text-xs text-[#15803D] inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {savedNotice}
            </p>
          )}

          <div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </section>

      {/* Optional Demo Data */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-lg">
          <h2 className="text-base font-semibold text-[#0F172A]">Optional Sample Demo Tasks</h2>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Adds 7 realistic personal and professional tasks (including one overdue task) so you can
            demonstrate prioritization, scheduling, and adaptive rescheduling right away.
          </p>
        </div>
        <button
          type="button"
          onClick={onLoadDemoData}
          disabled={loadingDemo}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg hover:bg-[#F1F5F9] disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          {loadingDemo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
          {loadingDemo ? 'Loading...' : 'Load Sample Tasks'}
        </button>
      </section>

      {/* Academic Assignment Guide & Agent Documentation */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#1D4ED8]" />
          <h2 className="text-base font-semibold text-[#0F172A]">
            AI Agent Architecture &amp; Evaluation Guide
          </h2>
        </div>

        {sysError && <p className="text-xs text-[#B91C1C]">{sysError}</p>}

        {sysInfo && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-[#0F172A]">Purpose</p>
                <p className="text-[#475569] leading-relaxed">{sysInfo.purpose}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-[#0F172A]">Target Users &amp; Model</p>
                <p className="text-[#475569] leading-relaxed">
                  {sysInfo.targetUsers} Active server-side model:{' '}
                  <span className="font-mono text-[#0F172A]">{sysInfo.model}</span>.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#0F172A]">7-Step Agent Workflow</p>
              <ol className="space-y-1 text-xs text-[#475569] list-none">
                {sysInfo.workflowSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#0F172A]">System Prompt (Live Backend)</p>
              <pre className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-mono text-[#334155] whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                {sysInfo.systemPrompt}
              </pre>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#0F172A]">
                Three Test Scenarios (Including Edge Case)
              </p>
              <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-lg">
                {sysInfo.testScenarios.map((sc) => (
                  <div key={sc.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {sc.title}{' '}
                        <span className="text-xs font-normal text-[#64748B]">
                          · {sc.category}
                        </span>
                      </p>
                      <p className="text-xs text-[#475569]">{sc.description}</p>
                      <p className="text-xs text-[#334155]">
                        Prompt: <span className="font-mono">&ldquo;{sc.samplePrompt}&rdquo;</span>
                      </p>
                      <p className="text-xs text-[#64748B]">Expected: {sc.expectedAgentBehavior}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRunScenarioPrompt(sc.samplePrompt)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] rounded-lg hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Run in Assistant
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
