import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
  Plus,
  Trash2,
  History,
  Settings2,
  Download,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import type {
  LanguageCode,
  MemoryCategory,
  SessionRecord,
  TranscriptTurn,
  UserMemory,
} from '../types';
import { LANGUAGE_LABELS } from '../types';
import type { VoiceStatus } from '../hooks/useVoiceLive';

const EMBLEM_SRC = '/src/assets/images/loki_assistant_emblem_1796709985949.jpg';

const QUICK_PROMPTS: Record<LanguageCode, string[]> = {
  en: [
    'Drill my 30-second cold call opener',
    'How do I respond to "Just send me an email"?',
    'Review my upcoming follow-ups and priorities',
    'Help me qualify a skeptical VP on discovery',
  ],
  te: [
    'తెలుగులో నా 30 సెకన్ల కోల్డ్ కాల్ ఓపెనర్ ప్రాక్టీస్ చేయించు',
    '"ఇప్పుడే బిజీగా ఉన్నాను" అంటే ఎలా స్పందించాలి?',
    'నా లీడ్స్ కోసం ఫాలో-అప్ ప్లాన్ చెప్పు',
  ],
  hi: [
    'हिंदी में मेरी 30 सेकंड की कोल्ड कॉल ओपनिंग की प्रैक्टिस कराओ',
    'अगर क्लाइंट कहे "अभी बजट नहीं है" तो क्या जवाब दूं?',
    'आज के फॉलो-अप्स और सेल्स स्ट्रैटेजी बताओ',
  ],
};

const VOICE_OPTIONS = [
  { id: 'Zephyr', label: 'Zephyr (Warm Coach)' },
  { id: 'Kore', label: 'Kore (Executive)' },
  { id: 'Puck', label: 'Puck (Energetic)' },
  { id: 'Charon', label: 'Charon (Calm)' },
  { id: 'Fenrir', label: 'Fenrir (Direct)' },
];

const MEMORY_CATEGORIES: { id: MemoryCategory; label: string }[] = [
  { id: 'goal', label: 'Career Goal' },
  { id: 'script', label: 'Saved Script' },
  { id: 'preference', label: 'Preference' },
  { id: 'progress', label: 'Training Progress' },
  { id: 'task', label: 'Important Task' },
  { id: 'summary', label: 'Summary' },
];

interface VoiceStudioProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  voiceName: string;
  onChangeVoiceName: (voice: string) => void;
  status: VoiceStatus;
  errorMessage: string;
  isMuted: boolean;
  onToggleMute: () => void;
  micLevel: number;
  speakerLevel: number;
  isAssistantSpeaking: boolean;
  turns: TranscriptTurn[];
  onStartVoice: () => void;
  onStopVoice: () => void;
  onSendMessage: (text: string) => Promise<void>;
  isTextSending: boolean;
  sessions: SessionRecord[];
  activeSessionId: string | null;
  onSelectSession: (session: SessionRecord) => void;
  onNewSession: () => void;
  onDeleteSession: (sessionId: string) => void;
  userPitch: string;
  onSavePitch: (pitch: string) => Promise<void>;
  isSignedIn: boolean;
  onSignIn: () => void;
  memoryCount: number;
  dueFollowUpsCount: number;
  memoryEnabled: boolean;
  onToggleMemoryEnabled: (enabled: boolean) => Promise<void>;
  memories: UserMemory[];
  onUpsertMemory: (input: {
    id?: string;
    category: MemoryCategory;
    key: string;
    content: string;
  }) => Promise<void>;
  onDeleteMemory: (memoryId: string) => Promise<void>;
}

export const VoiceStudio: React.FC<VoiceStudioProps> = ({
  language,
  onChangeLanguage,
  voiceName,
  onChangeVoiceName,
  status,
  errorMessage,
  isMuted,
  onToggleMute,
  micLevel,
  speakerLevel,
  isAssistantSpeaking,
  turns,
  onStartVoice,
  onStopVoice,
  onSendMessage,
  isTextSending,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  userPitch,
  onSavePitch,
  isSignedIn,
  onSignIn,
  memoryCount,
  dueFollowUpsCount,
  memoryEnabled,
  onToggleMemoryEnabled,
  memories,
  onUpsertMemory,
  onDeleteMemory,
}) => {
  const [draftText, setDraftText] = useState('');
  const [showPitchDrawer, setShowPitchDrawer] = useState(false);
  const [pitchDraft, setPitchDraft] = useState(userPitch);
  const [emblemError, setEmblemError] = useState(false);

  const [memorySubTab, setMemorySubTab] = useState<'chats' | 'vault'>('chats');
  const [editingMemoryId, setEditingMemoryId] = useState<string | undefined>(undefined);
  const [memCategory, setMemCategory] = useState<MemoryCategory>('goal');
  const [memKey, setMemKey] = useState('');
  const [memContent, setMemContent] = useState('');
  const [memError, setMemError] = useState('');
  const [isSavingMem, setIsSavingMem] = useState(false);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPitchDraft(userPitch);
  }, [userPitch]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length]);

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean || isTextSending) return;
    setDraftText('');
    await onSendMessage(clean);
  };

  const handleSaveMemoryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemError('');
    setIsSavingMem(true);
    try {
      await onUpsertMemory({
        id: editingMemoryId,
        category: memCategory,
        key: memKey,
        content: memContent,
      });
      setEditingMemoryId(undefined);
      setMemKey('');
      setMemContent('');
    } catch (err) {
      setMemError(err instanceof Error ? err.message : 'Failed to save memory.');
    } finally {
      setIsSavingMem(false);
    }
  };

  const handleExportMemories = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      memoryEnabled,
      memories: memories.map((m) => ({
        category: m.category,
        key: m.key,
        content: m.content,
        updatedAt: new Date(m.updatedAtMs).toISOString(),
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `loki-ai-memories-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeLevel = isAssistantSpeaking ? speakerLevel : micLevel;
  const barCount = 28;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Acoustic Voice Console & Past Memory */}
      <div className="lg:col-span-5 space-y-6">
        {/* Acoustic Console */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-lg overflow-hidden border border-slate-800 bg-[#0B0F17] shrink-0 flex items-center justify-center">
                {!emblemError ? (
                  <img
                    src={EMBLEM_SRC}
                    alt="LOKI AI acoustic condenser emblem"
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Mic className="w-5 h-5 text-sky-400" />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-semibold text-white tracking-tight truncate">
                  LOKI Voice Studio
                </h1>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>
                    {status === 'live'
                      ? isAssistantSpeaking
                        ? 'LOKI speaking'
                        : isMuted
                          ? 'Mic muted'
                          : 'Listening on mic'
                      : status === 'connecting'
                        ? 'Connecting audio'
                        : 'Ready on microphone'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{LANGUAGE_LABELS[language].native}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPitchDrawer((v) => !v)}
              className="p-2.5 rounded-lg border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors shrink-0"
              title="Product pitch & context"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>

          {showPitchDrawer && (
            <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-3">
              <label className="block text-xs font-medium text-slate-300">
                Your Product / Sales Pitch Context
              </label>
              <textarea
                rows={3}
                value={pitchDraft}
                onChange={(e) => setPitchDraft(e.target.value)}
                placeholder="e.g., I sell an AI revenue intelligence platform to mid-market VP Sales teams ($18k ACV)."
                className="w-full rounded-lg bg-[#111827] border border-slate-800 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPitchDrawer(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onSavePitch(pitchDraft);
                    setShowPitchDrawer(false);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors"
                >
                  Save Context
                </button>
              </div>
            </div>
          )}

          {/* Language & Voice Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Language</span>
              <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
                {(['en', 'te', 'hi'] as LanguageCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onChangeLanguage(code)}
                    className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      language === code
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {code === 'en' ? 'English' : code === 'te' ? 'తెలుగు' : 'हिन्दी'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="loki-voice-select" className="block text-xs text-slate-400 mb-1.5">
                LOKI Voice
              </label>
              <select
                id="loki-voice-select"
                value={voiceName}
                onChange={(e) => onChangeVoiceName(e.target.value)}
                disabled={status === 'live' || status === 'connecting'}
                className="w-full h-[38px] px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500 disabled:opacity-60"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Real-Time Acoustic Visualizer */}
          <div className="bg-[#0B0F17] border border-slate-800 rounded-lg px-4 py-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
              <span>
                {status === 'live'
                  ? isAssistantSpeaking
                    ? 'OUTPUT 24kHz'
                    : 'MIC INPUT 16kHz'
                  : 'AUDIO STANDBY'}
              </span>
              <span>
                {memoryEnabled ? `${memoryCount} memories` : 'memory paused'} · {dueFollowUpsCount} follow-ups
              </span>
            </div>

            <div className="h-14 flex items-center justify-between gap-1" aria-hidden="true">
              {Array.from({ length: barCount }).map((_, idx) => {
                const centerBias = 1 - Math.abs(idx - (barCount - 1) / 2) / (barCount / 2);
                const wave =
                  status === 'live'
                    ? Math.max(
                        0.12,
                        Math.min(
                          1,
                          0.14 +
                            activeLevel *
                              (0.55 + centerBias * 0.65) *
                              (0.65 + 0.35 * Math.sin(idx * 0.9 + activeLevel * 12)),
                        ),
                      )
                    : 0.12 + centerBias * 0.08;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-sm transition-transform duration-75 ${
                      status === 'live'
                        ? isAssistantSpeaking
                          ? 'bg-emerald-400'
                          : isMuted
                            ? 'bg-slate-700'
                            : 'bg-sky-400'
                        : 'bg-slate-800'
                    }`}
                    style={{
                      height: '100%',
                      transform: `scaleY(${wave})`,
                    }}
                  />
                );
              })}
            </div>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-red-950/50 border border-red-800/70 text-xs text-red-200">
              {errorMessage}
            </div>
          )}

          {/* Primary Microphone Controls */}
          <div className="flex items-center gap-3">
            {status !== 'live' && status !== 'connecting' ? (
              <button
                type="button"
                onClick={onStartVoice}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-sky-500 text-slate-950 text-sm font-semibold hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Mic className="w-4 h-4" />
                <span>Start Microphone</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onToggleMute}
                  disabled={status !== 'live'}
                  className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isMuted
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                      : 'bg-[#0B0F17] border-slate-700 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  {isMuted ? <MicOff className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  <span>{isMuted ? 'Unmute' : 'Mute Mic'}</span>
                </button>
                <button
                  type="button"
                  onClick={onStopVoice}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>{status === 'connecting' ? 'Cancel' : 'End Voice Session'}</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* Past Conversation & Approved Personal Memory Vault */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setMemorySubTab('chats')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  memorySubTab === 'chats' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Past Chats
              </button>
              <button
                type="button"
                onClick={() => setMemorySubTab('vault')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  memorySubTab === 'vault' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Personal Memory ({memories.length})
              </button>
            </div>

            {memorySubTab === 'chats' ? (
              <button
                type="button"
                onClick={onNewSession}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:border-slate-600 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Chat</span>
              </button>
            ) : (
              isSignedIn && (
                <button
                  type="button"
                  onClick={handleExportMemories}
                  disabled={memories.length === 0}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:border-slate-600 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>
              )
            )}
          </div>

          {!isSignedIn ? (
            <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                Sign in with Google to save voice transcripts, manage approved personal memories, and sync leads across devices.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 text-slate-900 hover:bg-white transition-colors"
              >
                Sign In to Save Memory
              </button>
            </div>
          ) : memorySubTab === 'chats' ? (
            sessions.length === 0 ? (
              <div className="py-3 flex items-center gap-2 text-xs text-slate-400">
                <History className="w-4 h-4 text-slate-500 shrink-0" />
                <span>No saved sessions yet. Start talking or send a message to create your first chat.</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 max-h-64 overflow-y-auto pr-1">
                {sessions.map((sess) => {
                  const isSelected = activeSessionId === sess.id;
                  return (
                    <div
                      key={sess.id}
                      className={`py-2.5 flex items-start justify-between gap-3 ${
                        isSelected ? 'text-white' : 'text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectSession(sess)}
                        className="text-left min-w-0 flex-1 group"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-medium truncate group-hover:text-sky-400 transition-colors ${
                              isSelected ? 'text-sky-400' : 'text-slate-200'
                            }`}
                          >
                            {sess.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                          <span>{sess.mode.replace('_', ' ')}</span>
                          <span aria-hidden="true">·</span>
                          <span>{LANGUAGE_LABELS[sess.language]?.native || sess.language}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            {new Date(sess.updatedAtMs).toLocaleDateString()}
                          </span>
                        </div>
                        {sess.summary && (
                          <p className="text-xs text-slate-400 mt-1 line-clamp-2">{sess.summary}</p>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(sess.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 transition-colors shrink-0"
                        title="Delete session"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-lg bg-[#0B0F17] border border-slate-800">
                <div>
                  <div className="text-xs font-medium text-slate-200">Personal Memory Context</div>
                  <div className="text-xs text-slate-500">
                    {memoryEnabled ? 'Active in voice & coaching' : 'Paused · Not injected into prompts'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onToggleMemoryEnabled(!memoryEnabled)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    memoryEnabled
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {memoryEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <form onSubmit={handleSaveMemoryItem} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={memCategory}
                    onChange={(e) => setMemCategory(e.target.value as MemoryCategory)}
                    className="h-8 px-2.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                  >
                    {MEMORY_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={memKey}
                    onChange={(e) => setMemKey(e.target.value)}
                    placeholder="Label (e.g., Q2 Quota)"
                    className="h-8 px-2.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={memContent}
                    onChange={(e) => setMemContent(e.target.value)}
                    placeholder="Approved detail to remember (never store passwords/cards)..."
                    className="flex-1 h-8 px-2.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                  {editingMemoryId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMemoryId(undefined);
                        setMemKey('');
                        setMemContent('');
                      }}
                      className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white"
                      title="Cancel edit"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSavingMem}
                    className="h-8 px-3 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 disabled:opacity-50 flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{editingMemoryId ? 'Update' : 'Save'}</span>
                  </button>
                </div>
                {memError && <p className="text-xs text-red-400">{memError}</p>}
              </form>

              {memories.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No approved memories yet. Add goals, saved scripts, or preferences above.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/80 max-h-48 overflow-y-auto pr-1">
                  {memories.map((m) => (
                    <div key={m.id} className="py-2 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-200 truncate">
                          {m.key}{' '}
                          <span className="text-slate-500 font-normal">· {m.category}</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5 break-words">{m.content}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemoryId(m.id);
                            setMemCategory(m.category);
                            setMemKey(m.key);
                            setMemContent(m.content);
                          }}
                          className="p-1 text-slate-500 hover:text-sky-400 transition-colors"
                          title="Edit memory"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteMemory(m.id)}
                          className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                          title="Delete memory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Live Transcript & Interactive Coaching */}
      <div className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-xl flex flex-col min-h-[600px] max-h-[760px]">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Live Conversation & Transcript</h2>
            <p className="text-xs text-slate-400">
              Speak naturally in English, Telugu, or Hindi — or type below
            </p>
          </div>
          {status === 'live' && (
            <div className="flex items-center gap-2 text-xs text-slate-300 font-mono shrink-0">
              {isAssistantSpeaking ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : isMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-sky-400" />
              )}
              <span>{isAssistantSpeaking ? 'SPEAKING' : isMuted ? 'MUTED' : 'LIVE MIC'}</span>
            </div>
          )}
        </div>

        {/* Transcript Feed */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {turns.length === 0 ? (
            <div className="py-8 space-y-6">
              <div className="space-y-2 max-w-lg">
                <h3 className="text-base font-semibold text-white">
                  Ready for two-way SDR voice coaching
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Click Start Microphone to talk live with LOKI AI. You can practice cold calls, ask for objection scripts, dictate new leads or follow-ups, or switch between English, Telugu, and Hindi mid-conversation.
                </p>
              </div>
              <div className="space-y-2">
                <span className="block text-xs text-slate-500">Quick coaching prompts</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {QUICK_PROMPTS[language].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => onSendMessage(prompt)}
                      className="text-left p-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-300 hover:border-sky-500/60 hover:text-white transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                  <span>{turn.role === 'user' ? 'You' : 'LOKI AI'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{turn.timestamp}</span>
                </div>
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    turn.role === 'user'
                      ? 'bg-sky-500/15 border border-sky-500/30 text-slate-100'
                      : 'bg-[#0B0F17] border border-slate-800 text-slate-200'
                  }`}
                >
                  {turn.text}
                </div>
              </div>
            ))
          )}
          <div ref={transcriptEndRef} />
        </div>

        {/* Text Input Bar */}
        <form
          onSubmit={handleSubmitText}
          className="px-6 py-4 border-t border-slate-800 flex items-center gap-3"
        >
          <input
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder={
              status === 'live'
                ? 'Type to steer LOKI AI during live voice...'
                : 'Message LOKI AI (or press Start Microphone above)...'
            }
            className="flex-1 h-10 px-3.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={!draftText.trim() || isTextSending}
            className="h-10 px-4 rounded-lg bg-sky-500 text-slate-950 text-sm font-medium hover:bg-sky-400 disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{isTextSending ? 'Sending' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
