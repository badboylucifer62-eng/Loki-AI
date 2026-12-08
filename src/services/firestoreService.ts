import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  EmailDraft,
  FollowUp,
  FollowUpPriority,
  LanguageCode,
  Lead,
  LeadStage,
  LearningProgress,
  MemoryCategory,
  SdrLevel,
  SessionMode,
  SessionRecord,
  TranscriptTurn,
  UserMemory,
  UserProfile,
} from '../types';

function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

function toMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts) {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

const SENSITIVE_PII_RE =
  /(\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b|\b\d{3}-\d{2}-\d{4}\b|\b[A-Z]{5}\d{4}[A-Z]\b|password\s*[:=]|otp\s*[:=]|cvv\s*[:=])/i;

export function containsSensitivePii(text: string): boolean {
  return SENSITIVE_PII_RE.test(text);
}

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: d.uid,
      displayName: d.displayName,
      preferredLanguage: d.preferredLanguage || 'en',
      memoryEnabled: d.memoryEnabled !== false,
      targetRole: d.targetRole || '',
      productPitch: d.productPitch || '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(
  uid: string,
  payload: {
    displayName: string;
    preferredLanguage: LanguageCode;
    memoryEnabled?: boolean;
    targetRole?: string;
    productPitch?: string;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const cleanName = (payload.displayName || 'SDR').trim().slice(0, 100);
    const cleanRole = (payload.targetRole || '').trim().slice(0, 120);
    const cleanPitch = (payload.productPitch || '').trim().slice(0, 1200);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: cleanName,
        preferredLanguage: payload.preferredLanguage,
        memoryEnabled: payload.memoryEnabled ?? true,
        ...(cleanRole ? { targetRole: cleanRole } : {}),
        ...(cleanPitch ? { productPitch: cleanPitch } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName: cleanName,
        preferredLanguage: payload.preferredLanguage,
        targetRole: cleanRole,
        productPitch: cleanPitch,
        updatedAt: serverTimestamp(),
      };
      if (payload.memoryEnabled !== undefined) {
        updatePayload.memoryEnabled = payload.memoryEnabled;
      }
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listSessions(uid: string): Promise<SessionRecord[]> {
  const path = 'sessions';
  try {
    const q = query(
      collection(db, 'sessions'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        mode: d.mode,
        language: d.language || 'en',
        title: d.title || 'Untitled session',
        summary: d.summary || '',
        scenario: d.scenario || '',
        personality: d.personality || '',
        difficulty: d.difficulty || '',
        score: typeof d.score === 'number' ? d.score : undefined,
        feedback: d.feedback || '',
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSession(
  uid: string,
  params: {
    mode: SessionMode;
    language: LanguageCode;
    title: string;
    scenario?: string;
    personality?: string;
    difficulty?: string;
  },
): Promise<string> {
  const sessionId = createSafeId('sess');
  const path = `sessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'sessions', sessionId), {
      ownerId: uid,
      mode: params.mode,
      language: params.language,
      title: params.title.trim().slice(0, 140) || 'LOKI AI Session',
      ...(params.scenario ? { scenario: params.scenario.trim().slice(0, 240) } : {}),
      ...(params.personality ? { personality: params.personality.trim().slice(0, 80) } : {}),
      ...(params.difficulty ? { difficulty: params.difficulty.trim().slice(0, 40) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSessionMemory(
  sessionId: string,
  updates: {
    title?: string;
    language?: LanguageCode;
    summary?: string;
    feedback?: string;
    score?: number;
    personality?: string;
    difficulty?: string;
  },
): Promise<void> {
  const path = `sessions/${sessionId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (
      updates.feedback !== undefined ||
      updates.score !== undefined ||
      updates.personality !== undefined ||
      updates.difficulty !== undefined
    ) {
      if (updates.feedback !== undefined) payload.feedback = updates.feedback.trim().slice(0, 6000);
      if (updates.summary !== undefined) payload.summary = updates.summary.trim().slice(0, 1500);
      if (updates.score !== undefined) payload.score = Math.max(0, Math.min(100, Math.round(updates.score)));
      if (updates.personality !== undefined) payload.personality = updates.personality.trim().slice(0, 80);
      if (updates.difficulty !== undefined) payload.difficulty = updates.difficulty.trim().slice(0, 40);
    } else {
      if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 140);
      if (updates.language !== undefined) payload.language = updates.language;
      if (updates.summary !== undefined) payload.summary = updates.summary.trim().slice(0, 1500);
    }
    await updateDoc(doc(db, 'sessions', sessionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addSessionMessage(
  uid: string,
  sessionId: string,
  turn: { role: 'user' | 'assistant'; text: string; language: LanguageCode },
): Promise<void> {
  const text = turn.text.trim().slice(0, 6000);
  if (!text) return;
  const messageId = createSafeId('msg');
  const path = `sessions/${sessionId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'sessions', sessionId, 'messages', messageId), {
      ownerId: uid,
      role: turn.role,
      text,
      language: turn.language,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadSessionMessages(uid: string, sessionId: string): Promise<TranscriptTurn[]> {
  const path = `sessions/${sessionId}/messages`;
  try {
    const q = query(
      collection(db, 'sessions', sessionId, 'messages'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        role: data.role,
        text: data.text,
        language: data.language || 'en',
        timestamp: new Date(toMillis(data.createdAt)).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteSessionRecord(sessionId: string): Promise<void> {
  const path = `sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listMemories(uid: string): Promise<UserMemory[]> {
  const path = 'memories';
  try {
    const q = query(
      collection(db, 'memories'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        category: d.category || 'goal',
        key: d.key || '',
        content: d.content || '',
        approved: d.approved !== false,
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertMemory(
  uid: string,
  input: {
    id?: string;
    category: MemoryCategory;
    key: string;
    content: string;
    approved?: boolean;
  },
): Promise<string> {
  const cleanKey = input.key.trim().slice(0, 120);
  const cleanContent = input.content.trim().slice(0, 2000);
  if (!cleanKey || !cleanContent) {
    throw new Error('Memory label and content are required.');
  }
  if (containsSensitivePii(cleanContent) || containsSensitivePii(cleanKey)) {
    throw new Error('Sensitive personal or credential data cannot be saved in LOKI memory.');
  }

  // Prevent duplicates by deterministic key slug unless editing an explicit id
  const normalizedSlug = cleanKey.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48);
  const memoryId = input.id || `mem_${uid.slice(0, 12)}_${input.category}_${normalizedSlug || Date.now()}`.slice(0, 120);
  const path = `memories/${memoryId}`;

  try {
    const ref = doc(db, 'memories', memoryId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        category: input.category,
        key: cleanKey,
        content: cleanContent,
        approved: input.approved ?? true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        category: input.category,
        key: cleanKey,
        content: cleanContent,
        approved: input.approved ?? true,
        updatedAt: serverTimestamp(),
      });
    }
    return memoryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMemory(memoryId: string): Promise<void> {
  const path = `memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'memories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listLearningProgress(uid: string): Promise<LearningProgress[]> {
  const path = 'learningProgress';
  try {
    const q = query(
      collection(db, 'learningProgress'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        topicSlug: d.topicSlug,
        level: d.level || 'beginner',
        completed: Boolean(d.completed),
        quizScore: typeof d.quizScore === 'number' ? d.quizScore : undefined,
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveLearningProgress(
  uid: string,
  input: {
    topicSlug: string;
    level: SdrLevel;
    completed: boolean;
    quizScore?: number;
  },
): Promise<string> {
  const safeTopic = input.topicSlug.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  const progressId = `lp_${uid.slice(0, 16)}_${safeTopic}_${input.level}`.slice(0, 120);
  const path = `learningProgress/${progressId}`;
  try {
    const ref = doc(db, 'learningProgress', progressId);
    const snap = await getDoc(ref);
    const cleanScore =
      input.quizScore !== undefined ? Math.max(0, Math.min(100, Math.round(input.quizScore))) : undefined;
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        topicSlug: safeTopic,
        level: input.level,
        completed: input.completed,
        ...(cleanScore !== undefined ? { quizScore: cleanScore } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        level: input.level,
        completed: input.completed,
        ...(cleanScore !== undefined ? { quizScore: cleanScore } : {}),
        updatedAt: serverTimestamp(),
      });
    }
    return progressId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listLeads(uid: string): Promise<Lead[]> {
  const path = 'leads';
  try {
    const q = query(
      collection(db, 'leads'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        name: d.name,
        company: d.company,
        role: d.role || '',
        email: d.email || '',
        phone: d.phone || '',
        contact: d.contact || '',
        industry: d.industry || '',
        location: d.location || '',
        leadSource: d.leadSource || '',
        requirements: d.requirements || '',
        stage: d.stage || 'new',
        language: d.language || 'en',
        notes: d.notes || '',
        nextFollowUpAt: d.nextFollowUpAt || '',
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createLeadRecord(
  uid: string,
  input: {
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
    stage?: LeadStage;
    language?: LanguageCode;
    notes?: string;
    nextFollowUpAt?: string;
  },
): Promise<string> {
  const leadId = createSafeId('lead');
  const path = `leads/${leadId}`;
  try {
    const derivedContact =
      input.contact?.trim() || [input.email?.trim(), input.phone?.trim()].filter(Boolean).join(' · ');
    await setDoc(doc(db, 'leads', leadId), {
      ownerId: uid,
      name: input.name.trim().slice(0, 120),
      company: input.company.trim().slice(0, 120),
      ...(input.role?.trim() ? { role: input.role.trim().slice(0, 120) } : {}),
      ...(input.email?.trim() ? { email: input.email.trim().slice(0, 160) } : {}),
      ...(input.phone?.trim() ? { phone: input.phone.trim().slice(0, 60) } : {}),
      ...(derivedContact ? { contact: derivedContact.slice(0, 200) } : {}),
      ...(input.industry?.trim() ? { industry: input.industry.trim().slice(0, 100) } : {}),
      ...(input.location?.trim() ? { location: input.location.trim().slice(0, 120) } : {}),
      ...(input.leadSource?.trim() ? { leadSource: input.leadSource.trim().slice(0, 80) } : {}),
      ...(input.requirements?.trim() ? { requirements: input.requirements.trim().slice(0, 1500) } : {}),
      stage: input.stage || 'new',
      language: input.language || 'en',
      ...(input.notes?.trim() ? { notes: input.notes.trim().slice(0, 2000) } : {}),
      ...(input.nextFollowUpAt?.trim() ? { nextFollowUpAt: input.nextFollowUpAt.trim().slice(0, 40) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return leadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLeadStage(leadId: string, stage: LeadStage): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await updateDoc(doc(db, 'leads', leadId), {
      stage,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLeadNotes(
  leadId: string,
  notes: string,
  nextFollowUpAt: string,
): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await updateDoc(doc(db, 'leads', leadId), {
      notes: notes.trim().slice(0, 2000),
      nextFollowUpAt: nextFollowUpAt.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLeadRecord(leadId: string): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listFollowUps(uid: string): Promise<FollowUp[]> {
  const path = 'followUps';
  try {
    const q = query(
      collection(db, 'followUps'),
      where('ownerId', '==', uid),
      orderBy('dueDate', 'asc'),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        leadId: d.leadId,
        leadName: d.leadName || '',
        title: d.title,
        dueDate: d.dueDate,
        reminderTime: d.reminderTime || '',
        priority: d.priority || 'medium',
        completed: Boolean(d.completed),
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFollowUpRecord(
  uid: string,
  input: {
    title: string;
    dueDate: string;
    reminderTime?: string;
    priority?: FollowUpPriority;
    leadId?: string;
    leadName?: string;
  },
): Promise<string> {
  const followUpId = createSafeId('fu');
  const path = `followUps/${followUpId}`;
  try {
    await setDoc(doc(db, 'followUps', followUpId), {
      ownerId: uid,
      ...(input.leadId ? { leadId: input.leadId } : {}),
      ...(input.leadName ? { leadName: input.leadName.trim().slice(0, 120) } : {}),
      title: input.title.trim().slice(0, 200),
      dueDate: input.dueDate.trim().slice(0, 40),
      ...(input.reminderTime?.trim() ? { reminderTime: input.reminderTime.trim().slice(0, 40) } : {}),
      priority: input.priority || 'medium',
      completed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return followUpId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleFollowUpCompleted(followUpId: string, completed: boolean): Promise<void> {
  const path = `followUps/${followUpId}`;
  try {
    await updateDoc(doc(db, 'followUps', followUpId), {
      completed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFollowUpRecord(followUpId: string): Promise<void> {
  const path = `followUps/${followUpId}`;
  try {
    await deleteDoc(doc(db, 'followUps', followUpId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listEmailDrafts(uid: string): Promise<EmailDraft[]> {
  const path = 'emailDrafts';
  try {
    const q = query(
      collection(db, 'emailDrafts'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: d.ownerId,
        leadId: d.leadId,
        channel: d.channel || 'Cold Email',
        subject: d.subject,
        body: d.body,
        language: d.language || 'en',
        framework: d.framework || 'Trigger-Based',
        critique: d.critique || '',
        createdAtMs: toMillis(d.createdAt),
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveEmailDraftRecord(
  uid: string,
  input: {
    channel?: string;
    subject: string;
    body: string;
    language: LanguageCode;
    framework: string;
    critique?: string;
    leadId?: string;
  },
): Promise<string> {
  const draftId = createSafeId('draft');
  const path = `emailDrafts/${draftId}`;
  try {
    await setDoc(doc(db, 'emailDrafts', draftId), {
      ownerId: uid,
      ...(input.leadId ? { leadId: input.leadId } : {}),
      ...(input.channel ? { channel: input.channel.trim().slice(0, 60) } : {}),
      subject: input.subject.trim().slice(0, 200),
      body: input.body.trim().slice(0, 6000),
      language: input.language,
      framework: input.framework.trim().slice(0, 60),
      ...(input.critique ? { critique: input.critique.trim().slice(0, 3000) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return draftId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteEmailDraftRecord(draftId: string): Promise<void> {
  const path = `emailDrafts/${draftId}`;
  try {
    await deleteDoc(doc(db, 'emailDrafts', draftId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
