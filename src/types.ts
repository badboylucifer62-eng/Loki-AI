export type LanguageCode = 'en' | 'te' | 'hi';

export type WorkspaceTab = 'voice' | 'simulator' | 'emails' | 'training' | 'crm';

export type LeadStage =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'interested'
  | 'meeting_scheduled'
  | 'converted'
  | 'lost'
  | 'discovery'
  | 'closed';

export type FollowUpPriority = 'high' | 'medium' | 'low';

export type SessionMode = 'voice_coach' | 'call_sim' | 'interview_prep' | 'sales_manager';

export type MemoryCategory = 'preference' | 'goal' | 'script' | 'progress' | 'summary' | 'task';

export type SdrLevel = 'beginner' | 'intermediate' | 'advanced';

export interface TranscriptTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: LanguageCode;
  timestamp: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  preferredLanguage: LanguageCode;
  memoryEnabled: boolean;
  targetRole?: string;
  productPitch?: string;
}

export interface UserMemory {
  id: string;
  ownerId: string;
  category: MemoryCategory;
  key: string;
  content: string;
  approved: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LearningProgress {
  id: string;
  ownerId: string;
  topicSlug: string;
  level: SdrLevel;
  completed: boolean;
  quizScore?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SessionRecord {
  id: string;
  ownerId: string;
  mode: SessionMode;
  language: LanguageCode;
  title: string;
  summary?: string;
  scenario?: string;
  personality?: string;
  difficulty?: string;
  score?: number;
  feedback?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Lead {
  id: string;
  ownerId: string;
  name: string;
  company: string;
  role?: string;
  email?: string;
  phone?: string;
  contact?: string;
  industry?: string;
  location?: string;
  leadSource?: string;
  requirements?: string;
  stage: LeadStage;
  language: LanguageCode;
  notes?: string;
  nextFollowUpAt?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FollowUp {
  id: string;
  ownerId: string;
  leadId?: string;
  leadName?: string;
  title: string;
  dueDate: string;
  reminderTime?: string;
  priority: FollowUpPriority;
  completed: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface EmailDraft {
  id: string;
  ownerId: string;
  leadId?: string;
  channel?: string;
  subject: string;
  body: string;
  language: LanguageCode;
  framework: string;
  critique?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CallCriteriaScores {
  introduction: number;
  openingStatement: number;
  confidence: number;
  communication: number;
  activeListening: number;
  questioningSkills: number;
  productExplanation: number;
  objectionHandling: number;
  closingSkills: number;
}

export interface CallAnalysis {
  totalScore: number;
  criteriaScores: CallCriteriaScores;
  overallSummary: string;
  strengths: string[];
  improvements: string[];
  objectionHandlingTips: string;
  nextDrill: string;
  sessionSummary: string;
}

export interface EmailGenerationResult {
  subject: string;
  body: string;
  critique: string;
  improvements: string[];
  subjectAlternatives: string[];
}

export interface InterviewEvaluation {
  verdict: string;
  strengths: string[];
  gaps: string[];
  upgradedAnswer: string;
  followUpQuestion: string;
}

export interface SdrLessonContent {
  title: string;
  summary: string;
  keyFrameworks: string[];
  realWorldExample: string;
  practicalExercise: string;
  voiceDrillPrompt: string;
  quizQuestion: string;
  quizOptions: string[];
  correctOptionIndex: number;
}

export interface SalesManagerPlan {
  headline: string;
  strategySummary: string;
  actionPlan: string[];
  priorityOutreach: string[];
  coachingFocus: string;
}

export const LANGUAGE_LABELS: Record<LanguageCode, { label: string; native: string }> = {
  en: { label: 'English', native: 'English' },
  te: { label: 'Telugu', native: 'తెలుగు' },
  hi: { label: 'Hindi', native: 'हिन्दी' },
};
