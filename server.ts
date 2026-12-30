import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response, type NextFunction } from 'express';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import { addDays, format } from 'date-fns';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load public Firebase config strictly for verifyIdToken (zero IAM required)
let firebaseProjectId = '';
try {
  const raw = readFileSync(new URL('./firebase-applet-config.json', import.meta.url), 'utf8');
  const parsed = JSON.parse(raw) as { projectId?: string };
  firebaseProjectId = parsed.projectId || '';
} catch {
  firebaseProjectId = '';
}

if (firebaseProjectId && !getApps().length) {
  initializeApp({ projectId: firebaseProjectId });
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MODEL_NAME = 'gemini-helium';

const app = express();
app.use(express.json({ limit: '2mb' }));

// Reject overly broad cross-origin access on authenticated endpoints
interface AuthedRequest extends Request {
  user?: { uid: string; email?: string; name?: string };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with Google to use SkillBridge AI features.' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || !firebaseProjectId) {
    res.status(401).json({ error: 'Authentication configuration is missing on the server.' });
    return;
  }
  try {
    const decoded = await getAuth().verifyIdToken(idToken);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
}

function classifyScore(score: number): 'Beginner' | 'Average' | 'Good' | 'Pro' {
  if (score >= 85) return 'Pro';
  if (score >= 65) return 'Good';
  if (score >= 40) return 'Average';
  return 'Beginner';
}

function ensureSafeUrl(rawUrl: string | undefined, fallbackQuery: string): string {
  if (rawUrl) {
    try {
      const u = new URL(rawUrl.trim());
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        return u.toString();
      }
    } catch {
      // fall through to curated search URL
    }
  }
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(fallbackQuery + ' tutorial')}`;
}

function getAiErrorMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 500,
      message: 'The AI service key needs to be checked in Settings > Secrets before generating content.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
    };
  }
  return { status: 502, message: 'Unable to complete the AI request right now. Please try again.' };
}

function extractJsonText(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '{}';
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced ? fenced[1].trim() : trimmed;
}

// ---------- Health ----------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'SkillBridge API' });
});

// ---------- 1. Generate 10 MCQs + 2 Coding Questions ----------
const generateAssessmentSchema = z.object({
  domains: z.array(z.string().min(1).max(120)).min(1).max(6),
  subtopics: z.array(z.string().min(1).max(120)).max(24).default([]),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Adaptive']).default('Adaptive'),
  durationMinutes: z.number().int().min(30).max(180).default(30),
});

app.post('/api/ai/generate-assessment', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = generateAssessmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assessment configuration.', details: parsed.error.flatten() });
    return;
  }

  const { domains, subtopics, difficulty, durationMinutes } = parsed.data;
  const subtopicList = subtopics.length > 0 ? subtopics.join(', ') : 'Core fundamentals and practical scenarios';

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are an expert computer science educator creating a rigorous, fair, unambiguous technical assessment. ' +
        'Output strictly valid JSON matching the schema. Produce EXACTLY 10 MCQs and EXACTLY 2 coding problems. ' +
        'Ensure every MCQ has 4 distinct plausible options and a single verified correctIndex (0-3). ' +
        'Ensure coding problems have clear input/output formats, realistic constraints, clean starter code for python, javascript, java, cpp, and c, and 4 test cases (first 2 visible isHidden=false, last 2 edge cases isHidden=true). ' +
        'Keep strings concise so the payload stays compact and fast.',
      input:
        `Create a ${durationMinutes}-minute technical assessment covering domains: ${domains.join(', ')}.\n` +
        `Focused subtopics: ${subtopicList}.\n` +
        `Target difficulty: ${difficulty} (if Adaptive, include 3 Beginner, 4 Intermediate, 3 Advanced MCQs, and 1 Intermediate + 1 Challenging coding problem).\n` +
        'Return exactly 10 MCQs (ids mcq-1..mcq-10) and exactly 2 coding problems (ids code-1, code-2).',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            mcqs: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctIndex: { type: 'integer' },
                  explanation: { type: 'string' },
                  domain: { type: 'string' },
                  topic: { type: 'string' },
                  difficulty: { type: 'string', enum: ['Beginner', 'Intermediate', 'Advanced'] },
                },
                required: ['id', 'question', 'options', 'correctIndex', 'explanation', 'domain', 'topic', 'difficulty'],
              },
            },
            codingProblems: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  title: { type: 'string' },
                  description: { type: 'string' },
                  constraints: { type: 'array', items: { type: 'string' } },
                  inputFormat: { type: 'string' },
                  outputFormat: { type: 'string' },
                  domain: { type: 'string' },
                  topic: { type: 'string' },
                  difficulty: { type: 'string', enum: ['Beginner', 'Intermediate', 'Advanced'] },
                  starterCode: {
                    type: 'object',
                    properties: {
                      python: { type: 'string' },
                      javascript: { type: 'string' },
                      java: { type: 'string' },
                      cpp: { type: 'string' },
                      c: { type: 'string' },
                    },
                    required: ['python', 'javascript', 'java', 'cpp', 'c'],
                  },
                  testCases: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        input: { type: 'string' },
                        expectedOutput: { type: 'string' },
                        description: { type: 'string' },
                        isHidden: { type: 'boolean' },
                      },
                      required: ['input', 'expectedOutput', 'description', 'isHidden'],
                    },
                  },
                },
                required: [
                  'id',
                  'title',
                  'description',
                  'constraints',
                  'inputFormat',
                  'outputFormat',
                  'domain',
                  'topic',
                  'difficulty',
                  'starterCode',
                  'testCases',
                ],
              },
            },
          },
          required: ['mcqs', 'codingProblems'],
        },
      },
    });

    const data = JSON.parse(extractJsonText(interaction.output_text));
    const mcqs = Array.isArray(data.mcqs)
      ? data.mcqs.slice(0, 10).map((q: Record<string, unknown>, idx: number) => ({
          id: `mcq-${idx + 1}`,
          question: String(q.question || ''),
          options: Array.isArray(q.options) && q.options.length === 4
            ? [String(q.options[0]), String(q.options[1]), String(q.options[2]), String(q.options[3])]
            : ['Option A', 'Option B', 'Option C', 'Option D'],
          correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
          explanation: String(q.explanation || ''),
          domain: String(q.domain || domains[0]),
          topic: String(q.topic || domains[0]),
          difficulty: ['Beginner', 'Intermediate', 'Advanced'].includes(String(q.difficulty))
            ? String(q.difficulty)
            : 'Intermediate',
        }))
      : [];

    const codingProblems = Array.isArray(data.codingProblems)
      ? data.codingProblems.slice(0, 2).map((p: Record<string, unknown>, idx: number) => {
          const starter = (p.starterCode || {}) as Record<string, string>;
          const cases = Array.isArray(p.testCases) ? p.testCases : [];
          return {
            id: `code-${idx + 1}`,
            title: String(p.title || `Coding Problem ${idx + 1}`),
            description: String(p.description || ''),
            constraints: Array.isArray(p.constraints) ? p.constraints.map(String).slice(0, 6) : [],
            inputFormat: String(p.inputFormat || ''),
            outputFormat: String(p.outputFormat || ''),
            domain: String(p.domain || domains[0]),
            topic: String(p.topic || domains[0]),
            difficulty: ['Beginner', 'Intermediate', 'Advanced'].includes(String(p.difficulty))
              ? String(p.difficulty)
              : idx === 0 ? 'Intermediate' : 'Advanced',
            starterCode: {
              python: String(starter.python || 'def solve(data):\n    # Write your solution\n    pass\n'),
              javascript: String(starter.javascript || 'function solve(data) {\n  // Write your solution\n}\n'),
              java: String(starter.java || 'class Solution {\n    public static void main(String[] args) {\n        // Write your solution\n    }\n}\n'),
              cpp: String(starter.cpp || '#include <iostream>\nusing namespace std;\nint main() {\n    // Write your solution\n    return 0;\n}\n'),
              c: String(starter.c || '#include <stdio.h>\nint main() {\n    // Write your solution\n    return 0;\n}\n'),
            },
            testCases: cases.slice(0, 5).map((tc: Record<string, unknown>, ti: number) => ({
              input: String(tc.input || ''),
              expectedOutput: String(tc.expectedOutput || ''),
              description: String(tc.description || `Case ${ti + 1}`),
              isHidden: typeof tc.isHidden === 'boolean' ? tc.isHidden : ti >= 2,
            })),
          };
        })
      : [];

    if (mcqs.length < 10 || codingProblems.length < 2) {
      res.status(502).json({ error: 'The generated assessment was incomplete. Please try generating again.' });
      return;
    }

    res.json({ mcqs, codingProblems });
  } catch (err) {
    console.error('generate-assessment error:', err);
    const mapped = getAiErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- 2. Run Code Against Visible Sample Cases ----------
const runCodeSchema = z.object({
  problemTitle: z.string().max(200),
  problemDescription: z.string().max(4000),
  language: z.enum(['python', 'javascript', 'java', 'cpp', 'c']),
  code: z.string().max(20000),
  testCases: z
    .array(
      z.object({
        input: z.string().max(1000),
        expectedOutput: z.string().max(1000),
        description: z.string().max(300).optional(),
        isHidden: z.boolean().optional(),
      })
    )
    .min(1)
    .max(6),
});

app.post('/api/ai/run-code', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = runCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid code execution request.' });
    return;
  }
  const { problemTitle, problemDescription, language, code, testCases } = parsed.data;
  const visibleCases = testCases.filter((tc) => !tc.isHidden);
  const casesToRun = visibleCases.length > 0 ? visibleCases : testCases.slice(0, 2);

  if (!code.trim()) {
    res.status(400).json({ error: 'Please write code before running test cases.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are a strict, honest code execution tracer. Trace the submitted code carefully line by line for each test case. ' +
        'NEVER mark empty, stub, commented-out, or incorrect code as passing. If there is a syntax error, type bug, or wrong output, report it accurately and set passed=false.',
      input:
        `Problem: ${problemTitle}\n${problemDescription}\n\n` +
        `Language: ${language}\nSubmitted code:\n\`\`\`${language}\n${code}\n\`\`\`\n\n` +
        `Test cases to trace:\n${casesToRun.map((tc, i) => `Case ${i}: input=${tc.input} | expected=${tc.expectedOutput}`).join('\n')}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            results: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  testIndex: { type: 'integer' },
                  actualOutput: { type: 'string' },
                  passed: { type: 'boolean' },
                  explanation: { type: 'string' },
                },
                required: ['testIndex', 'actualOutput', 'passed', 'explanation'],
              },
            },
          },
          required: ['results'],
        },
      },
    });

    const data = JSON.parse(extractJsonText(interaction.output_text));
    const results = casesToRun.map((tc, idx) => {
      const match = (Array.isArray(data.results) ? data.results : []).find(
        (r: { testIndex?: number }) => Number(r.testIndex) === idx
      ) || data.results?.[idx];
      return {
        testIndex: idx,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: String(match?.actualOutput ?? 'No output'),
        passed: Boolean(match?.passed),
        explanation: String(match?.explanation ?? 'Evaluated against sample case.'),
        isHidden: false,
      };
    });

    res.json({ results });
  } catch (err) {
    console.error('run-code error:', err);
    const mapped = getAiErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- 3. Evaluate Complete Assessment (MCQs deterministically + Coding via AI) ----------
const evaluateAssessmentSchema = z.object({
  domains: z.array(z.string()).min(1).max(6),
  mcqs: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      options: z.array(z.string()).length(4),
      correctIndex: z.number().int().min(0).max(3),
      explanation: z.string(),
      domain: z.string(),
      topic: z.string(),
      difficulty: z.string(),
    })
  ),
  mcqAnswers: z.record(z.string(), z.number().int().min(0).max(3)),
  codingProblems: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      domain: z.string(),
      topic: z.string(),
      testCases: z.array(
        z.object({
          input: z.string(),
          expectedOutput: z.string(),
          description: z.string().optional(),
          isHidden: z.boolean().optional(),
        })
      ),
    })
  ),
  codingSubmissions: z.record(
    z.string(),
    z.object({
      language: z.enum(['python', 'javascript', 'java', 'cpp', 'c']),
      code: z.string().max(20000),
    })
  ),
});

app.post('/api/ai/evaluate-assessment', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = evaluateAssessmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid assessment submission payload.' });
    return;
  }

  const { domains, mcqs, mcqAnswers, codingProblems, codingSubmissions } = parsed.data;

  // Deterministic MCQ grading (never delegated to AI)
  let mcqCorrect = 0;
  const topicStats: Record<string, { correct: number; total: number; domain: string }> = {};
  for (const q of mcqs) {
    const key = q.topic || q.domain;
    if (!topicStats[key]) topicStats[key] = { correct: 0, total: 0, domain: q.domain };
    topicStats[key].total += 1;
    if (mcqAnswers[q.id] === q.correctIndex) {
      mcqCorrect += 1;
      topicStats[key].correct += 1;
    }
  }
  const mcqScore = mcqs.length > 0 ? Math.round((mcqCorrect / mcqs.length) * 100) : 0;

  // Coding evaluation + personalised recommendations
  try {
    const problemsPayload = codingProblems.map((p) => {
      const sub = codingSubmissions[p.id];
      return {
        problemId: p.id,
        title: p.title,
        domain: p.domain,
        topic: p.topic,
        description: p.description,
        language: sub?.language || 'python',
        code: sub?.code || '',
        testCases: p.testCases,
      };
    });

    const mcqSummary = Object.entries(topicStats).map(([topic, s]) => ({
      topic,
      domain: s.domain,
      scorePercent: Math.round((s.correct / s.total) * 100),
      correct: s.correct,
      total: s.total,
    }));

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are a strict, fair technical evaluator. Evaluate each coding problem against ALL test cases (visible and hidden). ' +
        'Award 0 for blank/stub/placeholder code. Award partial credit (0-100) when logic works on some cases but misses edge cases or optimality. ' +
        'Then create practical learning recommendations strictly targeting the student\'s weakest topics. ' +
        'For resource URLs, ONLY use real, established websites (e.g., https://developer.mozilla.org, https://docs.python.org, https://www.freecodecamp.org, https://roadmap.sh, https://leetcode.com, https://www.geeksforgeeks.org, https://react.dev, https://nodejs.org, https://www.khanacademy.org, https://cs50.harvard.edu, or https://www.youtube.com/results?search_query=...). Never fabricate fake URLs.',
      input:
        `Domains: ${domains.join(', ')}\n` +
        `MCQ Topic Breakdown: ${JSON.stringify(mcqSummary)}\n` +
        `Coding Submissions:\n${JSON.stringify(problemsPayload)}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            codingEvaluations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  problemId: { type: 'string' },
                  score: { type: 'integer' },
                  correctnessFeedback: { type: 'string' },
                  edgeCaseFeedback: { type: 'string' },
                  codeQualityFeedback: { type: 'string' },
                  testResults: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        testIndex: { type: 'integer' },
                        actualOutput: { type: 'string' },
                        passed: { type: 'boolean' },
                        explanation: { type: 'string' },
                      },
                      required: ['testIndex', 'actualOutput', 'passed', 'explanation'],
                    },
                  },
                },
                required: ['problemId', 'score', 'correctnessFeedback', 'edgeCaseFeedback', 'codeQualityFeedback', 'testResults'],
              },
            },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  topic: { type: 'string' },
                  priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                  whyItMatters: { type: 'string' },
                  conceptsToRevise: { type: 'array', items: { type: 'string' } },
                  resources: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        title: { type: 'string' },
                        url: { type: 'string' },
                        type: { type: 'string', enum: ['course', 'youtube', 'docs', 'practice', 'project'] },
                        provider: { type: 'string' },
                      },
                      required: ['title', 'url', 'type', 'provider'],
                    },
                  },
                  suggestedExercise: { type: 'string' },
                },
                required: ['topic', 'priority', 'whyItMatters', 'conceptsToRevise', 'resources', 'suggestedExercise'],
              },
            },
          },
          required: ['codingEvaluations', 'recommendations'],
        },
      },
    });

    const data = JSON.parse(extractJsonText(interaction.output_text));
    const evalsRaw = Array.isArray(data.codingEvaluations) ? data.codingEvaluations : [];

    const codingEvaluations = codingProblems.map((p) => {
      const found = evalsRaw.find((e: { problemId?: string }) => e.problemId === p.id) || {};
      const testResults = p.testCases.map((tc, idx) => {
        const tr = (Array.isArray(found.testResults) ? found.testResults : []).find(
          (r: { testIndex?: number }) => Number(r.testIndex) === idx
        ) || found.testResults?.[idx];
        return {
          testIndex: idx,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          actualOutput: String(tr?.actualOutput ?? 'Not evaluated'),
          passed: Boolean(tr?.passed),
          explanation: String(tr?.explanation ?? 'Evaluated against rubric.'),
          isHidden: Boolean(tc.isHidden),
        };
      });
      const passedCount = testResults.filter((r) => r.passed).length;
      const submittedCode = (codingSubmissions[p.id]?.code || '').trim();
      const rawScore = Number.isFinite(Number(found.score)) ? Math.round(Number(found.score)) : 0;
      const score = submittedCode.length < 10 ? 0 : Math.min(100, Math.max(0, rawScore));

      // Fold coding topic performance into topicStats for deterministic weak/strong breakdown
      const key = p.topic || p.domain;
      if (!topicStats[key]) topicStats[key] = { correct: 0, total: 0, domain: p.domain };
      topicStats[key].correct += score / 100;
      topicStats[key].total += 1;

      return {
        problemId: p.id,
        title: p.title,
        score,
        passedCount,
        totalCount: testResults.length,
        correctnessFeedback: String(found.correctnessFeedback || 'No solution submitted.'),
        edgeCaseFeedback: String(found.edgeCaseFeedback || 'Submit code covering boundary inputs to earn edge-case credit.'),
        codeQualityFeedback: String(found.codeQualityFeedback || 'Ensure clean structure and clear variable names.'),
        testResults,
      };
    });

    const codingScore =
      codingEvaluations.length > 0
        ? Math.round(codingEvaluations.reduce((acc, e) => acc + e.score, 0) / codingEvaluations.length)
        : 0;

    // Transparent 50/50 weighted rubric
    const overallScore = Math.round(mcqScore * 0.5 + codingScore * 0.5);
    const skillLevel = classifyScore(overallScore);

    const strongAreas: string[] = [];
    const weakAreas: string[] = [];
    const topicScores: { topic: string; domain: string; score: number }[] = [];

    for (const [topic, s] of Object.entries(topicStats)) {
      const pct = Math.round((s.correct / s.total) * 100);
      topicScores.push({ topic, domain: s.domain, score: pct });
      if (pct >= 70) strongAreas.push(topic);
      else weakAreas.push(topic);
    }

    const recommendations = (Array.isArray(data.recommendations) ? data.recommendations : [])
      .slice(0, 6)
      .map((rec: Record<string, unknown>) => ({
        topic: String(rec.topic || weakAreas[0] || domains[0]),
        priority: ['High', 'Medium', 'Low'].includes(String(rec.priority)) ? String(rec.priority) : 'Medium',
        whyItMatters: String(rec.whyItMatters || ''),
        conceptsToRevise: Array.isArray(rec.conceptsToRevise) ? rec.conceptsToRevise.map(String).slice(0, 5) : [],
        resources: Array.isArray(rec.resources)
          ? rec.resources.slice(0, 4).map((r: Record<string, unknown>) => ({
              title: String(r.title || 'Learning Resource'),
              url: ensureSafeUrl(String(r.url || ''), String(rec.topic || domains[0])),
              type: ['course', 'youtube', 'docs', 'practice', 'project'].includes(String(r.type))
                ? String(r.type)
                : 'docs',
              provider: String(r.provider || 'Web'),
            }))
          : [],
        suggestedExercise: String(rec.suggestedExercise || ''),
      }));

    res.json({
      mcqCorrect,
      mcqTotal: mcqs.length,
      mcqScore,
      codingScore,
      overallScore,
      skillLevel,
      strongAreas: strongAreas.slice(0, 8),
      weakAreas: weakAreas.slice(0, 8),
      improvementTopics: weakAreas.slice(0, 8),
      topicScores,
      codingEvaluations,
      recommendations,
    });
  } catch (err) {
    console.error('evaluate-assessment error:', err);
    const mapped = getAiErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- 4. Career Gap Analysis from Job Description ----------
const careerGapSchema = z.object({
  jobRole: z.string().min(2).max(140),
  jobDescription: z.string().min(20).max(8000),
  studentSkills: z
    .array(
      z.object({
        skillName: z.string(),
        domain: z.string(),
        level: z.string(),
        bestScore: z.number(),
      })
    )
    .max(60)
    .default([]),
});

app.post('/api/ai/analyze-career', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = careerGapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a job role and a job description (at least 20 characters).' });
    return;
  }

  const { jobRole, jobDescription, studentSkills } = parsed.data;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are a career readiness analyst. Extract required technical and relevant soft skills from the Job Description and compare them strictly against the student\'s verified assessed skills. ' +
        'If studentSkills is empty or does not contain a required skill, classify it as missing (NEVER assume the student has unassessed skills). ' +
        'Score readinessPercent honestly using weighted importance (Critical=3, Important=2, Nice to Have=1; Have=1.0, Improve=0.5, Missing=0.0).',
      input:
        `Desired Job Role: ${jobRole}\n` +
        `Job Description:\n${jobDescription}\n\n` +
        `Student's Verified Assessed Skills:\n${studentSkills.length ? JSON.stringify(studentSkills) : 'No skills assessed yet.'}`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            readinessPercent: { type: 'integer' },
            summary: { type: 'string' },
            skillsHave: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  skill: { type: 'string' },
                  importance: { type: 'string', enum: ['Critical', 'Important', 'Nice to Have'] },
                  currentLevel: { type: 'string' },
                  targetLevel: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['skill', 'importance', 'currentLevel', 'targetLevel', 'note'],
              },
            },
            skillsToImprove: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  skill: { type: 'string' },
                  importance: { type: 'string', enum: ['Critical', 'Important', 'Nice to Have'] },
                  currentLevel: { type: 'string' },
                  targetLevel: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['skill', 'importance', 'currentLevel', 'targetLevel', 'note'],
              },
            },
            missingSkills: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  skill: { type: 'string' },
                  importance: { type: 'string', enum: ['Critical', 'Important', 'Nice to Have'] },
                  currentLevel: { type: 'string' },
                  targetLevel: { type: 'string' },
                  note: { type: 'string' },
                },
                required: ['skill', 'importance', 'currentLevel', 'targetLevel', 'note'],
              },
            },
            gapExplanations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  skill: { type: 'string' },
                  category: { type: 'string', enum: ['have', 'improve', 'missing'] },
                  explanation: { type: 'string' },
                  recommendedAction: { type: 'string' },
                },
                required: ['skill', 'category', 'explanation', 'recommendedAction'],
              },
            },
            roadmapPhases: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  phaseTitle: { type: 'string' },
                  durationWeeks: { type: 'integer' },
                  focusSkills: { type: 'array', items: { type: 'string' } },
                  outcome: { type: 'string' },
                },
                required: ['phaseTitle', 'durationWeeks', 'focusSkills', 'outcome'],
              },
            },
          },
          required: ['readinessPercent', 'summary', 'skillsHave', 'skillsToImprove', 'missingSkills', 'gapExplanations', 'roadmapPhases'],
        },
      },
    });

    const data = JSON.parse(extractJsonText(interaction.output_text));

    // Recompute deterministic weighted readiness percent
    const weight = (imp: string) => (imp === 'Critical' ? 3 : imp === 'Important' ? 2 : 1);
    const have = Array.isArray(data.skillsHave) ? data.skillsHave : [];
    const improve = Array.isArray(data.skillsToImprove) ? data.skillsToImprove : [];
    const missing = Array.isArray(data.missingSkills) ? data.missingSkills : [];
    const totalWeight =
      have.reduce((s: number, x: { importance: string }) => s + weight(x.importance), 0) +
      improve.reduce((s: number, x: { importance: string }) => s + weight(x.importance), 0) +
      missing.reduce((s: number, x: { importance: string }) => s + weight(x.importance), 0);
    const earnedWeight =
      have.reduce((s: number, x: { importance: string }) => s + weight(x.importance), 0) +
      improve.reduce((s: number, x: { importance: string }) => s + weight(x.importance) * 0.5, 0);
    const readinessPercent = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

    res.json({
      readinessPercent,
      summary: String(data.summary || ''),
      skillsHave: have.slice(0, 18),
      skillsToImprove: improve.slice(0, 18),
      missingSkills: missing.slice(0, 18),
      gapExplanations: (Array.isArray(data.gapExplanations) ? data.gapExplanations : []).slice(0, 14),
      roadmapPhases: (Array.isArray(data.roadmapPhases) ? data.roadmapPhases : []).slice(0, 6),
    });
  } catch (err) {
    console.error('analyze-career error:', err);
    const mapped = getAiErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- 5. Generate Personalised Learning Roadmap + Auto-Schedule Dates ----------
const generateRoadmapSchema = z.object({
  targetRole: z.string().min(2).max(140),
  focusDomains: z.array(z.string()).max(8).default([]),
  weakAreas: z.array(z.string()).max(16).default([]),
  missingSkills: z.array(z.string()).max(16).default([]),
  weeklyHours: z.number().min(2).max(50).default(8),
  startDate: z.string().optional(),
});

app.post('/api/ai/generate-roadmap', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = generateRoadmapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid roadmap configuration.' });
    return;
  }

  const { targetRole, focusDomains, weakAreas, missingSkills, weeklyHours, startDate } = parsed.data;
  const baseDate = startDate ? new Date(`${startDate}T09:00:00`) : new Date();
  const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are a curriculum architect creating a practical, ordered learning roadmap from fundamentals to advanced applied projects. ' +
        'Return 4 structured phases and 10 to 14 concrete actionable tasks distributed across those phases. ' +
        'ONLY use genuine established resource URLs (MDN, docs.python.org, react.dev, nodejs.org, freecodecamp.org, roadmap.sh, leetcode.com, geeksforgeeks.org, cs50.harvard.edu, khanacademy.org, or https://www.youtube.com/results?search_query=...).',
      input:
        `Target role: ${targetRole}\n` +
        `Focus domains: ${focusDomains.join(', ') || 'Software Engineering Fundamentals'}\n` +
        `Weak areas from assessments: ${weakAreas.join(', ') || 'None recorded yet'}\n` +
        `Missing career skills: ${missingSkills.join(', ') || 'None specified'}\n` +
        `Available study budget: ${weeklyHours} hours/week.`,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            phases: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  order: { type: 'integer' },
                  title: { type: 'string' },
                  goal: { type: 'string' },
                  estimatedHours: { type: 'integer' },
                  miniProject: { type: 'string' },
                },
                required: ['order', 'title', 'goal', 'estimatedHours', 'miniProject'],
              },
            },
            tasks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  phaseOrder: { type: 'integer' },
                  title: { type: 'string' },
                  topic: { type: 'string' },
                  description: { type: 'string' },
                  resourceTitle: { type: 'string' },
                  resourceUrl: { type: 'string' },
                  resourceType: { type: 'string', enum: ['course', 'youtube', 'docs', 'practice', 'project'] },
                  estimatedMinutes: { type: 'integer' },
                },
                required: ['phaseOrder', 'title', 'topic', 'description', 'resourceTitle', 'resourceUrl', 'resourceType', 'estimatedMinutes'],
              },
            },
          },
          required: ['title', 'phases', 'tasks'],
        },
      },
    });

    const data = JSON.parse(extractJsonText(interaction.output_text));
    const phases = (Array.isArray(data.phases) ? data.phases : []).slice(0, 6).map((ph: Record<string, unknown>, idx: number) => ({
      order: idx + 1,
      title: String(ph.title || `Phase ${idx + 1}`),
      goal: String(ph.goal || ''),
      estimatedHours: Math.max(2, Number(ph.estimatedHours) || 6),
      miniProject: String(ph.miniProject || ''),
    }));

    // Distribute tasks evenly across days according to weeklyHours
    const dailyMinutes = Math.max(45, Math.round((weeklyHours * 60) / 5));
    let currentDayOffset = 0;
    let minutesUsedToday = 0;

    const tasks = (Array.isArray(data.tasks) ? data.tasks : []).slice(0, 14).map((t: Record<string, unknown>, idx: number) => {
      const est = Math.min(240, Math.max(30, Number(t.estimatedMinutes) || 60));
      if (minutesUsedToday > 0 && minutesUsedToday + est > dailyMinutes) {
        currentDayOffset += 1;
        minutesUsedToday = 0;
      }
      const dueDate = format(addDays(safeBase, currentDayOffset), 'yyyy-MM-dd');
      minutesUsedToday += est;
      const pOrder = Math.min(phases.length || 1, Math.max(1, Number(t.phaseOrder) || 1));
      const phaseTitle = phases.find((p: { order: number }) => p.order === pOrder)?.title || `Phase ${pOrder}`;

      return {
        phaseOrder: pOrder,
        phaseTitle,
        title: String(t.title || `Study Task ${idx + 1}`),
        topic: String(t.topic || targetRole),
        description: String(t.description || ''),
        resourceTitle: String(t.resourceTitle || 'Reference Guide'),
        resourceUrl: ensureSafeUrl(String(t.resourceUrl || ''), String(t.topic || t.title)),
        resourceType: ['course', 'youtube', 'docs', 'practice', 'project'].includes(String(t.resourceType))
          ? String(t.resourceType)
          : 'docs',
        estimatedMinutes: est,
        dueDate,
        taskOrder: idx + 1,
      };
    });

    res.json({
      title: String(data.title || `${targetRole} Learning Roadmap`),
      phases,
      tasks,
    });
  } catch (err) {
    console.error('generate-roadmap error:', err);
    const mapped = getAiErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- 6. SkillBridge AI Assistant Chatbot (grounded in student data) ----------
const chatSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(16)
    .default([]),
  studentContext: z.record(z.string(), z.unknown()).default({}),
});

app.post('/api/ai/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a message.' });
    return;
  }

  const { message, history, studentContext } = parsed.data;
  const serializedContext = JSON.stringify(studentContext).slice(0, 12000);

  try {
    const inputMessages = [
      ...history.slice(-10).map((m) => ({
        type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
        content: [{ type: 'text' as const, text: m.content }],
      })),
      { type: 'user_input' as const, content: [{ type: 'text' as const, text: message }] },
    ];

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction:
        'You are SkillBridge AI Assistant, a supportive, concise, data-grounded personal career mentor. ' +
        'Answer using ONLY the authenticated student data provided below. ' +
        'CRITICAL RULE: Never fabricate assessment scores, dates, missing skills, or completed tasks that are not in the data. ' +
        'If the student has not yet taken an assessment or created a roadmap, tell them honestly and suggest which SkillBridge section to visit next (Skill Assessment, Career Gap Analysis, or Learning Roadmap). ' +
        'Format responses cleanly with short paragraphs and concise bullet points.\n\n' +
        `AUTHENTICATED STUDENT DATA SNAPSHOT:\n${serializedContext}`,
      input: inputMessages,
      generation_config: { thinking_level: 'low' },
    });

    const reply = (interaction.output_text || '').trim();
    if (!reply) {
      res.status(502).json({ error: 'The assistant returned an empty response. Please try again.' });
      return;
    }

    res.json({ reply });
  } catch (err) {
    console.error('chat error:', err);
    const mapped = getAiErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ---------- Vite / Static Serving ----------
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = join(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillBridge server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
