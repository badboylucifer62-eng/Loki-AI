import React, { useEffect, useMemo, useState } from 'react';
import { PhoneCall, PhoneOff, Mic, MicOff, Sparkles, History } from 'lucide-react';
import type { CallAnalysis, LanguageCode, SessionRecord, TranscriptTurn } from '../types';
import { LANGUAGE_LABELS } from '../types';
import type { VoiceStatus } from '../hooks/useVoiceLive';

const CUSTOMER_PERSONALITIES = [
  'Interested Customer',
  'Busy Customer',
  'Angry Customer',
  'Uninterested Customer',
  'Price-sensitive Customer',
  'Decision Maker',
  'Gatekeeper',
  'Confused Customer',
];

const CRITERIA_LABELS: { key: keyof CallAnalysis['criteriaScores']; label: string }[] = [
  { key: 'introduction', label: 'Introduction' },
  { key: 'openingStatement', label: 'Opening Statement' },
  { key: 'confidence', label: 'Confidence' },
  { key: 'communication', label: 'Communication' },
  { key: 'activeListening', label: 'Active Listening' },
  { key: 'questioningSkills', label: 'Questioning Skills' },
  { key: 'productExplanation', label: 'Product Explanation' },
  { key: 'objectionHandling', label: 'Objection Handling' },
  { key: 'closingSkills', label: 'Closing Skills' },
];

interface CallScenario {
  id: string;
  title: string;
  persona: string;
  personality: string;
  context: string;
  defaultLang: LanguageCode;
}

const SCENARIOS: CallScenario[] = [
  {
    id: 'vp_eng',
    title: 'Busy VP of Engineering',
    persona: 'Rohan Kulkarni · VP Engineering · 240-person FinTech',
    personality: 'Busy Customer',
    context:
      'VP of Engineering who hates generic SDR pitches, has 45 seconds before a standup, and challenges your relevance right away.',
    defaultLang: 'en',
  },
  {
    id: 'hyd_ops',
    title: 'Hyderabad Operations Director (Telugu)',
    persona: 'Srinivas Rao · Director of Ops · Logistics Tech',
    personality: 'Uninterested Customer',
    context:
      'Operations Director in Hyderabad speaking Telugu mixed with English business terms. Skeptical about switching vendors mid-quarter.',
    defaultLang: 'te',
  },
  {
    id: 'blr_founder',
    title: 'Price-Sensitive SaaS Founder (Hindi)',
    persona: 'Ananya Verma · Co-Founder · B2B Commerce',
    personality: 'Price-sensitive Customer',
    context:
      'Direct startup founder who speaks Hindi/Hinglish, guards budget closely, and pushes back with "Send me pricing on email first."',
    defaultLang: 'hi',
  },
  {
    id: 'gatekeeper',
    title: 'Executive Assistant Gatekeeper',
    persona: 'Meera Nair · Executive Assistant to CRO',
    personality: 'Gatekeeper',
    context:
      'Protective Executive Assistant screening cold calls for the CRO. Only connects callers who state clear relevance without sounding scripted.',
    defaultLang: 'en',
  },
];

interface CallSimulatorProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  status: VoiceStatus;
  isMuted: boolean;
  onToggleMute: () => void;
  micLevel: number;
  speakerLevel: number;
  isAssistantSpeaking: boolean;
  turns: TranscriptTurn[];
  errorMessage: string;
  sessions: SessionRecord[];
  onStartSim: (
    scenarioText: string,
    difficulty: string,
    title: string,
    personality: string,
  ) => void;
  onStopSim: () => void;
  onAnalyzeCall: (
    turns: TranscriptTurn[],
    scenarioTitle: string,
    personality: string,
  ) => Promise<CallAnalysis | null>;
}

export const CallSimulator: React.FC<CallSimulatorProps> = ({
  language,
  onChangeLanguage,
  status,
  isMuted,
  onToggleMute,
  micLevel,
  speakerLevel,
  isAssistantSpeaking,
  turns,
  errorMessage,
  sessions,
  onStartSim,
  onStopSim,
  onAnalyzeCall,
}) => {
  const [selectedId, setSelectedId] = useState<string>(SCENARIOS[0].id);
  const [personality, setPersonality] = useState<string>(SCENARIOS[0].personality);
  const [difficulty, setDifficulty] = useState<'Warm' | 'Guarded' | 'Tough Objection'>('Guarded');
  const [customScenario, setCustomScenario] = useState('');
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [analysis, setAnalysis] = useState<CallAnalysis | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');

  const selectedScenario = SCENARIOS.find((s) => s.id === selectedId) || SCENARIOS[0];

  const simHistory = useMemo(
    () => sessions.filter((s) => s.mode === 'call_sim').slice(0, 8),
    [sessions],
  );

  useEffect(() => {
    if (status !== 'live') return;
    const timer = window.setInterval(() => {
      setSecondsElapsed((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleLaunch = () => {
    setAnalysis(null);
    setAnalyzeError('');
    setSecondsElapsed(0);
    const contextText = customScenario.trim() || selectedScenario.context;
    onStartSim(contextText, difficulty, selectedScenario.title, personality);
  };

  const handleEndAndScore = async () => {
    onStopSim();
    if (turns.length === 0) return;
    setIsAnalyzing(true);
    setAnalyzeError('');
    try {
      const res = await onAnalyzeCall(turns, selectedScenario.title, personality);
      if (res) setAnalysis(res);
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Failed to evaluate call.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Prospect Selector, 8 Personalities & History */}
      <div className="lg:col-span-5 space-y-6">
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h1 className="text-lg font-semibold text-white">AI Cold Calling Simulator</h1>
            <p className="text-xs text-slate-400 mt-1">
              Practice live two-way calls across 8 distinct buyer personalities and get scored across 9 SDR criteria.
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs text-slate-400">Select Prospect Scenario</span>
            <div className="space-y-2">
              {SCENARIOS.map((sc) => {
                const active = sc.id === selectedId;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    disabled={status === 'live' || status === 'connecting'}
                    onClick={() => {
                      setSelectedId(sc.id);
                      setPersonality(sc.personality);
                      onChangeLanguage(sc.defaultLang);
                    }}
                    className={`w-full text-left p-3.5 rounded-lg border transition-colors ${
                      active
                        ? 'bg-sky-500/10 border-sky-500/50 text-white'
                        : 'bg-[#0B0F17] border-slate-800 text-slate-300 hover:border-slate-700'
                    } disabled:opacity-60`}
                  >
                    <div className="text-sm font-medium">{sc.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {sc.persona} · {LANGUAGE_LABELS[sc.defaultLang].native}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Customer Personality (8 Modes)
            </label>
            <select
              value={personality}
              onChange={(e) => setPersonality(e.target.value)}
              disabled={status === 'live' || status === 'connecting'}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {CUSTOMER_PERSONALITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Difficulty</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                disabled={status === 'live' || status === 'connecting'}
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              >
                <option value="Warm">Warm</option>
                <option value="Guarded">Guarded</option>
                <option value="Tough Objection">Tough Objection</option>
              </select>
            </div>
            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Call Language</span>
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

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Custom Prospect Note (Optional)
            </label>
            <input
              type="text"
              value={customScenario}
              onChange={(e) => setCustomScenario(e.target.value)}
              disabled={status === 'live' || status === 'connecting'}
              placeholder="e.g., Just raised Series B, worried about rep ramp time"
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-950/50 border border-red-800/70 text-xs text-red-200">
              {errorMessage}
            </div>
          )}

          {/* Call Timer & Actions */}
          <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs text-slate-500">Call Timer</span>
              <span className="text-lg font-mono font-semibold text-white">
                {formatDuration(secondsElapsed)}
              </span>
            </div>

            {status !== 'live' && status !== 'connecting' ? (
              <button
                type="button"
                onClick={handleLaunch}
                className="px-4 py-2.5 rounded-lg bg-emerald-500 text-slate-950 text-sm font-semibold hover:bg-emerald-400 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Dial Prospect</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="p-2.5 rounded-lg border border-slate-700 text-slate-200 hover:border-slate-600 transition-colors"
                  title={isMuted ? 'Unmute mic' : 'Mute mic'}
                >
                  {isMuted ? <MicOff className="w-4 h-4 text-amber-400" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleEndAndScore}
                  className="px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-500 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>Hang Up & Score</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Call Practice History */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-white">Call Practice History</h2>
          </div>
          {simHistory.length === 0 ? (
            <p className="text-xs text-slate-500">
              Completed simulation calls and scores appear here.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/80 max-h-56 overflow-y-auto pr-1">
              {simHistory.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-200 truncate">{item.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {[item.personality, LANGUAGE_LABELS[item.language]?.native, new Date(item.updatedAtMs).toLocaleDateString()]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="text-xs font-mono font-semibold text-emerald-400 shrink-0">
                    {typeof item.score === 'number' ? `${item.score}/100` : '—'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right: Live Call Feed & 9-Criteria Scorecard */}
      <div className="lg:col-span-7 space-y-6">
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4 min-h-[340px] flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                {selectedScenario.title} · {personality}
              </h2>
              <p className="text-xs text-slate-400">
                {status === 'live'
                  ? isAssistantSpeaking
                    ? 'Prospect is speaking...'
                    : `Connected · Mic level ${Math.round(micLevel * 100)}%`
                  : 'Press Dial Prospect to start a live voice roleplay'}
              </p>
            </div>
            {status === 'live' && (
              <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
                <span>ACTIVE</span>
                <span className="text-slate-500">
                  {Math.round((isAssistantSpeaking ? speakerLevel : micLevel) * 100)}%
                </span>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-4 max-h-80">
            {turns.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm text-slate-300">No call transcript yet</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  When you dial, speak your cold call opener right away—just like a real prospect picking up the phone.
                </p>
              </div>
            ) : (
              turns.map((t) => (
                <div key={t.id} className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-300">
                      {t.role === 'user' ? 'You (SDR)' : 'Prospect'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{t.timestamp}</span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed bg-[#0B0F17] border border-slate-800 rounded-lg px-3.5 py-2.5">
                    {t.text}
                  </p>
                </div>
              ))
            )}
          </div>

          {turns.length > 0 && status === 'idle' && !analysis && !isAnalyzing && (
            <div className="pt-2 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={handleEndAndScore}
                className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors flex items-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Evaluate 9-Criteria Score</span>
              </button>
            </div>
          )}
        </section>

        {(isAnalyzing || analyzeError || analysis) && (
          <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-white">9-Criteria SDR Call Scorecard</h3>
              {analysis && (
                <div className="text-lg font-mono font-bold text-emerald-400">
                  {analysis.totalScore}/100
                </div>
              )}
            </div>

            {isAnalyzing && (
              <p className="text-xs text-slate-400">Scoring your transcript across all 9 criteria...</p>
            )}
            {analyzeError && <p className="text-xs text-red-400">{analyzeError}</p>}

            {analysis && (
              <div className="space-y-4 text-sm">
                <p className="text-slate-200 leading-relaxed">{analysis.overallSummary}</p>

                {analysis.criteriaScores && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {CRITERIA_LABELS.map((c) => {
                      const val = analysis.criteriaScores[c.key] ?? 0;
                      return (
                        <div
                          key={c.key}
                          className="p-3 rounded-lg bg-[#0B0F17] border border-slate-800 flex items-center justify-between gap-2"
                        >
                          <span className="text-xs text-slate-300 truncate">{c.label}</span>
                          <span className="text-xs font-mono font-semibold text-sky-400 shrink-0">
                            {val}/10
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                    <h4 className="text-xs font-semibold text-emerald-400">What Worked</h4>
                    <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                      {analysis.strengths.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                    <h4 className="text-xs font-semibold text-amber-400">Sharpen Next Time</h4>
                    <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                      {analysis.improvements.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-1.5">
                  <h4 className="text-xs font-semibold text-sky-400">Objection Rewrite</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {analysis.objectionHandlingTips}
                  </p>
                </div>

                <div className="text-xs text-slate-400">
                  Next recommended drill: <span className="text-slate-200">{analysis.nextDrill}</span>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
