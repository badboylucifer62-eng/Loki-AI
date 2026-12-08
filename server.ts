import 'dotenv/config';
import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const LANG_NAMES: Record<string, string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
};

function buildLiveSystemInstruction(params: {
  mode?: string;
  language?: string;
  scenario?: string;
  personality?: string;
  difficulty?: string;
  memoryContext?: string;
  leadsContext?: string;
  userPitch?: string;
}): string {
  const lang = LANG_NAMES[params.language || 'en'] || 'English';
  const mode = params.mode || 'voice_coach';
  const pitchBlock = params.userPitch
    ? `\nUSER'S PRODUCT / OFFER CONTEXT:\n${params.userPitch}\n`
    : '';
  const memoryBlock = params.memoryContext
    ? `\nAPPROVED PERSONAL MEMORY (refer naturally when relevant):\n${params.memoryContext}\n`
    : '';
  const leadsBlock = params.leadsContext
    ? `\nUSER'S ACTIVE LEADS & FOLLOW-UPS:\n${params.leadsContext}\n`
    : '';

  const languageRule = `Primary spoken language: ${lang}. Always speak naturally, conversationally, and warmly in ${lang} (or seamlessly match if the user switches between English, Telugu, and Hindi). Keep spoken turns concise, punchy, and natural like a real human conversation—no markdown, no bullet-point reading, no robotic filler.`;

  if (mode === 'call_sim') {
    return `You are roleplaying as a real sales prospect on a live cold call.
CUSTOMER PERSONALITY: ${params.personality || 'Busy Customer'}
SCENARIO: ${params.scenario || 'Prospect who is short on time and skeptical of cold calls.'}
DIFFICULTY: ${params.difficulty || 'Guarded'}
${languageRule}
Stay 100% in character as this prospect personality. Start by answering the phone naturally ("Hello?", "నమస్కారం, ఎవరు మాట్లాడుతున్నారు?", or "हाँ, बोलिए कौन बात कर रहा है?" matching ${lang}). React realistically to interruptions, tone, opener, value proposition, discovery questions, and objection handling. Do NOT break character or give coaching tips until the call ends.${pitchBlock}`;
  }

  if (mode === 'interview_prep') {
    return `You are a sharp, encouraging SDR Hiring Manager conducting a live voice mock interview.
FOCUS: ${params.scenario || 'SDR behavioral interview, cold call pitch test, and objection handling.'}
${languageRule}
Ask one realistic SDR interview question at a time, listen to the candidate's spoken answer, ask natural follow-up probes, and give crisp verbal coaching before moving to the next question.${pitchBlock}${memoryBlock}`;
  }

  if (mode === 'sales_manager') {
    return `You are LOKI AI acting as the user's Personal AI Sales Manager.
${languageRule}
Give concrete, execution-ready daily sales plans, prospecting strategies, meeting prep, conversion diagnostics, and target execution steps grounded directly in the user's CRM leads, pending tasks, and approved memory.${pitchBlock}${memoryBlock}${leadsBlock}`;
  }

  const focusBlock = params.scenario
    ? `\nACTIVE COACHING FOCUS / DRILL:\n${params.scenario}\n`
    : '';

  return `You are LOKI AI, the user's personal multilingual SDR (Sales Development Representative) voice assistant, sales manager, and trainer.
${languageRule}
Your capabilities:
- Train the user across 20 SDR domains (cold calling, cold emailing, lead generation, qualification, B2B/B2C sales, LinkedIn prospecting, negotiation, analytics, and more).
- Help draft or sharpen outreach emails, LinkedIn messages, WhatsApp messages, and SDR interview answers.
- Manage CRM leads and tasks: if the user asks you to add a lead or schedule a follow-up during voice chat, call add_lead or create_follow_up immediately and confirm verbally.
- Remember approved user context and proactively remind the user of pending tasks.${focusBlock}${pitchBlock}${memoryBlock}${leadsBlock}`;
}

const addLeadDeclaration: FunctionDeclaration = {
  name: 'add_lead',
  description: 'Saves a new prospect lead to the user SDR pipeline.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING, description: 'Full name of the prospect' },
      company: { type: Type.STRING, description: 'Company name' },
      role: { type: Type.STRING, description: 'Job title or role' },
      contact: { type: Type.STRING, description: 'Email or phone number' },
      notes: { type: Type.STRING, description: 'Context or notes from conversation' },
      nextFollowUpAt: { type: Type.STRING, description: 'YYYY-MM-DD follow-up date if mentioned' },
    },
    required: ['name', 'company'],
  },
};

const createFollowUpDeclaration: FunctionDeclaration = {
  name: 'create_follow_up',
  description: 'Schedules a follow-up task or reminder for the SDR user.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Short action item, e.g. Send pricing deck to Priya' },
      leadName: { type: Type.STRING, description: 'Prospect name if mentioned' },
      dueDate: { type: Type.STRING, description: 'Due date in YYYY-MM-DD format' },
      priority: { type: Type.STRING, description: 'high, medium, or low' },
    },
    required: ['title', 'dueDate'],
  },
};

function requireApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return false;
  }
  return true;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/voices', async (_req, res) => {
    const curated = [
      { id: 'Zephyr', label: 'Zephyr', style: 'Warm, articulate coach' },
      { id: 'Kore', label: 'Kore', style: 'Crisp, executive tone' },
      { id: 'Puck', label: 'Puck', style: 'Energetic, conversational' },
      { id: 'Charon', label: 'Charon', style: 'Calm, authoritative prospect' },
      { id: 'Fenrir', label: 'Fenrir', style: 'Direct, skeptical buyer' },
    ];
    res.json({ voices: curated });
  });

  app.post('/api/chat', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const {
        messages = [],
        language = 'en',
        mode = 'voice_coach',
        scenario = '',
        difficulty = 'Guarded',
        memoryContext = '',
        leadsContext = '',
        userPitch = '',
      } = req.body || {};

      const systemInstruction = buildLiveSystemInstruction({
        mode,
        language,
        scenario,
        difficulty,
        memoryContext,
        leadsContext,
        userPitch,
      });

      const contents = (Array.isArray(messages) ? messages : []).map((m: { role: string; text: string }) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text || '') }],
      }));

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: { systemInstruction },
      });

      res.json({ text: response.text || '' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate chat response';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/analyze-call', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { transcript = [], scenario = '', personality = 'Busy Customer', language = 'en' } = req.body || {};
      const lang = LANG_NAMES[language] || 'English';

      const transcriptText = (Array.isArray(transcript) ? transcript : [])
        .map((t: { role: string; text: string }) => `${t.role === 'user' ? 'SDR' : 'Prospect'}: ${t.text}`)
        .join('\n');

      if (!transcriptText.trim()) {
        res.status(400).json({ error: 'Transcript is empty.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Evaluate this SDR cold call simulation (${personality} · ${scenario || 'General outbound call'}).\nRespond in ${lang}.\nScore each of the 9 criteria from 0 to 10 based strictly on the transcript, and compute totalScore out of 100.\n\nTRANSCRIPT:\n${transcriptText}`,
        config: {
          systemInstruction:
            'You are an elite B2B/B2C SDR sales trainer. Give practical, specific feedback and honest rubric scores grounded directly in the transcript lines.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              totalScore: { type: Type.INTEGER, description: 'Overall call score from 0 to 100.' },
              criteriaScores: {
                type: Type.OBJECT,
                properties: {
                  introduction: { type: Type.INTEGER },
                  openingStatement: { type: Type.INTEGER },
                  confidence: { type: Type.INTEGER },
                  communication: { type: Type.INTEGER },
                  activeListening: { type: Type.INTEGER },
                  questioningSkills: { type: Type.INTEGER },
                  productExplanation: { type: Type.INTEGER },
                  objectionHandling: { type: Type.INTEGER },
                  closingSkills: { type: Type.INTEGER },
                },
                required: [
                  'introduction',
                  'openingStatement',
                  'confidence',
                  'communication',
                  'activeListening',
                  'questioningSkills',
                  'productExplanation',
                  'objectionHandling',
                  'closingSkills',
                ],
              },
              overallSummary: { type: Type.STRING, description: 'Concise 2-sentence assessment of the call.' },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              improvements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              objectionHandlingTips: { type: Type.STRING },
              nextDrill: { type: Type.STRING },
              sessionSummary: { type: Type.STRING },
            },
            required: [
              'totalScore',
              'criteriaScores',
              'overallSummary',
              'strengths',
              'improvements',
              'objectionHandlingTips',
              'nextDrill',
              'sessionSummary',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze call';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/summarize-session', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { transcript = [], language = 'en' } = req.body || {};
      const lines = (Array.isArray(transcript) ? transcript : [])
        .slice(-20)
        .map((t: { role: string; text: string }) => `${t.role}: ${t.text}`)
        .join('\n');

      if (!lines.trim()) {
        res.json({ summary: '' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Summarize the key facts, user goals, leads mentioned, and coaching takeaways from this conversation in 2 concise sentences (keep names and specifics intact). Language: ${LANG_NAMES[language] || 'English'}.\n\n${lines}`,
      });

      res.json({ summary: (response.text || '').trim().slice(0, 1400) });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to summarize session';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/email/generate', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const {
        action = 'draft',
        channel = 'Cold Email',
        lengthFormat = 'Short',
        prospectName = '',
        company = '',
        prospectRole = '',
        valueProp = '',
        existingEmail = '',
        framework = 'Trigger-Based',
        language = 'en',
        tone = 'Professional',
      } = req.body || {};

      const lang = LANG_NAMES[language] || 'English';
      let prompt = '';
      if (action === 'improve') {
        prompt = `Fix grammar, sharpen personalization, and rewrite this ${channel} message in ${lang}. Tone: ${tone}. Format: ${lengthFormat}. Framework: ${framework}.\nProspect context: ${prospectName} (${prospectRole} at ${company}). Value prop: ${valueProp}\n\nORIGINAL MESSAGE:\n${existingEmail}`;
      } else if (action === 'sequence') {
        prompt = `Generate a 3-touch follow-up sequence (${channel}) in ${lang}. Tone: ${tone}. Format: ${lengthFormat}.\nProspect: ${prospectName || 'Decision Maker'} (${prospectRole || 'VP/Founder'} at ${company || 'Target Account'}).\nValue prop: ${valueProp || 'Helping revenue teams convert outbound pipeline faster.'}\nFormat the body with clear Touch 1, Touch 2, and Touch 3 sections.`;
      } else {
        prompt = `Write a ${lengthFormat} ${channel} in ${lang}. Tone: ${tone}. Framework: ${framework}.\nProspect: ${prospectName || 'Decision Maker'}, Role: ${prospectRole || 'VP/Founder'}, Company: ${company || 'Target Account'}.\nValue proposition / Offer: ${valueProp || 'Helping sales teams book more qualified meetings faster.'}\nRespect channel norms (e.g., LinkedIn connection requests <= 280 chars; WhatsApp concise; Cold email crisp with low-friction CTA).`;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a top-performing outbound SDR copywriter fluent in English, Telugu, and Hindi. Write natural, human-sounding outreach free of spammy buzzwords.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subject: { type: Type.STRING },
              body: { type: Type.STRING },
              critique: { type: Type.STRING },
              improvements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              subjectAlternatives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['subject', 'body', 'critique', 'improvements', 'subjectAlternatives'],
          },
        },
      });

      res.json(JSON.parse((response.text || '{}').trim()));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate outreach message';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sdr/lesson', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { topicTitle = '', level = 'beginner', language = 'en' } = req.body || {};
      const lang = LANG_NAMES[language] || 'English';
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a structured ${level} SDR training lesson for "${topicTitle}" in ${lang}.`,
        config: {
          systemInstruction:
            'You are a world-class SDR enablement coach. Provide practical, concrete sales training with realistic scripts, exercises, and a 1-question knowledge check.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              keyFrameworks: { type: Type.ARRAY, items: { type: Type.STRING } },
              realWorldExample: { type: Type.STRING },
              practicalExercise: { type: Type.STRING },
              voiceDrillPrompt: { type: Type.STRING },
              quizQuestion: { type: Type.STRING },
              quizOptions: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctOptionIndex: { type: Type.INTEGER },
            },
            required: [
              'title',
              'summary',
              'keyFrameworks',
              'realWorldExample',
              'practicalExercise',
              'voiceDrillPrompt',
              'quizQuestion',
              'quizOptions',
              'correctOptionIndex',
            ],
          },
        },
      });
      res.json(JSON.parse((response.text || '{}').trim()));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate SDR lesson';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sales-manager', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const {
        command = 'Prepare my daily sales plan',
        language = 'en',
        leadsContext = '',
        tasksContext = '',
        analyticsContext = '',
        userPitch = '',
      } = req.body || {};
      const lang = LANG_NAMES[language] || 'English';
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Command: ${command}\nRespond in ${lang}.\nProduct/Offer: ${userPitch}\nCRM Leads:\n${leadsContext}\nTasks:\n${tasksContext}\nPerformance Metrics:\n${analyticsContext}`,
        config: {
          systemInstruction:
            'You are LOKI AI, a Personal AI Sales Manager. Give concrete, prioritized actions grounded in the user data provided.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              strategySummary: { type: Type.STRING },
              actionPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
              priorityOutreach: { type: Type.ARRAY, items: { type: Type.STRING } },
              coachingFocus: { type: Type.STRING },
            },
            required: ['headline', 'strategySummary', 'actionPlan', 'priorityOutreach', 'coachingFocus'],
          },
        },
      });
      res.json(JSON.parse((response.text || '{}').trim()));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sales manager request failed';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/leads/summarize', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { lead = {}, language = 'en' } = req.body || {};
      const lang = LANG_NAMES[language] || 'English';
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a concise SDR account brief and recommended next follow-up angle in ${lang} for this lead:\n${JSON.stringify(lead)}`,
      });
      res.json({ summary: (response.text || '').trim() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to summarize lead';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/interview/evaluate', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { question = '', answer = '', language = 'en', targetRole = 'B2B SaaS SDR' } = req.body || {};
      const lang = LANG_NAMES[language] || 'English';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Target Role: ${targetRole}\nLanguage: ${lang}\nInterview Question: ${question}\nCandidate Answer: ${answer}`,
        config: {
          systemInstruction:
            'You are an SDR Hiring Manager. Evaluate the candidate answer strictly on clarity, coachability, customer focus, and sales instincts. Return actionable feedback and a strong upgraded sample answer.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: { type: Type.STRING, description: 'Brief 1-line assessment.' },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
              upgradedAnswer: { type: Type.STRING, description: 'Spoken-ready improved answer.' },
              followUpQuestion: { type: Type.STRING, description: 'Likely follow-up question an interviewer would ask next.' },
            },
            required: ['verdict', 'strengths', 'gaps', 'upgradedAnswer', 'followUpQuestion'],
          },
        },
      });

      res.json(JSON.parse((response.text || '{}').trim()));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to evaluate interview answer';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/tts', async (req, res) => {
    if (!requireApiKey(res)) return;
    try {
      const { text = '', voiceName = 'Kore', style = 'Clear, natural, conversational SDR voice' } = req.body || {};
      if (!String(text).trim()) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: String(text).slice(0, 3000),
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(500).json({ error: 'No audio returned from TTS model.' });
        return;
      }
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed';
      res.status(500).json({ error: message });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'start') {
          if (!process.env.GEMINI_API_KEY) {
            safeSend({
              type: 'error',
              message: 'Gemini API key is not configured. Check Settings > Secrets.',
            });
            return;
          }

          if (liveSession) {
            try {
              liveSession.close();
            } catch {
              // ignore cleanup errors
            }
            liveSession = null;
          }

          const cfg = msg.config || {};
          const systemInstruction = buildLiveSystemInstruction({
            mode: cfg.mode,
            language: cfg.language,
            scenario: cfg.scenario,
            personality: cfg.personality,
            difficulty: cfg.difficulty,
            memoryContext: cfg.memoryContext,
            leadsContext: cfg.leadsContext,
            userPitch: cfg.userPitch,
          });

          const tools =
            cfg.mode === 'voice_coach' || cfg.mode === 'sales_manager'
              ? [{ functionDeclarations: [addLeadDeclaration, createFollowUpDeclaration] }]
              : undefined;

          liveSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: cfg.voiceName || 'Zephyr',
                  },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
              ...(tools ? { tools } : {}),
            },
            callbacks: {
              onopen: () => {
                safeSend({ type: 'ready' });
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  safeSend({
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  safeSend({
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend({ type: 'audio', data: part.inlineData.data });
                  }
                }
                if (content?.interrupted) {
                  safeSend({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  safeSend({ type: 'turnComplete' });
                }
                for (const call of message.toolCall?.functionCalls ?? []) {
                  safeSend({
                    type: 'toolAction',
                    name: call.name,
                    args: call.args || {},
                  });
                  liveSession?.sendToolResponse({
                    functionResponses: [
                      {
                        id: call.id,
                        name: call.name,
                        response: {
                          ok: true,
                          status: 'Saved in LOKI AI workspace.',
                        },
                      },
                    ],
                  });
                }
              },
              onerror: (err: unknown) => {
                const errMsg = err instanceof Error ? err.message : 'Live voice connection error';
                safeSend({ type: 'error', message: errMsg });
              },
              onclose: () => {
                if (!isClosing) {
                  safeSend({ type: 'closed' });
                }
              },
            },
          });
          return;
        }

        if (msg.type === 'audio' && liveSession && typeof msg.data === 'string') {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
          return;
        }

        if (msg.type === 'text' && liveSession && typeof msg.text === 'string') {
          liveSession.sendRealtimeInput({
            text: msg.text,
          });
          return;
        }

        if (msg.type === 'contextUpdate' && liveSession && msg.config) {
          const systemInstruction = buildLiveSystemInstruction(msg.config);
          liveSession.sendContextUpdate({ systemInstruction });
          return;
        }

        if (msg.type === 'stop' && liveSession) {
          isClosing = true;
          liveSession.close();
          liveSession = null;
          safeSend({ type: 'closed' });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Live session error';
        safeSend({ type: 'error', message });
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close error
        }
        liveSession = null;
      }
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LOKI AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
