import { auth } from './firebase.ts';
import type {
  CodingLanguage,
  CodingProblem,
  DifficultyLevel,
  McqQuestion,
  TestCaseResult,
  CodingEvaluation,
  LearningRecommendation,
  CareerGapSkill,
  CareerGapExplanation,
  RoadmapPhase,
  ResourceType,
} from './types.ts';

async function authedPost<T>(endpoint: string, body: unknown): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Request failed. Please try again.');
  }
  return data as T;
}

export async function generateAssessmentApi(payload: {
  domains: string[];
  subtopics: string[];
  difficulty: DifficultyLevel;
  durationMinutes: number;
}): Promise<{ mcqs: McqQuestion[]; codingProblems: CodingProblem[] }> {
  return authedPost('/api/ai/generate-assessment', payload);
}

export async function runCodeApi(payload: {
  problemTitle: string;
  problemDescription: string;
  language: CodingLanguage;
  code: string;
  testCases: { input: string; expectedOutput: string; description?: string; isHidden?: boolean }[];
}): Promise<{ results: TestCaseResult[] }> {
  return authedPost('/api/ai/run-code', payload);
}

export async function evaluateAssessmentApi(payload: {
  domains: string[];
  mcqs: McqQuestion[];
  mcqAnswers: Record<string, number>;
  codingProblems: CodingProblem[];
  codingSubmissions: Record<string, { language: CodingLanguage; code: string }>;
}): Promise<{
  mcqCorrect: number;
  mcqTotal: number;
  mcqScore: number;
  codingScore: number;
  overallScore: number;
  skillLevel: 'Beginner' | 'Average' | 'Good' | 'Pro';
  strongAreas: string[];
  weakAreas: string[];
  improvementTopics: string[];
  topicScores: { topic: string; domain: string; score: number }[];
  codingEvaluations: CodingEvaluation[];
  recommendations: LearningRecommendation[];
}> {
  return authedPost('/api/ai/evaluate-assessment', payload);
}

export async function analyzeCareerApi(payload: {
  jobRole: string;
  jobDescription: string;
  studentSkills: { skillName: string; domain: string; level: string; bestScore: number }[];
}): Promise<{
  readinessPercent: number;
  summary: string;
  skillsHave: CareerGapSkill[];
  skillsToImprove: CareerGapSkill[];
  missingSkills: CareerGapSkill[];
  gapExplanations: CareerGapExplanation[];
  roadmapPhases: {
    phaseTitle: string;
    durationWeeks: number;
    focusSkills: string[];
    outcome: string;
  }[];
}> {
  return authedPost('/api/ai/analyze-career', payload);
}

export async function generateRoadmapApi(payload: {
  targetRole: string;
  focusDomains: string[];
  weakAreas: string[];
  missingSkills: string[];
  weeklyHours: number;
  startDate?: string;
}): Promise<{
  title: string;
  phases: RoadmapPhase[];
  tasks: Array<{
    phaseOrder: number;
    phaseTitle: string;
    title: string;
    topic: string;
    description: string;
    resourceTitle: string;
    resourceUrl: string;
    resourceType: ResourceType;
    estimatedMinutes: number;
    dueDate: string;
    taskOrder: number;
  }>;
}> {
  return authedPost('/api/ai/generate-roadmap', payload);
}

export async function sendChatMessageApi(payload: {
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  studentContext: Record<string, unknown>;
}): Promise<{ reply: string }> {
  return authedPost('/api/ai/chat', payload);
}
