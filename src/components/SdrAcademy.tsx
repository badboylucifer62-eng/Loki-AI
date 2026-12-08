import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Mic, Sparkles } from 'lucide-react';
import type { LanguageCode, LearningProgress, SdrLessonContent, SdrLevel } from '../types';
import { LANGUAGE_LABELS } from '../types';

export const SDR_TOPICS: { slug: string; title: string; focus: string }[] = [
  { slug: 'cold-calling', title: 'Cold Calling', focus: 'Pattern interrupts, tone, and booking calls' },
  { slug: 'cold-emailing', title: 'Cold Emailing', focus: 'Subject lines, relevance, and concise CTAs' },
  { slug: 'lead-generation', title: 'Lead Generation', focus: 'ICP targeting, list building, and buying signals' },
  { slug: 'lead-qualification', title: 'Lead Qualification', focus: 'MEDDIC, BANT, and qualifying pain early' },
  { slug: 'b2b-sales', title: 'B2B Sales', focus: 'Multi-threading and enterprise consensus' },
  { slug: 'b2c-sales', title: 'B2C Sales', focus: 'Urgency, trust-building, and rapid closing' },
  { slug: 'linkedin-prospecting', title: 'LinkedIn Prospecting', focus: 'Social selling, warm touches, and DMs' },
  { slug: 'sales-pitching', title: 'Sales Pitching', focus: '30-second hooks and outcome framing' },
  { slug: 'objection-handling', title: 'Objection Handling', focus: 'Acknowledge, isolate, and reframe pushback' },
  { slug: 'appointment-setting', title: 'Appointment Setting', focus: 'Securing firm calendar commitments' },
  { slug: 'follow-up-strategies', title: 'Follow-up Strategies', focus: 'Multi-channel persistence without spam' },
  { slug: 'crm-management', title: 'CRM Management', focus: 'Clean hygiene, notes, and next-step dates' },
  { slug: 'sales-pipeline-management', title: 'Sales Pipeline Management', focus: 'Stage velocity and coverage ratios' },
  { slug: 'negotiation', title: 'Negotiation', focus: 'Anchoring value and mutual give-get' },
  { slug: 'sales-analytics', title: 'Sales Analytics', focus: 'Connect rates, conversion math, and pacing' },
  { slug: 'business-development', title: 'Business Development', focus: 'Strategic territory and partner outreach' },
  { slug: 'communication-skills', title: 'Communication Skills', focus: 'Active listening, pacing, and clarity' },
  { slug: 'market-research', title: 'Market Research', focus: 'Industry trends and account intelligence' },
  { slug: 'competitor-analysis', title: 'Competitor Analysis', focus: 'Battlecards and trap-setting questions' },
  { slug: 'time-management', title: 'Time Management', focus: 'Call blocks, research sprints, and focus' },
];

interface SdrAcademyProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  progress: LearningProgress[];
  onSaveProgress: (input: {
    topicSlug: string;
    level: SdrLevel;
    completed: boolean;
    quizScore?: number;
  }) => Promise<void>;
  onStartVoiceDrill: (drillPrompt: string, topicTitle: string) => void;
  isSignedIn: boolean;
  onSignIn: () => void;
}

export const SdrAcademy: React.FC<SdrAcademyProps> = ({
  language,
  onChangeLanguage,
  progress,
  onSaveProgress,
  onStartVoiceDrill,
  isSignedIn,
  onSignIn,
}) => {
  const [selectedTopic, setSelectedTopic] = useState(SDR_TOPICS[0]);
  const [level, setLevel] = useState<SdrLevel>('beginner');
  const [lesson, setLesson] = useState<SdrLessonContent | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [selectedQuizOption, setSelectedQuizOption] = useState<number | null>(null);
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const progressMap = useMemo(() => {
    const map = new Map<string, LearningProgress>();
    for (const item of progress) {
      map.set(`${item.topicSlug}_${item.level}`, item);
    }
    return map;
  }, [progress]);

  const completedTopicsCount = useMemo(() => {
    const uniqueCompleted = new Set(progress.filter((p) => p.completed).map((p) => p.topicSlug));
    return uniqueCompleted.size;
  }, [progress]);

  const handleLoadLesson = async (topic = selectedTopic, targetLevel = level) => {
    setIsLoading(true);
    setError('');
    setSelectedQuizOption(null);
    setQuizSubmitted(false);
    try {
      const res = await fetch('/api/sdr/lesson', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicTitle: topic.title,
          level: targetLevel,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate lesson.');
      setLesson(data as SdrLessonContent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SDR lesson.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (selectedQuizOption === null || !lesson) return;
    setQuizSubmitted(true);
    const score = selectedQuizOption === lesson.correctOptionIndex ? 100 : 40;
    if (isSignedIn) {
      await onSaveProgress({
        topicSlug: selectedTopic.slug,
        level,
        completed: true,
        quizScore: score,
      });
    }
  };

  const currentRecord = progressMap.get(`${selectedTopic.slug}_${level}`);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: 20 SDR Topics Directory */}
      <div className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-white">SDR Intelligence Academy</h1>
            <p className="text-xs text-slate-400 mt-1">
              20 structured sales topics · Beginner, Intermediate & Advanced drills
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className="block text-xs text-slate-500">Completed</span>
            <span className="text-sm font-mono font-semibold text-sky-400">
              {completedTopicsCount}/20
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="block text-xs text-slate-400 mb-1.5">Level</span>
            <select
              value={level}
              onChange={(e) => {
                const next = e.target.value as SdrLevel;
                setLevel(next);
                setLesson(null);
              }}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>
          <div>
            <span className="block text-xs text-slate-400 mb-1.5">Language</span>
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              <option value="en">English</option>
              <option value="te">Telugu (తెలుగు)</option>
              <option value="hi">Hindi (हिन्दी)</option>
            </select>
          </div>
        </div>

        <div className="max-h-[480px] overflow-y-auto pr-1 space-y-1.5">
          {SDR_TOPICS.map((topic, idx) => {
            const active = topic.slug === selectedTopic.slug;
            const rec = progressMap.get(`${topic.slug}_${level}`);
            return (
              <button
                key={topic.slug}
                type="button"
                onClick={() => {
                  setSelectedTopic(topic);
                  setLesson(null);
                  setQuizSubmitted(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                  active
                    ? 'bg-sky-500/10 border-sky-500/50 text-white'
                    : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">
                    <span className="font-mono text-slate-500 mr-2">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {topic.title}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{topic.focus}</div>
                </div>
                {rec?.completed && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Lesson Workspace, Quiz & Voice Drill */}
      <div className="lg:col-span-7 space-y-6">
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="text-xs text-sky-400 font-medium capitalize">
                {level} · {LANGUAGE_LABELS[language].native}
                {currentRecord?.completed && (
                  <>
                    {' · '}
                    <span className="text-emerald-400">
                      Completed{currentRecord.quizScore !== undefined ? ` (${currentRecord.quizScore}%)` : ''}
                    </span>
                  </>
                )}
              </div>
              <h2 className="text-base font-semibold text-white mt-0.5">{selectedTopic.title}</h2>
            </div>

            <button
              type="button"
              onClick={() => void handleLoadLesson(selectedTopic, level)}
              disabled={isLoading}
              className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isLoading ? 'Generating Lesson...' : lesson ? 'Refresh Lesson' : 'Start Lesson'}</span>
            </button>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          {!lesson && !isLoading && (
            <div className="py-10 text-center space-y-3">
              <BookOpen className="w-7 h-7 text-slate-500 mx-auto" />
              <h3 className="text-sm font-medium text-slate-200">
                Load {selectedTopic.title} ({level})
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                LOKI AI prepares actionable frameworks, real-world sales dialogue examples, a practical drill, a voice practice prompt, and a quick mastery quiz in {LANGUAGE_LABELS[language].label}.
              </p>
            </div>
          )}

          {lesson && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-white">{lesson.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{lesson.summary}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                  <h4 className="text-xs font-semibold text-sky-400">Key Frameworks</h4>
                  <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                    {lesson.keyFrameworks.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                  <h4 className="text-xs font-semibold text-emerald-400">Practical Exercise</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">{lesson.practicalExercise}</p>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold text-slate-300">Real-World Example</h4>
                <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {lesson.realWorldExample}
                </p>
              </div>

              {/* Voice Drill CTA */}
              <div className="p-4 rounded-lg bg-sky-500/10 border border-sky-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-sky-300">Voice-Based Training Drill</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{lesson.voiceDrillPrompt}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartVoiceDrill(lesson.voiceDrillPrompt, selectedTopic.title)}
                  className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Practice on Mic</span>
                </button>
              </div>

              {/* Interactive Quiz */}
              <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-white">Knowledge Check Quiz</div>
                <p className="text-xs text-slate-300">{lesson.quizQuestion}</p>
                <div className="space-y-2">
                  {lesson.quizOptions.map((opt, idx) => {
                    const isSelected = selectedQuizOption === idx;
                    const isCorrect = idx === lesson.correctOptionIndex;
                    let borderClass = 'border-slate-800 text-slate-300 hover:border-slate-700';
                    if (quizSubmitted) {
                      if (isCorrect) borderClass = 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200';
                      else if (isSelected) borderClass = 'border-red-500/60 bg-red-500/10 text-red-200';
                    } else if (isSelected) {
                      borderClass = 'border-sky-500 bg-sky-500/10 text-white';
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={quizSubmitted}
                        onClick={() => setSelectedQuizOption(idx)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-xs transition-colors ${borderClass}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  {!isSignedIn ? (
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="text-xs text-sky-400 hover:text-sky-300 underline underline-offset-2"
                    >
                      Sign in to save lesson progress
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">
                      {quizSubmitted
                        ? selectedQuizOption === lesson.correctOptionIndex
                          ? 'Correct · Progress saved (100%)'
                          : 'Saved as reviewed (40%) · Review framework above'
                        : 'Select an answer to complete this module'}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={selectedQuizOption === null || quizSubmitted}
                    onClick={() => void handleSubmitQuiz()}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-100 text-slate-900 text-xs font-semibold hover:bg-white disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                  >
                    Submit Answer
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
