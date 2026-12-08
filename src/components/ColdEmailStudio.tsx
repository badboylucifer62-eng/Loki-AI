import React, { useRef, useState } from 'react';
import { Copy, Check, Mail, Volume2, Save, Trash2, Wand2 } from 'lucide-react';
import type { EmailDraft, EmailGenerationResult, LanguageCode, Lead } from '../types';
import { LANGUAGE_LABELS } from '../types';

interface ColdEmailStudioProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  leads: Lead[];
  drafts: EmailDraft[];
  onSaveDraft: (draft: {
    channel?: string;
    subject: string;
    body: string;
    language: LanguageCode;
    framework: string;
    critique?: string;
    leadId?: string;
  }) => Promise<void>;
  onDeleteDraft: (draftId: string) => Promise<void>;
  isSignedIn: boolean;
  onSignIn: () => void;
}

const CHANNELS = [
  'Cold Email',
  'Follow-up Email',
  'LinkedIn Message',
  'LinkedIn Connection Request',
  'WhatsApp Business Message',
  'Meeting Invitation',
  'Sales Pitch',
  'Professional Introduction',
  'Customer Engagement Message',
];

const FRAMEWORKS = ['Trigger-Based', 'PAS (Problem-Agitate-Solve)', 'AIDA', '3-Sentence Direct'];

const TONES = ['Professional', 'Friendly', 'Persuasive'];

export const ColdEmailStudio: React.FC<ColdEmailStudioProps> = ({
  language,
  onChangeLanguage,
  leads,
  drafts,
  onSaveDraft,
  onDeleteDraft,
  isSignedIn,
  onSignIn,
}) => {
  const [mode, setMode] = useState<'draft' | 'improve' | 'sequence'>('draft');
  const [channel, setChannel] = useState(CHANNELS[0]);
  const [lengthFormat, setLengthFormat] = useState<'Short' | 'Long'>('Short');
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [prospectName, setProspectName] = useState('');
  const [company, setCompany] = useState('');
  const [prospectRole, setProspectRole] = useState('');
  const [valueProp, setValueProp] = useState('');
  const [existingEmail, setExistingEmail] = useState('');
  const [framework, setFramework] = useState(FRAMEWORKS[0]);
  const [tone, setTone] = useState(TONES[0]);

  const [result, setResult] = useState<EmailGenerationResult | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleSelectLead = (leadId: string) => {
    setSelectedLeadId(leadId);
    const lead = leads.find((l) => l.id === leadId);
    if (lead) {
      setProspectName(lead.name);
      setCompany(lead.company);
      setProspectRole(lead.role || '');
      if (lead.requirements && !valueProp) {
        setValueProp(lead.requirements);
      }
      onChangeLanguage(lead.language);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsGenerating(true);
    try {
      const res = await fetch('/api/email/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: mode,
          channel,
          lengthFormat,
          prospectName,
          company,
          prospectRole,
          valueProp,
          existingEmail,
          framework,
          language,
          tone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate message.');
      setResult(data);
      setSubject(data.subject || '');
      setBody(data.body || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Outreach generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSpeakEmail = async () => {
    if (!body.trim() || isSpeaking) return;
    setIsSpeaking(true);
    setError('');
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `${subject ? `Subject: ${subject}. ` : ''}${body}`,
          voiceName: 'Kore',
          style: 'Natural, confident SDR reading an outbound message aloud',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'TTS failed');
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setIsSpeaking(false);
      await audio.play();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not play audio.');
      setIsSpeaking(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(subject ? `Subject: ${subject}\n\n${body}` : body);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = async () => {
    if (!subject.trim() || !body.trim()) return;
    if (!isSignedIn) {
      onSignIn();
      return;
    }
    setIsSaving(true);
    try {
      await onSaveDraft({
        channel,
        subject,
        body,
        language,
        framework,
        critique: result?.critique,
        leadId: selectedLeadId || undefined,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Multi-Channel Outreach Builder */}
      <form
        onSubmit={handleGenerate}
        className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="space-y-3">
          <h1 className="text-lg font-semibold text-white">Email & Outreach Studio</h1>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('draft')}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'draft' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Draft New
            </button>
            <button
              type="button"
              onClick={() => setMode('improve')}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'improve' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Fix & Improve
            </button>
            <button
              type="button"
              onClick={() => setMode('sequence')}
              className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'sequence' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              3-Touch Seq
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Outreach Format</label>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Length</label>
            <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg h-9">
              {(['Short', 'Long'] as const).map((len) => (
                <button
                  key={len}
                  type="button"
                  onClick={() => setLengthFormat(len)}
                  className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors ${
                    lengthFormat === len
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {len}
                </button>
              ))}
            </div>
          </div>
        </div>

        {leads.length > 0 && (
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Load Context from Saved Lead (Optional)
            </label>
            <select
              value={selectedLeadId}
              onChange={(e) => handleSelectLead(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              <option value="">Manual prospect entry</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} — {l.company}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Prospect Name</label>
            <input
              type="text"
              value={prospectName}
              onChange={(e) => setProspectName(e.target.value)}
              placeholder="Priya Sharma"
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Company</label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="FinStack India"
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Prospect Role</label>
            <input
              type="text"
              value={prospectRole}
              onChange={(e) => setProspectRole(e.target.value)}
              placeholder="VP of Revenue"
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Language</label>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Framework</label>
            <select
              value={framework}
              onChange={(e) => setFramework(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {FRAMEWORKS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Tone</label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {TONES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5">
            Value Proposition / Trigger Signal
          </label>
          <textarea
            rows={3}
            value={valueProp}
            onChange={(e) => setValueProp(e.target.value)}
            placeholder="Saw your team is hiring 6 AEs. We cut SDR ramp time by 40% with AI call coaching."
            className="w-full rounded-lg bg-[#0B0F17] border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
        </div>

        {mode === 'improve' && (
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Paste Draft to Fix Grammar & Rewrite
            </label>
            <textarea
              rows={5}
              required
              value={existingEmail}
              onChange={(e) => setExistingEmail(e.target.value)}
              placeholder="Hi Priya, I hope this email finds you well..."
              className="w-full rounded-lg bg-[#0B0F17] border border-slate-800 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
        )}

        {error && <p className="text-xs text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={isGenerating}
          className="w-full py-2.5 px-4 rounded-lg bg-sky-500 text-slate-950 text-sm font-semibold hover:bg-sky-400 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
        >
          <Wand2 className="w-4 h-4" />
          <span>
            {isGenerating
              ? 'Generating...'
              : mode === 'draft'
                ? `Generate ${channel}`
                : mode === 'sequence'
                  ? 'Generate 3-Touch Sequence'
                  : 'Fix Grammar & Rewrite'}
          </span>
        </button>
      </form>

      {/* Right: Output Editor, Critique, TTS Playback & Saved Drafts */}
      <div className="lg:col-span-7 space-y-6">
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-slate-400" />
              <h2 className="text-sm font-semibold text-white">
                {channel} Editor · {lengthFormat}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSpeakEmail}
                disabled={!body.trim() || isSpeaking}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:border-slate-600 disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isSpeaking ? 'Speaking...' : 'Read Aloud'}</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!body.trim()}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:border-slate-600 disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!body.trim() || isSaving}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-900 text-xs font-medium hover:bg-white disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save Draft'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Subject / Hook Line</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Generated subject or opener appears here..."
                className="w-full h-10 px-3.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            {result?.subjectAlternatives && result.subjectAlternatives.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap text-xs text-slate-400">
                <span>Alternatives:</span>
                {result.subjectAlternatives.map((alt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSubject(alt)}
                    className="text-sky-400 hover:text-sky-300 underline underline-offset-2"
                  >
                    {alt}
                  </button>
                ))}
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-400 mb-1">Message Body</label>
              <textarea
                rows={9}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Your generated outreach copy or 3-touch follow-up sequence appears here..."
                className="w-full rounded-lg bg-[#0B0F17] border border-slate-800 px-3.5 py-3 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {result?.critique && (
            <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
              <h3 className="text-xs font-semibold text-sky-400">Copywriting & Grammar Breakdown</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{result.critique}</p>
              {result.improvements?.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-xs text-slate-400">
                  {result.improvements.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        {/* Saved Drafts */}
        <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Saved Outreach Drafts</h2>
          {!isSignedIn ? (
            <p className="text-xs text-slate-400">
              Sign in with Google to save and organize your outreach templates.
            </p>
          ) : drafts.length === 0 ? (
            <p className="text-xs text-slate-400">No saved drafts yet.</p>
          ) : (
            <div className="divide-y divide-slate-800">
              {drafts.map((d) => (
                <div key={d.id} className="py-3 flex items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      if (d.channel) setChannel(d.channel);
                      setSubject(d.subject);
                      setBody(d.body);
                      setResult(
                        d.critique
                          ? {
                              subject: d.subject,
                              body: d.body,
                              critique: d.critique,
                              improvements: [],
                              subjectAlternatives: [],
                            }
                          : null,
                      );
                    }}
                    className="text-left min-w-0 flex-1 group"
                  >
                    <div className="text-sm font-medium text-slate-200 group-hover:text-sky-400 truncate">
                      {d.subject}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {[d.channel || 'Cold Email', d.framework, LANGUAGE_LABELS[d.language]?.native || d.language]
                        .filter(Boolean)
                        .join(' · ')}{' '}
                      · <span className="font-mono">{new Date(d.updatedAtMs).toLocaleDateString()}</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDraft(d.id)}
                    className="p-1.5 text-slate-500 hover:text-red-400 transition-colors shrink-0"
                    title="Delete draft"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
