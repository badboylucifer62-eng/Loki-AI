import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { VoiceStudio } from './components/VoiceStudio';
import { CallSimulator } from './components/CallSimulator';
import { ColdEmailStudio } from './components/ColdEmailStudio';
import { InterviewPrep } from './components/InterviewPrep';
import { LeadsTracker } from './components/LeadsTracker';
import { SdrAcademy } from './components/SdrAcademy';
import { SalesManagerPanel } from './components/SalesManagerPanel';
import { useVoiceLive } from './hooks/useVoiceLive';
import {
  addSessionMessage,
  createFollowUpRecord,
  createLeadRecord,
  createSession,
  deleteEmailDraftRecord,
  deleteFollowUpRecord,
  deleteLeadRecord,
  deleteMemory,
  deleteSessionRecord,
  listEmailDrafts,
  listFollowUps,
  listLeads,
  listLearningProgress,
  listMemories,
  listSessions,
  loadSessionMessages,
  loadUserProfile,
  saveEmailDraftRecord,
  saveLearningProgress,
  toggleFollowUpCompleted,
  updateLeadStage,
  updateSessionMemory,
  upsertMemory,
  upsertUserProfile,
} from './services/firestoreService';
import type {
  CallAnalysis,
  EmailDraft,
  FollowUp,
  FollowUpPriority,
  LanguageCode,
  Lead,
  LeadStage,
  LearningProgress,
  SessionMode,
  SessionRecord,
  TranscriptTurn,
  UserMemory,
  WorkspaceTab,
} from './types';

const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
  { id: 'voice', label: 'Voice Studio' },
  { id: 'simulator', label: 'Call Simulator' },
  { id: 'emails', label: 'Outreach Studio' },
  { id: 'training', label: 'SDR & Interview' },
  { id: 'crm', label: 'CRM & Manager' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('voice');
  const [trainingSubTab, setTrainingSubTab] = useState<'academy' | 'interview'>('academy');
  const [crmSubTab, setCrmSubTab] = useState<'leads' | 'manager'>('leads');

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [language, setLanguage] = useState<LanguageCode>('en');
  const [voiceName, setVoiceName] = useState<string>('Zephyr');
  const [userPitch, setUserPitch] = useState<string>('');
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(true);

  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [memories, setMemories] = useState<UserMemory[]>([]);
  const [learningProgress, setLearningProgress] = useState<LearningProgress[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [drafts, setDrafts] = useState<EmailDraft[]>([]);

  const [isTextSending, setIsTextSending] = useState(false);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  const activeSessionIdRef = useRef<string | null>(null);
  const userRef = useRef<User | null>(null);
  const languageRef = useRef<LanguageCode>('en');

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    window.setTimeout(() => {
      setToastNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const refreshAllUserData = useCallback(async (uid: string) => {
    const [profile, sessList, memList, lpList, leadList, fuList, draftList] = await Promise.all([
      loadUserProfile(uid),
      listSessions(uid),
      listMemories(uid),
      listLearningProgress(uid),
      listLeads(uid),
      listFollowUps(uid),
      listEmailDrafts(uid),
    ]);
    if (profile) {
      setLanguage(profile.preferredLanguage);
      setUserPitch(profile.productPitch || '');
      setMemoryEnabled(profile.memoryEnabled);
    }
    setSessions(sessList);
    setMemories(memList);
    setLearningProgress(lpList);
    setLeads(leadList);
    setFollowUps(fuList);
    setDrafts(draftList);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await upsertUserProfile(nextUser.uid, {
            displayName: nextUser.displayName || 'SDR User',
            preferredLanguage: languageRef.current,
          });
          await refreshAllUserData(nextUser.uid);
        } catch (err) {
          console.error('Failed to load workspace data:', err);
        }
      } else {
        setSessions([]);
        setMemories([]);
        setLearningProgress([]);
        setLeads([]);
        setFollowUps([]);
        setDrafts([]);
        setActiveSessionId(null);
      }
    });
    return unsub;
  }, [refreshAllUserData]);

  const memoryContext = useMemo(() => {
    if (!memoryEnabled) return '';
    const approvedItems = memories
      .filter((m) => m.approved)
      .slice(0, 12)
      .map((m) => `[${m.category}] ${m.key}: ${m.content}`);
    const recentSummaries = sessions
      .filter((s) => s.summary)
      .slice(0, 5)
      .map((s) => `[${new Date(s.updatedAtMs).toLocaleDateString()} · ${s.mode}] ${s.title}: ${s.summary}`);
    return [...approvedItems, ...recentSummaries].join('\n');
  }, [memories, memoryEnabled, sessions]);

  const leadsContext = useMemo(() => {
    const leadLines = leads
      .slice(0, 12)
      .map(
        (l) =>
          `- ${l.name} (${l.role || 'Contact'} at ${l.company}) [${l.stage}]${l.nextFollowUpAt ? ` follow-up ${l.nextFollowUpAt}` : ''}`,
      )
      .join('\n');
    const fuLines = followUps
      .filter((f) => !f.completed)
      .slice(0, 10)
      .map(
        (f) =>
          `- Due ${f.dueDate}${f.reminderTime ? ` ${f.reminderTime}` : ''} (${f.priority}): ${f.title}${f.leadName ? ` [${f.leadName}]` : ''}`,
      )
      .join('\n');
    return [leadLines ? `Leads:\n${leadLines}` : '', fuLines ? `Open Follow-Ups:\n${fuLines}` : '']
      .filter(Boolean)
      .join('\n\n');
  }, [leads, followUps]);

  const ensureSession = useCallback(
    async (
      mode: SessionMode,
      title: string,
      scenario?: string,
      personality?: string,
      difficulty?: string,
    ): Promise<string | null> => {
      const currentUid = userRef.current?.uid;
      if (!currentUid) return null;
      if (activeSessionIdRef.current) return activeSessionIdRef.current;
      const newId = await createSession(currentUid, {
        mode,
        language: languageRef.current,
        title,
        scenario,
        personality,
        difficulty,
      });
      activeSessionIdRef.current = newId;
      setActiveSessionId(newId);
      const updated = await listSessions(currentUid);
      setSessions(updated);
      return newId;
    },
    [],
  );

  const handleTurnFinalized = useCallback(
    async (turn: TranscriptTurn) => {
      const currentUid = userRef.current?.uid;
      if (!currentUid) return;
      const mode: SessionMode =
        activeTab === 'simulator'
          ? 'call_sim'
          : activeTab === 'training' && trainingSubTab === 'interview'
            ? 'interview_prep'
            : 'voice_coach';
      const sid = await ensureSession(mode, turn.text.slice(0, 60) || 'Voice Coaching Session');
      if (sid) {
        await addSessionMessage(currentUid, sid, {
          role: turn.role,
          text: turn.text,
          language: turn.language,
        });
      }
    },
    [activeTab, ensureSession, trainingSubTab],
  );

  const handleToolAction = useCallback(
    async (name: string, args: Record<string, unknown>) => {
      const currentUid = userRef.current?.uid;
      if (!currentUid) {
        showToast('Sign in with Google to save voice-logged leads & follow-ups.');
        return;
      }
      if (name === 'add_lead') {
        const leadName = String(args.name || '').trim();
        const company = String(args.company || '').trim();
        if (!leadName || !company) return;
        await createLeadRecord(currentUid, {
          name: leadName,
          company,
          role: args.role ? String(args.role) : undefined,
          contact: args.contact ? String(args.contact) : undefined,
          notes: args.notes ? String(args.notes) : undefined,
          nextFollowUpAt: args.nextFollowUpAt ? String(args.nextFollowUpAt) : undefined,
          stage: 'new',
          language: languageRef.current,
        });
        setLeads(await listLeads(currentUid));
        showToast(`Saved lead: ${leadName} (${company})`);
      } else if (name === 'create_follow_up') {
        const title = String(args.title || '').trim();
        const dueDate = String(args.dueDate || new Date().toISOString().slice(0, 10)).trim();
        if (!title) return;
        const prioRaw = String(args.priority || 'medium').toLowerCase();
        const priority: FollowUpPriority =
          prioRaw === 'high' || prioRaw === 'low' ? prioRaw : 'medium';
        await createFollowUpRecord(currentUid, {
          title,
          dueDate,
          priority,
          leadName: args.leadName ? String(args.leadName) : undefined,
        });
        setFollowUps(await listFollowUps(currentUid));
        showToast(`Scheduled follow-up: ${title}`);
      }
    },
    [showToast],
  );

  const voice = useVoiceLive({
    onTurnFinalized: handleTurnFinalized,
    onToolAction: handleToolAction,
  });

  const summarizeActiveSession = useCallback(
    async (sessionTurns: TranscriptTurn[]) => {
      const currentUid = userRef.current?.uid;
      const sid = activeSessionIdRef.current;
      if (!currentUid || !sid || sessionTurns.length < 2 || !memoryEnabled) return;
      try {
        const res = await fetch('/api/summarize-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript: sessionTurns, language: languageRef.current }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.summary) {
          await updateSessionMemory(sid, { summary: data.summary });
          setSessions(await listSessions(currentUid));
        }
      } catch {
        // non-fatal background memory update
      }
    },
    [memoryEnabled],
  );

  const handleStopVoiceAndSaveMemory = useCallback(async () => {
    const snapshotTurns = [...voice.turns];
    voice.stopSession();
    await summarizeActiveSession(snapshotTurns);
  }, [summarizeActiveSession, voice]);

  const handleTabSwitch = (nextTab: WorkspaceTab) => {
    if (nextTab === activeTab) return;
    if (voice.status === 'live' || voice.status === 'connecting') {
      void handleStopVoiceAndSaveMemory();
    }
    setActiveTab(nextTab);
  };

  const handleLanguageChange = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    if (voice.status === 'live') {
      voice.updateLiveContext({
        mode:
          activeTab === 'simulator'
            ? 'call_sim'
            : activeTab === 'training' && trainingSubTab === 'interview'
              ? 'interview_prep'
              : 'voice_coach',
        language: nextLang,
        voiceName,
        memoryContext,
        leadsContext,
        userPitch,
      });
    }
    if (user) {
      void upsertUserProfile(user.uid, {
        displayName: user.displayName || 'SDR User',
        preferredLanguage: nextLang,
        memoryEnabled,
        productPitch: userPitch,
      });
    }
  };

  const handleSendTextMessage = async (text: string) => {
    if (voice.status === 'live') {
      voice.sendTextToLive(text);
      return;
    }

    setIsTextSending(true);
    const userTurn: TranscriptTurn = {
      id: `usr_${Date.now()}`,
      role: 'user',
      text,
      language,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const nextTurns = [...voice.turns, userTurn];
    voice.setTurns(nextTurns);

    try {
      const sid = await ensureSession('voice_coach', text.slice(0, 60));
      if (user && sid) {
        await addSessionMessage(user.uid, sid, { role: 'user', text, language });
      }

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextTurns.map((t) => ({ role: t.role, text: t.text })),
          language,
          mode: 'voice_coach',
          memoryContext,
          leadsContext,
          userPitch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat request failed');

      const assistantTurn: TranscriptTurn = {
        id: `asst_${Date.now()}`,
        role: 'assistant',
        text: data.text,
        language,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      const finalTurns = [...nextTurns, assistantTurn];
      voice.setTurns(finalTurns);

      if (user && sid) {
        await addSessionMessage(user.uid, sid, {
          role: 'assistant',
          text: assistantTurn.text,
          language,
        });
        await summarizeActiveSession(finalTurns);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send message';
      showToast(msg);
    } finally {
      setIsTextSending(false);
    }
  };

  const handleSelectSession = async (sess: SessionRecord) => {
    if (!user) return;
    if (voice.status === 'live') {
      await handleStopVoiceAndSaveMemory();
    }
    setActiveSessionId(sess.id);
    activeSessionIdRef.current = sess.id;
    setLanguage(sess.language);
    const loadedTurns = await loadSessionMessages(user.uid, sess.id);
    voice.setTurns(loadedTurns);
  };

  const handleNewSession = () => {
    if (voice.status === 'live') {
      void handleStopVoiceAndSaveMemory();
    }
    setActiveSessionId(null);
    activeSessionIdRef.current = null;
    voice.clearTurns();
  };

  const handleAnalyzeCall = async (
    simTurns: TranscriptTurn[],
    scenarioTitle: string,
    personality: string,
  ): Promise<CallAnalysis | null> => {
    const res = await fetch('/api/analyze-call', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: simTurns,
        scenario: scenarioTitle,
        personality,
        language,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to analyze call');

    if (user && activeSessionIdRef.current) {
      await updateSessionMemory(activeSessionIdRef.current, {
        feedback: data.overallSummary,
        summary: data.sessionSummary,
        score: typeof data.totalScore === 'number' ? data.totalScore : undefined,
        personality,
      });
      setSessions(await listSessions(user.uid));
    }
    return data as CallAnalysis;
  };

  const dueFollowUpsCount = followUps.filter((f) => !f.completed).length;

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="border-b border-slate-800/90 bg-[#0B0F17]">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single text element wordmark */}
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                handleTabSwitch('voice');
              }}
              className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              LOKI AI
            </a>

            {/* Zone 2: 5 concise single-line nav links */}
            <nav className="hidden md:flex items-center gap-6" aria-label="Primary">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTabSwitch(item.id)}
                    className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                      active
                        ? 'text-white border-sky-500'
                        : 'text-slate-400 border-transparent hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 primary action */}
            <div className="flex items-center shrink-0">
              {!authReady ? (
                <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">Loading</span>
              ) : user ? (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="px-4 py-2 rounded-lg border border-slate-700 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors whitespace-nowrap shrink-0 max-w-[180px] truncate"
                  title="Sign out"
                >
                  {user.displayName || 'Account'} · Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )}
            </div>
          </div>

          {/* Mobile navigation strip */}
          <div className="md:hidden border-t border-slate-800/80 px-4 py-2 flex items-center gap-4 overflow-x-auto">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabSwitch(item.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 px-2 py-1 rounded ${
                  activeTab === item.id ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>

        {toastNotice && (
          <div className="fixed bottom-5 right-5 z-50 bg-[#111827] border border-sky-500/50 text-slate-100 text-xs px-4 py-3 rounded-lg shadow-lg">
            {toastNotice}
          </div>
        )}

        <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
          {activeTab === 'voice' && (
            <VoiceStudio
              language={language}
              onChangeLanguage={handleLanguageChange}
              voiceName={voiceName}
              onChangeVoiceName={setVoiceName}
              status={voice.status}
              errorMessage={voice.errorMessage}
              isMuted={voice.isMuted}
              onToggleMute={() => voice.setIsMuted((m) => !m)}
              micLevel={voice.micLevel}
              speakerLevel={voice.speakerLevel}
              isAssistantSpeaking={voice.isAssistantSpeaking}
              turns={voice.turns}
              onStartVoice={() => {
                void voice.startSession({
                  mode: 'voice_coach',
                  language,
                  voiceName,
                  memoryContext,
                  leadsContext,
                  userPitch,
                });
              }}
              onStopVoice={() => void handleStopVoiceAndSaveMemory()}
              onSendMessage={handleSendTextMessage}
              isTextSending={isTextSending}
              sessions={sessions}
              activeSessionId={activeSessionId}
              onSelectSession={(s) => void handleSelectSession(s)}
              onNewSession={handleNewSession}
              onDeleteSession={async (id) => {
                if (!user) return;
                await deleteSessionRecord(id);
                if (activeSessionId === id) handleNewSession();
                setSessions(await listSessions(user.uid));
              }}
              userPitch={userPitch}
              onSavePitch={async (pitch) => {
                setUserPitch(pitch);
                if (user) {
                  await upsertUserProfile(user.uid, {
                    displayName: user.displayName || 'SDR User',
                    preferredLanguage: language,
                    memoryEnabled,
                    productPitch: pitch,
                  });
                }
                showToast('Saved product pitch context.');
              }}
              isSignedIn={Boolean(user)}
              onSignIn={() => void signInWithGoogle()}
              memoryCount={memories.length + sessions.length}
              dueFollowUpsCount={dueFollowUpsCount}
              memoryEnabled={memoryEnabled}
              onToggleMemoryEnabled={async (enabled) => {
                setMemoryEnabled(enabled);
                if (user) {
                  await upsertUserProfile(user.uid, {
                    displayName: user.displayName || 'SDR User',
                    preferredLanguage: language,
                    memoryEnabled: enabled,
                    productPitch: userPitch,
                  });
                }
                showToast(enabled ? 'Personal memory enabled.' : 'Personal memory paused.');
              }}
              memories={memories}
              onUpsertMemory={async (input) => {
                if (!user) return;
                await upsertMemory(user.uid, input);
                setMemories(await listMemories(user.uid));
                showToast('Saved approved memory.');
              }}
              onDeleteMemory={async (memoryId) => {
                if (!user) return;
                await deleteMemory(memoryId);
                setMemories(await listMemories(user.uid));
                showToast('Memory deleted.');
              }}
            />
          )}

          {activeTab === 'simulator' && (
            <CallSimulator
              language={language}
              onChangeLanguage={handleLanguageChange}
              status={voice.status}
              isMuted={voice.isMuted}
              onToggleMute={() => voice.setIsMuted((m) => !m)}
              micLevel={voice.micLevel}
              speakerLevel={voice.speakerLevel}
              isAssistantSpeaking={voice.isAssistantSpeaking}
              turns={voice.turns}
              errorMessage={voice.errorMessage}
              sessions={sessions}
              onStartSim={async (scenarioText, difficulty, title, personality) => {
                voice.clearTurns();
                setActiveSessionId(null);
                activeSessionIdRef.current = null;
                if (user) {
                  await ensureSession(
                    'call_sim',
                    `Call Sim: ${title}`,
                    scenarioText,
                    personality,
                    difficulty,
                  );
                }
                await voice.startSession({
                  mode: 'call_sim',
                  language,
                  voiceName: 'Charon',
                  scenario: scenarioText,
                  personality,
                  difficulty,
                  userPitch,
                });
              }}
              onStopSim={() => void handleStopVoiceAndSaveMemory()}
              onAnalyzeCall={handleAnalyzeCall}
            />
          )}

          {activeTab === 'emails' && (
            <ColdEmailStudio
              language={language}
              onChangeLanguage={handleLanguageChange}
              leads={leads}
              drafts={drafts}
              onSaveDraft={async (draft) => {
                if (!user) return;
                await saveEmailDraftRecord(user.uid, draft);
                setDrafts(await listEmailDrafts(user.uid));
                showToast('Outreach draft saved.');
              }}
              onDeleteDraft={async (draftId) => {
                if (!user) return;
                await deleteEmailDraftRecord(draftId);
                setDrafts(await listEmailDrafts(user.uid));
              }}
              isSignedIn={Boolean(user)}
              onSignIn={() => void signInWithGoogle()}
            />
          )}

          {activeTab === 'training' && (
            <div className="space-y-6">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                <button
                  type="button"
                  onClick={() => setTrainingSubTab('academy')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    trainingSubTab === 'academy'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  SDR Academy (20 Topics)
                </button>
                <button
                  type="button"
                  onClick={() => setTrainingSubTab('interview')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    trainingSubTab === 'interview'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  SDR Interview Prep
                </button>
              </div>

              {trainingSubTab === 'academy' ? (
                <SdrAcademy
                  language={language}
                  onChangeLanguage={handleLanguageChange}
                  progress={learningProgress}
                  onSaveProgress={async (input) => {
                    if (!user) return;
                    await saveLearningProgress(user.uid, input);
                    setLearningProgress(await listLearningProgress(user.uid));
                    showToast('Lesson progress saved.');
                  }}
                  onStartVoiceDrill={async (drillPrompt, topicTitle) => {
                    handleNewSession();
                    setActiveTab('voice');
                    await voice.startSession({
                      mode: 'voice_coach',
                      language,
                      voiceName,
                      scenario: `SDR Academy Voice Drill (${topicTitle}): ${drillPrompt}`,
                      memoryContext,
                      leadsContext,
                      userPitch,
                    });
                  }}
                  isSignedIn={Boolean(user)}
                  onSignIn={() => void signInWithGoogle()}
                />
              ) : (
                <InterviewPrep
                  language={language}
                  onChangeLanguage={handleLanguageChange}
                  status={voice.status}
                  turns={voice.turns}
                  errorMessage={voice.errorMessage}
                  onStartVoiceInterview={async (focus) => {
                    voice.clearTurns();
                    setActiveSessionId(null);
                    activeSessionIdRef.current = null;
                    if (user) {
                      await ensureSession('interview_prep', 'SDR Mock Interview', focus);
                    }
                    await voice.startSession({
                      mode: 'interview_prep',
                      language,
                      voiceName: 'Kore',
                      scenario: focus,
                      memoryContext,
                      userPitch,
                    });
                  }}
                  onStopVoiceInterview={() => void handleStopVoiceAndSaveMemory()}
                />
              )}
            </div>
          )}

          {activeTab === 'crm' && (
            <div className="space-y-6">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                <button
                  type="button"
                  onClick={() => setCrmSubTab('leads')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    crmSubTab === 'leads'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Leads & Tasks ({leads.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCrmSubTab('manager')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    crmSubTab === 'manager'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Personal Sales Manager & Analytics
                </button>
              </div>

              {crmSubTab === 'leads' ? (
                <LeadsTracker
                  language={language}
                  leads={leads}
                  followUps={followUps}
                  isSignedIn={Boolean(user)}
                  onSignIn={() => void signInWithGoogle()}
                  onAddLead={async (input) => {
                    if (!user) return;
                    await createLeadRecord(user.uid, input);
                    setLeads(await listLeads(user.uid));
                    showToast(`Added lead: ${input.name}`);
                  }}
                  onUpdateStage={async (leadId, stage: LeadStage) => {
                    if (!user) return;
                    await updateLeadStage(leadId, stage);
                    setLeads(await listLeads(user.uid));
                  }}
                  onDeleteLead={async (leadId) => {
                    if (!user) return;
                    await deleteLeadRecord(leadId);
                    setLeads(await listLeads(user.uid));
                  }}
                  onAddFollowUp={async (input) => {
                    if (!user) return;
                    await createFollowUpRecord(user.uid, input);
                    setFollowUps(await listFollowUps(user.uid));
                    showToast('Follow-up scheduled.');
                  }}
                  onToggleFollowUp={async (followUpId, completed) => {
                    if (!user) return;
                    await toggleFollowUpCompleted(followUpId, completed);
                    setFollowUps(await listFollowUps(user.uid));
                  }}
                  onDeleteFollowUp={async (followUpId) => {
                    if (!user) return;
                    await deleteFollowUpRecord(followUpId);
                    setFollowUps(await listFollowUps(user.uid));
                  }}
                />
              ) : (
                <SalesManagerPanel
                  language={language}
                  leads={leads}
                  followUps={followUps}
                  sessions={sessions}
                  drafts={drafts}
                  learningProgress={learningProgress}
                  userPitch={userPitch}
                  onDiscussWithVoiceManager={async () => {
                    handleNewSession();
                    setActiveTab('voice');
                    await voice.startSession({
                      mode: 'sales_manager',
                      language,
                      voiceName,
                      memoryContext,
                      leadsContext,
                      userPitch,
                    });
                  }}
                />
              )}
            </div>
          )}
        </main>
      </div>
    </ErrorBoundary>
  );
}
