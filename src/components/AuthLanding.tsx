import { useState } from 'react';
import { ArrowRight, CalendarClock, CheckSquare, MessageSquare, BarChart3 } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

const HERO_IMAGE_URL = '/src/assets/images/lifeflow_workspace_hero_1798462926964.jpg';

export function AuthLanding() {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  async function handleSignIn() {
    setError('');
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Clean 3-zone Top Bar */}
      <header className="w-full border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-lg font-semibold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 font-display">
            LifeFlow AI
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <a href="#capabilities" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#workflow" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
          </nav>
          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Signing in...' : 'Sign In'}
          </button>
        </div>
      </header>

      {/* Main Hero Split */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-12 lg:py-16 space-y-16">
        <section className="grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-[#1D4ED8]">
              Personal &amp; Professional Productivity Agent
            </p>
            <h1 className="text-4xl lg:text-5xl font-semibold tracking-tight text-[#0F172A] leading-[1.12] max-w-xl">
              Organize tasks, clarify priorities, and adapt your day smoothly.
            </h1>
            <p className="text-base text-[#475569] leading-relaxed max-w-lg">
              LifeFlow AI helps students, employees, freelancers, business owners, and
              homemakers turn real deadlines and durations into clear, conflict-free daily
              schedules that adjust automatically when plans change.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-[#64748B]">
                Tasks &amp; schedules persist privately in your account.
              </span>
            </div>

            {error && (
              <p className="text-sm text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 max-w-lg">
                {error}
              </p>
            )}
          </div>

          <div className="lg:col-span-6 min-h-[300px] lg:min-h-[420px]">
            <div className="h-full w-full rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#E2E8F0]">
              {!imgFailed ? (
                <img
                  src={HERO_IMAGE_URL}
                  alt="Calm minimalist daylight desk workspace representing focused daily planning"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#F1F5F9] via-[#E2E8F0] to-[#CBD5E1] flex flex-col items-center justify-center p-10 text-center space-y-3">
                  <CalendarClock className="w-10 h-10 text-[#1D4ED8]" />
                  <p className="text-lg font-semibold text-[#0F172A]">LifeFlow AI Workspace</p>
                  <p className="text-sm text-[#475569] max-w-xs">
                    Structured priorities, adaptive time blocks, and real progress insights.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 4-column Capability Strip */}
        <section id="capabilities" className="border-t border-[#E2E8F0] pt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-2">
            <CheckSquare className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Smart Tasks &amp; Overdue Alerts</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Manage personal and professional work with clear deadlines, durations, and instant overdue tracking.
            </p>
          </div>
          <div className="space-y-2">
            <CalendarClock className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Intelligent Scheduling</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Generate non-overlapping daily plans and adaptively reschedule when you miss a time block.
            </p>
          </div>
          <div className="space-y-2">
            <MessageSquare className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Action-Taking Assistant</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Ask natural questions grounded in your real tasks and confirm proposed actions with one click.
            </p>
          </div>
          <div className="space-y-2">
            <BarChart3 className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Honest Insights</h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              Track daily and weekly completion progress from real database records with clear charts.
            </p>
          </div>
        </section>

        {/* Simple Agent Workflow Overview */}
        <section id="workflow" className="border-t border-[#E2E8F0] pt-10 grid md:grid-cols-3 gap-8">
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-[#64748B] tabular-nums">01</p>
            <h3 className="text-base font-semibold text-[#0F172A]">Analyze Real Context</h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Gemini evaluates task descriptions, deadlines, urgency, and duration against your available time.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-[#64748B] tabular-nums">02</p>
            <h3 className="text-base font-semibold text-[#0F172A]">Decide &amp; Propose</h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              The agent calls structured tools to prioritize, schedule, or modify tasks with transparent explanations.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-[#64748B] tabular-nums">03</p>
            <h3 className="text-base font-semibold text-[#0F172A]">Confirm &amp; Persist</h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Review changes before saving. Everything persists cleanly in Firestore across refreshes and devices.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>LifeFlow AI · Universal Productivity Agent</span>
          <span>Powered by structured task reasoning &amp; persistent cloud storage</span>
        </div>
      </footer>
    </div>
  );
}
