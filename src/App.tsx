import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { AppShell } from './components/AppShell.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { AssessmentView } from './components/AssessmentView.tsx';
import { SkillsView } from './components/SkillsView.tsx';
import { CareerGapView } from './components/CareerGapView.tsx';
import { RoadmapView } from './components/RoadmapView.tsx';
import { CalendarView } from './components/CalendarView.tsx';
import { ChatbotView } from './components/ChatbotView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import {
  fetchAssessments,
  fetchCalendarEvents,
  fetchCareerAnalyses,
  fetchChatMessages,
  fetchRoadmaps,
  fetchRoadmapTasks,
  fetchStudentSkills,
} from './lib/firestore-service.ts';
import type {
  Assessment,
  CalendarEvent,
  CareerAnalysis,
  ChatMessage,
  LearningRoadmap,
  NavSection,
  RoadmapTask,
  StudentSkill,
} from './lib/types.ts';

const PAGE_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  assessment: 'Skill Assessment',
  skills: 'My Skills',
  'career-gap': 'Career Gap Analysis',
  roadmap: 'Learning Roadmap',
  calendar: 'Study Calendar',
  chatbot: 'AI Assistant',
  profile: 'Profile & Settings',
};

function SkillBridgeApp() {
  const { user, profile, authReady, signingIn, authError, signInWithGoogle, logout, refreshProfile } =
    useAuth();

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [skills, setSkills] = useState<StudentSkill[]>([]);
  const [careerAnalyses, setCareerAnalyses] = useState<CareerAnalysis[]>([]);
  const [roadmaps, setRoadmaps] = useState<LearningRoadmap[]>([]);
  const [roadmapTasks, setRoadmapTasks] = useState<RoadmapTask[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [selectedAssessmentResult, setSelectedAssessmentResult] = useState<Assessment | null>(null);
  const [roadmapSeedIntent, setRoadmapSeedIntent] = useState<{
    targetRole: string;
    focusDomains: string[];
    weakAreas: string[];
    missingSkills: string[];
    sourceType: 'assessment' | 'career_gap';
  } | null>(null);

  const loadAllStudentData = useCallback(async (uid: string) => {
    setDataLoading(true);
    setDataError(null);
    try {
      const [
        fetchedAssessments,
        fetchedSkills,
        fetchedAnalyses,
        fetchedRoadmaps,
        fetchedTasks,
        fetchedEvents,
        fetchedMessages,
      ] = await Promise.all([
        fetchAssessments(uid),
        fetchStudentSkills(uid),
        fetchCareerAnalyses(uid),
        fetchRoadmaps(uid),
        fetchRoadmapTasks(uid),
        fetchCalendarEvents(uid),
        fetchChatMessages(uid),
      ]);
      setAssessments(fetchedAssessments);
      setSkills(fetchedSkills);
      setCareerAnalyses(fetchedAnalyses);
      setRoadmaps(fetchedRoadmaps);
      setRoadmapTasks(fetchedTasks);
      setCalendarEvents(fetchedEvents);
      setChatMessages(fetchedMessages);
    } catch (err) {
      console.error('Error loading workspace data:', err);
      setDataError('Could not load some saved records. Please refresh to retry.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user) {
      void loadAllStudentData(user.uid);
    }
  }, [authReady, user, loadAllStudentData]);

  const handleRefresh = useCallback(async () => {
    if (user) {
      await loadAllStudentData(user.uid);
    }
  }, [user, loadAllStudentData]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
          <p className="text-sm font-medium">Loading SkillBridge...</p>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <LandingPage
        onGetStarted={() => void signInWithGoogle()}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  return (
    <AppShell
      activeNav={activeNav}
      onSelectNav={(nav) => {
        if (nav !== 'assessment') setSelectedAssessmentResult(null);
        setActiveNav(nav);
      }}
      profile={profile}
      onLogout={() => void logout()}
      pageTitle={PAGE_TITLES[activeNav]}
    >
      {dataError && (
        <div className="mb-5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-4 py-3 text-sm">
          {dataError}
        </div>
      )}

      {dataLoading && assessments.length === 0 && skills.length === 0 && roadmaps.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-[#1D4ED8]" />
          <p className="text-sm">Loading your personal learning workspace...</p>
        </div>
      ) : (
        <>
          {activeNav === 'dashboard' && (
            <DashboardView
              profile={profile}
              assessments={assessments}
              skills={skills}
              careerAnalyses={careerAnalyses}
              roadmaps={roadmaps}
              roadmapTasks={roadmapTasks}
              calendarEvents={calendarEvents}
              onNavigate={setActiveNav}
              onViewAssessment={(a) => {
                setSelectedAssessmentResult(a);
                setActiveNav('assessment');
              }}
            />
          )}

          {activeNav === 'assessment' && (
            <AssessmentView
              uid={user.uid}
              defaultLanguage={profile.preferredLanguage || 'python'}
              defaultDomains={profile.selectedDomains || ['web-development']}
              assessments={assessments}
              selectedResult={selectedAssessmentResult}
              onClearSelectedResult={() => setSelectedAssessmentResult(null)}
              onDataChanged={handleRefresh}
              onCreateRoadmapFromGaps={(weakAreas, domains) => {
                setRoadmapSeedIntent({
                  targetRole: profile.targetRole || 'Software Developer',
                  focusDomains: domains,
                  weakAreas,
                  missingSkills: [],
                  sourceType: 'assessment',
                });
                setActiveNav('roadmap');
              }}
            />
          )}

          {activeNav === 'skills' && (
            <SkillsView
              skills={skills}
              assessments={assessments}
              onNavigate={setActiveNav}
            />
          )}

          {activeNav === 'career-gap' && (
            <CareerGapView
              uid={user.uid}
              defaultRole={profile.targetRole}
              skills={skills}
              analyses={careerAnalyses}
              onDataChanged={handleRefresh}
              onBuildRoadmapFromAnalysis={(role, missingSkills, improveSkills) => {
                setRoadmapSeedIntent({
                  targetRole: role,
                  focusDomains: profile.selectedDomains || [],
                  weakAreas: improveSkills,
                  missingSkills,
                  sourceType: 'career_gap',
                });
                setActiveNav('roadmap');
              }}
            />
          )}

          {activeNav === 'roadmap' && (
            <RoadmapView
              uid={user.uid}
              profile={profile}
              roadmaps={roadmaps}
              tasks={roadmapTasks}
              calendarEvents={calendarEvents}
              seedIntent={roadmapSeedIntent}
              onClearSeedIntent={() => setRoadmapSeedIntent(null)}
              onDataChanged={handleRefresh}
            />
          )}

          {activeNav === 'calendar' && (
            <CalendarView
              uid={user.uid}
              events={calendarEvents}
              roadmapTasks={roadmapTasks}
              weeklyHours={profile.weeklyHours || 8}
              onDataChanged={handleRefresh}
            />
          )}

          {activeNav === 'chatbot' && (
            <ChatbotView
              uid={user.uid}
              profile={profile}
              assessments={assessments}
              skills={skills}
              careerAnalyses={careerAnalyses}
              roadmaps={roadmaps}
              roadmapTasks={roadmapTasks}
              messages={chatMessages}
              onDataChanged={handleRefresh}
            />
          )}

          {activeNav === 'profile' && (
            <ProfileView
              profile={profile}
              onProfileUpdated={refreshProfile}
              onLogout={logout}
            />
          )}
        </>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SkillBridgeApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
