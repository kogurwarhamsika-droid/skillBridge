export type SkillLevel = 'Not Assessed' | 'Beginner' | 'Average' | 'Good' | 'Pro';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Adaptive';
export type CodingLanguage = 'python' | 'javascript' | 'java' | 'cpp' | 'c';
export type ResourceType = 'course' | 'youtube' | 'docs' | 'practice' | 'project';
export type EventType = 'study' | 'practice' | 'project' | 'assessment' | 'deadline';
export type SkillGapStatus = 'have' | 'improve' | 'missing';

export type NavSection =
  | 'dashboard'
  | 'assessment'
  | 'skills'
  | 'career-gap'
  | 'roadmap'
  | 'calendar'
  | 'chatbot'
  | 'profile';

export interface DomainDefinition {
  id: string;
  name: string;
  shortName: string;
  description: string;
  subtopics: string[];
  recommendedLanguages: CodingLanguage[];
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  targetRole: string;
  selectedDomains: string[];
  weeklyHours: number;
  preferredDifficulty: DifficultyLevel;
  preferredLanguage: CodingLanguage;
  overallLevel: SkillLevel;
  careerReadiness: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentSkill {
  id: string;
  uid: string;
  domain: string;
  skillName: string;
  level: Exclude<SkillLevel, 'Not Assessed'>;
  latestScore: number;
  bestScore: number;
  attempts: number;
  status: SkillGapStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface McqQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  domain: string;
  topic: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
}

export interface TestCase {
  input: string;
  expectedOutput: string;
  description: string;
  isHidden?: boolean;
}

export interface CodingProblem {
  id: string;
  title: string;
  description: string;
  constraints: string[];
  inputFormat: string;
  outputFormat: string;
  domain: string;
  topic: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  starterCode: Record<CodingLanguage, string>;
  testCases: TestCase[];
}

export interface CodingSubmission {
  language: CodingLanguage;
  code: string;
  lastRunResults?: TestCaseResult[];
}

export interface TestCaseResult {
  testIndex: number;
  input: string;
  expectedOutput: string;
  actualOutput: string;
  passed: boolean;
  explanation: string;
  isHidden?: boolean;
}

export interface CodingEvaluation {
  problemId: string;
  title: string;
  score: number;
  passedCount: number;
  totalCount: number;
  correctnessFeedback: string;
  edgeCaseFeedback: string;
  codeQualityFeedback: string;
  testResults: TestCaseResult[];
}

export interface LearningRecommendation {
  topic: string;
  priority: 'High' | 'Medium' | 'Low';
  whyItMatters: string;
  conceptsToRevise: string[];
  resources: {
    title: string;
    url: string;
    type: ResourceType;
    provider: string;
  }[];
  suggestedExercise: string;
}

export interface Assessment {
  id: string;
  uid: string;
  domain: string;
  domains: string[];
  subtopics: string[];
  difficulty: DifficultyLevel;
  durationMinutes: number;
  status: 'in_progress' | 'completed';
  mcqs: McqQuestion[];
  codingProblems: CodingProblem[];
  mcqAnswers: Record<string, number>;
  codingSubmissions: Record<string, CodingSubmission>;
  mcqScore: number;
  codingScore: number;
  overallScore: number;
  skillLevel: SkillLevel;
  strongAreas: string[];
  weakAreas: string[];
  improvementTopics: string[];
  codingEvaluations: CodingEvaluation[];
  recommendations: LearningRecommendation[];
  remainingSeconds?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareerGapSkill {
  skill: string;
  importance: 'Critical' | 'Important' | 'Nice to Have';
  currentLevel: string;
  targetLevel: string;
  note: string;
}

export interface CareerGapExplanation {
  skill: string;
  category: SkillGapStatus;
  explanation: string;
  recommendedAction: string;
}

export interface CareerAnalysis {
  id: string;
  uid: string;
  jobRole: string;
  jobDescription: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoadmapPhase {
  order: number;
  title: string;
  goal: string;
  estimatedHours: number;
  miniProject: string;
}

export interface LearningRoadmap {
  id: string;
  uid: string;
  title: string;
  targetRole: string;
  focusDomains: string[];
  phases: RoadmapPhase[];
  totalTasks: number;
  completedTasks: number;
  sourceType: 'assessment' | 'career_gap' | 'custom';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoadmapTask {
  id: string;
  uid: string;
  roadmapId: string;
  phaseTitle: string;
  phaseOrder: number;
  title: string;
  topic: string;
  description: string;
  resourceTitle: string;
  resourceUrl: string;
  resourceType: ResourceType;
  estimatedMinutes: number;
  dueDate: string;
  completed: boolean;
  taskOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarEvent {
  id: string;
  uid: string;
  title: string;
  topic: string;
  taskId?: string;
  roadmapId?: string;
  dateKey: string;
  startTime: string;
  durationMinutes: number;
  status: 'pending' | 'completed';
  eventType: EventType;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  uid: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: unknown;
}
