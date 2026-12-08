import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode, SessionMode, TranscriptTurn } from '../types';

export type VoiceStatus = 'idle' | 'connecting' | 'live' | 'error';

export interface VoiceSessionConfig {
  mode: SessionMode;
  language: LanguageCode;
  voiceName: string;
  scenario?: string;
  personality?: string;
  difficulty?: string;
  memoryContext?: string;
  leadsContext?: string;
  userPitch?: string;
}

interface UseVoiceLiveOptions {
  onTurnFinalized?: (turn: TranscriptTurn) => void;
  onToolAction?: (name: string, args: Record<string, unknown>) => void;
}

function float32ToBase64Pcm16(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(len / 2);
  const float32 = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function computeRms(data: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i] * data[i];
  }
  return Math.min(1, Math.sqrt(sum / Math.max(1, data.length)) * 3.5);
}

export function useVoiceLive(options: UseVoiceLiveOptions = {}) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [speakerLevel, setSpeakerLevel] = useState<number>(0);
  const [isAssistantSpeaking, setIsAssistantSpeaking] = useState<boolean>(false);
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMutedRef = useRef<boolean>(false);
  const langRef = useRef<LanguageCode>('en');

  const pendingUserTextRef = useRef<string>('');
  const pendingAssistantTextRef = useRef<string>('');
  const onTurnFinalizedRef = useRef(options.onTurnFinalized);
  const onToolActionRef = useRef(options.onToolAction);

  useEffect(() => {
    onTurnFinalizedRef.current = options.onTurnFinalized;
  }, [options.onTurnFinalized]);

  useEffect(() => {
    onToolActionRef.current = options.onToolAction;
  }, [options.onToolAction]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  const stopPlayback = useCallback(() => {
    for (const node of activeSourcesRef.current) {
      try {
        node.stop();
      } catch {
        // ignore stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsAssistantSpeaking(false);
    setSpeakerLevel(0);
  }, []);

  const flushAssistantTurn = useCallback(() => {
    const txt = pendingAssistantTextRef.current.trim();
    if (!txt) return;
    pendingAssistantTextRef.current = '';
    const turn: TranscriptTurn = {
      id: `asst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'assistant',
      text: txt,
      language: langRef.current,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setTurns((prev) => [...prev.filter((t) => t.id !== 'streaming_assistant'), turn]);
    onTurnFinalizedRef.current?.(turn);
  }, []);

  const flushUserTurn = useCallback(() => {
    const txt = pendingUserTextRef.current.trim();
    if (!txt) return;
    pendingUserTextRef.current = '';
    const turn: TranscriptTurn = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: txt,
      language: langRef.current,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setTurns((prev) => [...prev.filter((t) => t.id !== 'streaming_user'), turn]);
    onTurnFinalizedRef.current?.(turn);
  }, []);

  const cleanup = useCallback(() => {
    flushUserTurn();
    flushAssistantTurn();
    stopPlayback();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore close errors
      }
      wsRef.current = null;
    }
    setMicLevel(0);
    setSpeakerLevel(0);
    setIsAssistantSpeaking(false);
  }, [flushAssistantTurn, flushUserTurn, stopPlayback]);

  const stopSession = useCallback(() => {
    cleanup();
    setStatus('idle');
  }, [cleanup]);

  const startSession = useCallback(
    async (config: VoiceSessionConfig) => {
      cleanup();
      setErrorMessage('');
      setStatus('connecting');
      langRef.current = config.language;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        await inputCtx.resume();
        await outputCtx.resume();
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;

        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProto}//${window.location.host}/live`);
        wsRef.current = ws;

        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'start', config }));
        };

        ws.onmessage = (event) => {
          const msg = JSON.parse(event.data);

          if (msg.type === 'ready') {
            setStatus('live');
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            sourceNodeRef.current = source;
            processorRef.current = processor;

            const silentGain = inputCtx.createGain();
            silentGain.gain.value = 0;

            processor.onaudioprocess = (e) => {
              const float32 = e.inputBuffer.getChannelData(0);
              const level = isMutedRef.current ? 0 : computeRms(float32);
              setMicLevel(level);
              if (isMutedRef.current) return;
              if (ws.readyState === WebSocket.OPEN) {
                const base64 = float32ToBase64Pcm16(float32);
                ws.send(JSON.stringify({ type: 'audio', data: base64 }));
              }
            };

            source.connect(processor);
            processor.connect(silentGain);
            silentGain.connect(inputCtx.destination);
            return;
          }

          if (msg.type === 'audio' && typeof msg.data === 'string' && outputCtxRef.current) {
            const float32 = base64Pcm16ToFloat32(msg.data);
            setSpeakerLevel(computeRms(float32));
            setIsAssistantSpeaking(true);

            const ctx = outputCtxRef.current;
            const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
            audioBuffer.copyToChannel(new Float32Array(float32), 0);

            const sourceNode = ctx.createBufferSource();
            sourceNode.buffer = audioBuffer;
            sourceNode.connect(ctx.destination);

            const now = ctx.currentTime;
            if (nextStartTimeRef.current < now) {
              nextStartTimeRef.current = now + 0.02;
            }
            const startTime = nextStartTimeRef.current;
            nextStartTimeRef.current = startTime + audioBuffer.duration;

            activeSourcesRef.current.add(sourceNode);
            sourceNode.onended = () => {
              activeSourcesRef.current.delete(sourceNode);
              if (activeSourcesRef.current.size === 0) {
                setIsAssistantSpeaking(false);
                setSpeakerLevel(0);
              }
            };
            sourceNode.start(startTime);
            return;
          }

          if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
            flushAssistantTurn();
            pendingUserTextRef.current += msg.text;
            const preview = pendingUserTextRef.current.trim();
            if (preview) {
              setTurns((prev) => [
                ...prev.filter((t) => t.id !== 'streaming_user'),
                {
                  id: 'streaming_user',
                  role: 'user',
                  text: preview,
                  language: langRef.current,
                  timestamp: 'Speaking',
                },
              ]);
            }
            return;
          }

          if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
            flushUserTurn();
            pendingAssistantTextRef.current += msg.text;
            const preview = pendingAssistantTextRef.current.trim();
            if (preview) {
              setTurns((prev) => [
                ...prev.filter((t) => t.id !== 'streaming_assistant'),
                {
                  id: 'streaming_assistant',
                  role: 'assistant',
                  text: preview,
                  language: langRef.current,
                  timestamp: 'Speaking',
                },
              ]);
            }
            return;
          }

          if (msg.type === 'interrupted') {
            stopPlayback();
            flushAssistantTurn();
            return;
          }

          if (msg.type === 'turnComplete') {
            flushUserTurn();
            flushAssistantTurn();
            return;
          }

          if (msg.type === 'toolAction' && msg.name) {
            onToolActionRef.current?.(msg.name, msg.args || {});
            return;
          }

          if (msg.type === 'error') {
            setErrorMessage(msg.message || 'Voice session error.');
            setStatus('error');
            cleanup();
            return;
          }

          if (msg.type === 'closed') {
            cleanup();
            setStatus('idle');
          }
        };

        ws.onerror = () => {
          setErrorMessage('WebSocket voice connection interrupted.');
          setStatus('error');
          cleanup();
        };
      } catch (err) {
        const message =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission was denied. Allow mic access in your browser settings to talk with LOKI AI.'
            : err instanceof Error
              ? err.message
              : 'Could not start microphone session.';
        setErrorMessage(message);
        setStatus('error');
        cleanup();
      }
    },
    [cleanup, flushAssistantTurn, flushUserTurn, stopPlayback],
  );

  const sendTextToLive = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean) return false;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      const turn: TranscriptTurn = {
        id: `usr_${Date.now()}`,
        role: 'user',
        text: clean,
        language: langRef.current,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setTurns((prev) => [...prev, turn]);
      onTurnFinalizedRef.current?.(turn);
      wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
      return true;
    }
    return false;
  }, []);

  const updateLiveContext = useCallback((config: VoiceSessionConfig) => {
    langRef.current = config.language;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'contextUpdate', config }));
    }
  }, []);

  const clearTurns = useCallback(() => {
    pendingUserTextRef.current = '';
    pendingAssistantTextRef.current = '';
    setTurns([]);
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    status,
    errorMessage,
    isMuted,
    setIsMuted,
    micLevel,
    speakerLevel,
    isAssistantSpeaking,
    turns,
    setTurns,
    startSession,
    stopSession,
    sendTextToLive,
    updateLiveContext,
    clearTurns,
  };
}
