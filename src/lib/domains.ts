import { CodingLanguage, DomainDefinition, SkillLevel } from './types.ts';

export const DOMAINS: DomainDefinition[] = [
  {
    id: 'programming',
    name: 'Programming (C, C++, Java, Python)',
    shortName: 'Programming',
    description: 'Syntax, memory models, OOP, control flow, error handling, and core standard libraries.',
    subtopics: ['Variables & Control Flow', 'Functions & Recursion', 'Object-Oriented Programming', 'Memory & Pointers', 'Exception Handling', 'Standard Library'],
    recommendedLanguages: ['python', 'cpp', 'java', 'c'],
  },
  {
    id: 'web-development',
    name: 'Web Development',
    shortName: 'Web Dev',
    description: 'Semantic HTML, modern CSS, JavaScript, React state architecture, Node.js, and REST APIs.',
    subtopics: ['HTML & Accessibility', 'CSS & Responsive Layout', 'JavaScript ES6+ & Async', 'React & State Management', 'Node.js & Express APIs', 'Browser Security & Performance'],
    recommendedLanguages: ['javascript', 'python'],
  },
  {
    id: 'dsa',
    name: 'Data Structures & Algorithms',
    shortName: 'DSA',
    description: 'Complexity analysis, arrays, linked lists, trees, graphs, dynamic programming, and greedy methods.',
    subtopics: ['Time & Space Complexity', 'Arrays & Sliding Window', 'Hashing & Two Pointers', 'Stacks, Queues & Heaps', 'Trees & Graph Traversal', 'Dynamic Programming'],
    recommendedLanguages: ['python', 'cpp', 'java', 'javascript'],
  },
  {
    id: 'dbms',
    name: 'Database Management',
    shortName: 'Databases',
    description: 'Relational schema design, SQL queries, indexing, normalization, ACID transactions, and NoSQL basics.',
    subtopics: ['SQL Queries & Joins', 'Normalization (1NF–BCNF)', 'Indexing & Query Plans', 'Transactions & ACID', 'Concurrency Control', 'NoSQL Document Modeling'],
    recommendedLanguages: ['python', 'javascript', 'java'],
  },
  {
    id: 'ai',
    name: 'Artificial Intelligence',
    shortName: 'AI',
    description: 'Search algorithms, knowledge representation, reasoning, heuristics, and modern LLM foundations.',
    subtopics: ['State-Space Search & A*', 'Adversarial Search', 'Logic & Reasoning', 'Probability & Bayes Networks', 'LLM Prompting & RAG', 'AI Evaluation & Safety'],
    recommendedLanguages: ['python', 'javascript'],
  },
  {
    id: 'ml',
    name: 'Machine Learning',
    shortName: 'Machine Learning',
    description: 'Supervised and unsupervised algorithms, feature engineering, regularization, and evaluation metrics.',
    subtopics: ['Regression & Classification', 'Decision Trees & Ensembles', 'Clustering & PCA', 'Feature Engineering', 'Overfitting & Regularization', 'Model Evaluation Metrics'],
    recommendedLanguages: ['python'],
  },
  {
    id: 'data-science',
    name: 'Data Science',
    shortName: 'Data Science',
    description: 'Data wrangling, exploratory analysis, hypothesis testing, visualization, and statistical inference.',
    subtopics: ['Data Cleaning & Pipelines', 'Descriptive Statistics', 'Probability Distributions', 'Hypothesis Testing', 'Data Visualization', 'Time-Series Analysis'],
    recommendedLanguages: ['python'],
  },
  {
    id: 'cybersecurity',
    name: 'Cybersecurity',
    shortName: 'Cybersecurity',
    description: 'Application security, cryptography basics, authentication, OWASP risks, and network defense.',
    subtopics: ['OWASP Top 10', 'Authentication & OAuth', 'Cryptography & Hashing', 'Network Security', 'Threat Modeling', 'Incident Response'],
    recommendedLanguages: ['python', 'c', 'javascript'],
  },
  {
    id: 'cloud',
    name: 'Cloud Computing',
    shortName: 'Cloud',
    description: 'Compute models, containers, CI/CD, observability, IAM, serverless, and distributed scaling.',
    subtopics: ['IaaS, PaaS & Serverless', 'Containers & Docker', 'Load Balancing & Autoscaling', 'CI/CD Pipelines', 'IAM & Zero-Trust Basics', 'Observability & Logging'],
    recommendedLanguages: ['python', 'javascript'],
  },
  {
    id: 'os',
    name: 'Operating Systems',
    shortName: 'Operating Systems',
    description: 'Processes, threads, CPU scheduling, synchronization, deadlocks, virtual memory, and file systems.',
    subtopics: ['Processes & Threads', 'CPU Scheduling', 'Mutexes & Deadlocks', 'Virtual Memory & Paging', 'File Systems', 'System Calls & IPC'],
    recommendedLanguages: ['c', 'cpp', 'python'],
  },
  {
    id: 'networks',
    name: 'Computer Networks',
    shortName: 'Networks',
    description: 'OSI & TCP/IP layers, HTTP/HTTPS, DNS, routing protocols, sockets, and congestion control.',
    subtopics: ['OSI & TCP/IP Stack', 'TCP vs UDP & Handshakes', 'HTTP/HTTPS & TLS', 'DNS & Routing', 'IP Addressing & Subnetting', 'Congestion Control'],
    recommendedLanguages: ['python', 'c', 'javascript'],
  },
];

export const LANGUAGE_LABELS: Record<CodingLanguage, string> = {
  python: 'Python 3',
  javascript: 'JavaScript (ES2022)',
  java: 'Java 17',
  cpp: 'C++20',
  c: 'C11',
};

export const SCORE_THRESHOLDS = {
  pro: 85,
  good: 65,
  average: 40,
};

export function classifyScore(score: number): Exclude<SkillLevel, 'Not Assessed'> {
  if (score >= SCORE_THRESHOLDS.pro) return 'Pro';
  if (score >= SCORE_THRESHOLDS.good) return 'Good';
  if (score >= SCORE_THRESHOLDS.average) return 'Average';
  return 'Beginner';
}

export const SKILL_LEVEL_META: Record<
  SkillLevel,
  { label: string; shortLabel: string; description: string; textClass: string; bgClass: string; borderClass: string }
> = {
  'Not Assessed': {
    label: 'Not Assessed',
    shortLabel: 'Unassessed',
    description: 'Take your first domain assessment to establish a baseline.',
    textClass: 'text-slate-600',
    bgClass: 'bg-slate-100',
    borderClass: 'border-slate-200',
  },
  Beginner: {
    label: 'Beginner',
    shortLabel: 'Beginner',
    description: 'Needs to develop fundamental concepts and guided problem solving.',
    textClass: 'text-rose-700',
    bgClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
  },
  Average: {
    label: 'Average',
    shortLabel: 'Average',
    description: 'Understands basic concepts but needs practice with edge cases and depth.',
    textClass: 'text-amber-800',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
  },
  Good: {
    label: 'Good',
    shortLabel: 'Good',
    description: 'Strong conceptual grasp and dependable problem-solving ability.',
    textClass: 'text-blue-700',
    bgClass: 'bg-blue-50',
    borderClass: 'border-blue-200',
  },
  Pro: {
    label: 'Pro',
    shortLabel: 'Pro',
    description: 'Advanced mastery with clean implementation and edge-case precision.',
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
  },
};

export function getDomainById(id: string): DomainDefinition | undefined {
  return DOMAINS.find((d) => d.id === id);
}

export function slugifyId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}
