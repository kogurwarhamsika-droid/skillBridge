import { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Layers, CalendarDays, MessageSquare, Code2, Target } from 'lucide-react';
import { DOMAINS } from '../lib/domains.ts';

interface LandingPageProps {
  onGetStarted: () => void;
  signingIn: boolean;
  authError: string | null;
}

const HERO_IMG = '/src/assets/images/hero_skillbridge_workspace_1798611951443.jpg';
const CODE_IMG = '/src/assets/images/feature_code_assessment_1798611951895.jpg';
const ROADMAP_IMG = '/src/assets/images/feature_career_roadmap_1798611952199.jpg';

const HOW_IT_WORKS = [
  {
    index: '01.',
    title: 'Select technical domains & duration',
    description:
      'Choose one or more domains—from Data Structures to Cloud Computing—pick focus subtopics, and set a timed session of 30 minutes or longer.',
  },
  {
    index: '02.',
    title: 'Complete 10 MCQs & 2 coding challenges',
    description:
      'Answer conceptual questions alongside two practical programming problems inside a syntax-highlighted editor supporting Python, JavaScript, Java, C++, and C.',
  },
  {
    index: '03.',
    title: 'Receive transparent, scored evaluation',
    description:
      'MCQs are checked deterministically against verified answers, while coding solutions are graded on test cases, edge cases, and code quality for a clear Beginner-to-Pro level.',
  },
  {
    index: '04.',
    title: 'Bridge gaps with roadmaps & schedules',
    description:
      'Compare your verified skills against any job description, generate an ordered learning roadmap with real resources, and track every session on your calendar.',
  },
];

const RUBRIC_ROWS = [
  { level: 'Beginner', range: '0% – 39%', signal: 'Needs Fundamentals', guidance: 'Build core vocabulary, mental models, and guided exercises before advancing.' },
  { level: 'Average', range: '40% – 64%', signal: 'Developing', guidance: 'Grasps core concepts; focus on edge cases, problem decomposition, and consistency.' },
  { level: 'Good', range: '65% – 84%', signal: 'Job-Ready Foundation', guidance: 'Demonstrates solid reasoning and working implementations across standard scenarios.' },
  { level: 'Pro', range: '85% – 100%', signal: 'Advanced Mastery', guidance: 'Writes clean, edge-case-safe solutions and connects concepts across domains.' },
];

export function LandingPage({ onGetStarted, signingIn, authError }: LandingPageProps) {
  const [heroErr, setHeroErr] = useState(false);
  const [codeErr, setCodeErr] = useState(false);
  const [roadmapErr, setRoadmapErr] = useState(false);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Exact 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            SkillBridge
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#features" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#domains" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Domains
            </a>
            <a href="#rubric" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">
              Scoring Rubric
            </a>
          </nav>

          <button
            type="button"
            onClick={onGetStarted}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-medium bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Get Started'}
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-[#1D4ED8] mb-3">
                Personalised Learning Gap Identifier
              </p>
              <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] font-bold tracking-tight text-[#0F172A] mb-5">
                Measure where your skills stand. Map the fastest path to your target role.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                SkillBridge pairs timed MCQ and coding assessments with job-description gap analysis,
                structured study roadmaps, an interactive calendar, and a data-grounded mentor—saved
                privately to your student account.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onGetStarted}
                  disabled={signingIn}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#1D4ED8] text-white rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {signingIn ? 'Connecting Google...' : 'Continue with Google'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#how-it-works"
                  className="inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium text-slate-700 hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
                >
                  See how assessments work
                </a>
              </div>

              {authError && (
                <p className="mt-4 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
                  {authError}
                </p>
              )}

              <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
                <span>11 Technical Domains</span>
                <span aria-hidden="true">·</span>
                <span>10 MCQs + 2 Coding Problems</span>
                <span aria-hidden="true">·</span>
                <span>50/50 Transparent Rubric</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {!heroErr ? (
                  <img
                    src={HERO_IMG}
                    alt="Sunlit computer science study workspace showing a laptop with clean code"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-10 bg-slate-100 text-slate-500">
                    <Compass className="w-10 h-10 mb-3 text-[#1D4ED8]" />
                    <p className="font-display text-lg font-semibold text-slate-800">SkillBridge Workspace</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-column summary strip below hero */}
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">10 + 2</p>
              <p className="text-sm text-slate-600 mt-1">MCQs and coding tasks per attempt</p>
            </div>
            <div className="p-5">
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">30 min</p>
              <p className="text-sm text-slate-600 mt-1">Minimum timed assessment window</p>
            </div>
            <div className="p-5">
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">5 Langs</p>
              <p className="text-sm text-slate-600 mt-1">Python, JS, Java, C++, and C</p>
            </div>
            <div className="p-5">
              <p className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">4 Tiers</p>
              <p className="text-sm text-slate-600 mt-1">Beginner, Average, Good, and Pro</p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="bg-white border-y border-slate-200 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-sm font-medium text-[#1D4ED8] mb-2">How It Works</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
                A disciplined loop from diagnosis to readiness
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {HOW_IT_WORKS.map((step) => (
                <div key={step.index} className="pt-5 border-t border-slate-200">
                  <p className="font-mono tabular-nums text-sm font-medium text-[#1D4ED8] mb-2">
                    {step.index}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#0F172A] mb-2">
                    {step.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{step.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Feature Showcase */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-sm font-medium text-[#1D4ED8] mb-2">Platform Capabilities</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
              Built for evidence-based technical growth
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                {!codeErr ? (
                  <img
                    src={CODE_IMG}
                    alt="Laptop running structured code beside algorithm sketches on graph paper"
                    referrerPolicy="no-referrer"
                    onError={() => setCodeErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-100">
                    <Code2 className="w-10 h-10 text-slate-400" />
                  </div>
                )}
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#0F172A] mb-2">
                    Dynamic Skill Assessment Studio
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Every attempt generates fresh questions tailored to your selected domains and
                    subtopics. Navigate freely across 10 MCQs, run code against sample test cases
                    in 5 languages, track the countdown timer, and receive detailed edge-case
                    feedback with partial marks on submit.
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Auto-saved drafts</span>
                  <span aria-hidden="true">·</span>
                  <span>Auto-submit at 00:00</span>
                  <span aria-hidden="true">·</span>
                  <span>Attempt comparison</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                {!roadmapErr ? (
                  <img
                    src={ROADMAP_IMG}
                    alt="Minimal study desk overlooking campus trees with tablet and notebook"
                    referrerPolicy="no-referrer"
                    onError={() => setRoadmapErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-100">
                    <Target className="w-10 h-10 text-slate-400" />
                  </div>
                )}
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#0F172A] mb-2">
                    Job Description Gap Analysis
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Paste any target job posting to extract required technical and soft skills,
                    benchmark them against your verified assessment records, and separate Skills You
                    Have, Skills to Improve, and Missing Skills with a weighted readiness score.
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                  <span>Save multiple roles</span>
                  <span aria-hidden="true">·</span>
                  <span>Weighted readiness %</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
              <Layers className="w-5 h-5 text-[#1D4ED8] mb-3" />
              <h3 className="font-display text-lg font-semibold text-[#0F172A] mb-2">
                Phased Learning Roadmaps
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Move logically from fundamentals to mini-projects using genuine documentation,
                free courses, practice sites, and YouTube tutorials tied directly to your weak topics.
              </p>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
              <CalendarDays className="w-5 h-5 text-[#1D4ED8] mb-3" />
              <h3 className="font-display text-lg font-semibold text-[#0F172A] mb-2">
                Synced Study Calendar
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Generated roadmap tasks distribute automatically across your weekly study hours.
                Switch between month, week, and day views, reschedule dates, and check off sessions.
              </p>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
              <MessageSquare className="w-5 h-5 text-[#1D4ED8] mb-3" />
              <h3 className="font-display text-lg font-semibold text-[#0F172A] mb-2">
                SkillBridge AI Assistant
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Ask what to revise today, why a domain scored low, or how ready you are for a
                role. Responses stay grounded strictly in your saved progress and assessment records.
              </p>
            </div>
          </div>
        </section>

        {/* Technical Domains */}
        <section id="domains" className="bg-white border-y border-slate-200 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <p className="text-sm font-medium text-[#1D4ED8] mb-2">Coverage</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
                11 core computer science & engineering domains
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-slate-200">
              {DOMAINS.map((domain) => (
                <div
                  key={domain.id}
                  className="p-5 border-r border-b border-slate-200 bg-white"
                >
                  <h3 className="font-display text-base font-semibold text-[#0F172A] mb-1.5">
                    {domain.name}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mb-2.5">
                    {domain.description}
                  </p>
                  <p className="text-xs text-slate-400">
                    {domain.subtopics.slice(0, 3).join(' · ')}
                  </p>
                </div>
              ))}
              <div className="p-5 border-r border-b border-slate-200 bg-[#F8FAFC] flex flex-col justify-center">
                <p className="text-sm font-medium text-[#0F172A] mb-2">Multi-domain exams supported</p>
                <p className="text-xs text-slate-600 leading-relaxed mb-4">
                  Combine domains in a single assessment to mirror real full-stack, data, or systems interviews.
                </p>
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF]"
                >
                  Start an assessment
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Transparent Scoring Rubric */}
        <section id="rubric" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl mb-10">
            <p className="text-sm font-medium text-[#1D4ED8] mb-2">Transparent Evaluation</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#0F172A] mb-3">
              Classified by evidence, never subjective guesswork
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every assessment calculates an overall score using an equal 50% MCQ accuracy and 50%
              coding evaluation rubric. Thresholds remain fixed and transparent across every retake.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-5">Skill Level</th>
                  <th className="py-3.5 px-5">Overall Score Band</th>
                  <th className="py-3.5 px-5">Readiness Signal</th>
                  <th className="py-3.5 px-5">Recommended Focus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {RUBRIC_ROWS.map((row) => (
                  <tr key={row.level} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-5 font-semibold text-[#0F172A]">{row.level}</td>
                    <td className="py-3.5 px-5 font-mono tabular-nums text-slate-700">{row.range}</td>
                    <td className="py-3.5 px-5 text-slate-700">{row.signal}</td>
                    <td className="py-3.5 px-5 text-slate-600">{row.guidance}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="max-w-7xl mx-auto px-6 pb-20">
          <div className="bg-[#0F172A] text-white rounded-2xl px-8 py-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="max-w-xl">
              <h2 className="font-display text-3xl font-bold tracking-tight mb-3">
                Ready to see your exact skill baseline?
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Sign in with your Google account to save assessment attempts, track improvement
                between retakes, and keep your career roadmap synchronized across devices.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Private student records
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Genuine learning resource links
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Full retake history
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              disabled={signingIn}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-white text-[#0F172A] rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {signingIn ? 'Signing in...' : 'Start with Google'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-bold text-[#0F172A]">SkillBridge</span>
            <span aria-hidden="true">·</span>
            <span>Personalised Learning Gap Identifier</span>
          </div>
          <div className="flex items-center gap-5">
            <a href="#how-it-works" className="hover:text-[#0F172A]">How It Works</a>
            <a href="#features" className="hover:text-[#0F172A]">Features</a>
            <a href="#domains" className="hover:text-[#0F172A]">Domains</a>
            <a href="#rubric" className="hover:text-[#0F172A]">Rubric</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
