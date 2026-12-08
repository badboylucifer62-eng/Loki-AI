import React, { useRef, useState } from 'react';
import { Mic, PhoneOff, Volume2, CheckCircle2, Sparkles } from 'lucide-react';
import type { InterviewEvaluation, LanguageCode, TranscriptTurn } from '../types';
import type { VoiceStatus } from '../hooks/useVoiceLive';

const INTERVIEW_QUESTIONS: { id: string; category: string; question: string }[] = [
  {
    id: 'sell_pen',
    category: 'Pitch & Discovery',
    question: 'Sell me your product—or this pen—in 60 seconds without rushing into features.',
  },
  {
    id: 'objection',
    category: 'Objection Handling',
    question: 'A prospect says "We already have a tool and no budget until next year." How do you respond?',
  },
  {
    id: 'rejection',
    category: 'Grit & Coachability',
    question: 'Tell me about a time you faced heavy rejection or missed a target. What did you change?',
  },
  {
    id: 'workflow',
    category: 'Outbound Process',
    question: 'Walk me through how you research a target account and run your daily cold call + email cadence.',
  },
  {
    id: 'why_sdr',
    category: 'Motivation',
    question: 'Why do you want to be an SDR right now, and what makes you stand out from other candidates?',
  },
];

interface InterviewPrepProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  status: VoiceStatus;
  turns: TranscriptTurn[];
  errorMessage: string;
  onStartVoiceInterview: (focus: string) => void;
  onStopVoiceInterview: () => void;
}

export const InterviewPrep: React.FC<InterviewPrepProps> = ({
  language,
  onChangeLanguage,
  status,
  turns,
  errorMessage,
  onStartVoiceInterview,
  onStopVoiceInterview,
}) => {
  const [selectedQ, setSelectedQ] = useState(INTERVIEW_QUESTIONS[0]);
  const [targetRole, setTargetRole] = useState('B2B SaaS SDR');
  const [answer, setAnswer] = useState('');
  const [evaluation, setEvaluation] = useState<InterviewEvaluation | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isPlayingModel, setIsPlayingModel] = useState(false);
  const [evalError, setEvalError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!answer.trim()) return;
    setIsEvaluating(true);
    setEvalError('');
    try {
      const res = await fetch('/api/interview/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: selectedQ.question,
          answer,
          language,
          targetRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to evaluate answer.');
      setEvaluation(data);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handlePlayModelAnswer = async () => {
    if (!evaluation?.upgradedAnswer || isPlayingModel) return;
    setIsPlayingModel(true);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: evaluation.upgradedAnswer,
          voiceName: 'Zephyr',
          style: 'Confident, articulate SDR candidate answering an interview question',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'TTS failed');
      if (audioRef.current) audioRef.current.pause();
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setIsPlayingModel(false);
      await audio.play();
    } catch {
      setIsPlayingModel(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Live Voice Mock Interview + Question Bank */}
      <div className="lg:col-span-5 space-y-6">
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h1 className="text-lg font-semibold text-white">SDR Interview Prep</h1>
            <p className="text-xs text-slate-400 mt-1">
              Run a live spoken mock interview on your microphone or test written answers against Hiring Manager rubrics.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Target Role</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Language</label>
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
                disabled={status === 'live' || status === 'connecting'}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              >
                <option value="en">English</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="hi">Hindi (हिन्दी)</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Live Voice Mock Interview</span>
              {status === 'live' && (
                <span className="text-xs font-mono text-emerald-400">HIRING MANAGER LIVE</span>
              )}
            </div>

            {errorMessage && <p className="text-xs text-red-400">{errorMessage}</p>}

            {status !== 'live' && status !== 'connecting' ? (
              <button
                type="button"
                onClick={() =>
                  onStartVoiceInterview(`${targetRole} interview focusing on: ${selectedQ.question}`)
                }
                className="w-full py-2.5 px-4 rounded-lg bg-sky-500 text-slate-950 text-sm font-semibold hover:bg-sky-400 transition-colors flex items-center justify-center gap-2"
              >
                <Mic className="w-4 h-4" />
                <span>Start Voice Interview</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopVoiceInterview}
                className="w-full py-2.5 px-4 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-500 transition-colors flex items-center justify-center gap-2"
              >
                <PhoneOff className="w-4 h-4" />
                <span>End Voice Interview</span>
              </button>
            )}
          </div>
        </section>

        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Interview Question Bank</h2>
          <div className="space-y-2">
            {INTERVIEW_QUESTIONS.map((q) => {
              const active = q.id === selectedQ.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setSelectedQ(q);
                    setEvaluation(null);
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    active
                      ? 'bg-sky-500/10 border-sky-500/50 text-white'
                      : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs text-slate-400">{q.category}</div>
                  <div className="text-xs font-medium mt-0.5 leading-relaxed">{q.question}</div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Right: Voice Interview Transcript + Structured Practice */}
      <div className="lg:col-span-7 space-y-6">
        {turns.length > 0 && (
          <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-3">
            <h2 className="text-sm font-semibold text-white">Live Interview Transcript</h2>
            <div className="max-h-64 overflow-y-auto space-y-3">
              {turns.map((t) => (
                <div key={t.id} className="text-xs leading-relaxed">
                  <span className="font-semibold text-slate-300">
                    {t.role === 'user' ? 'Candidate: ' : 'Hiring Manager: '}
                  </span>
                  <span className="text-slate-300">{t.text}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <form
          onSubmit={handleEvaluate}
          className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div>
            <span className="text-xs text-sky-400 font-medium">{selectedQ.category}</span>
            <h2 className="text-base font-semibold text-white mt-1">{selectedQ.question}</h2>
          </div>

          <textarea
            rows={5}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Write how you would answer this out loud in an SDR interview..."
            className="w-full rounded-lg bg-[#0B0F17] border border-slate-800 px-3.5 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />

          {evalError && <p className="text-xs text-red-400">{evalError}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!answer.trim() || isEvaluating}
              className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 disabled:opacity-50 transition-colors flex items-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isEvaluating ? 'Grading...' : 'Evaluate Answer'}</span>
            </button>
          </div>
        </form>

        {evaluation && (
          <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-white">Hiring Manager Feedback</h3>
                <p className="text-xs text-slate-300 mt-1">{evaluation.verdict}</p>
              </div>
              <button
                type="button"
                onClick={handlePlayModelAnswer}
                disabled={isPlayingModel}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:border-slate-600 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isPlayingModel ? 'Playing...' : 'Hear Model Answer'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold text-emerald-400">Strengths</h4>
                <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                  {evaluation.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold text-amber-400">Gaps to Close</h4>
                <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                  {evaluation.gaps.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Upgraded Spoken-Ready Answer</span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{evaluation.upgradedAnswer}</p>
            </div>

            <div className="text-xs text-slate-400">
              Expected follow-up probe:{' '}
              <span className="text-slate-200">{evaluation.followUpQuestion}</span>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
