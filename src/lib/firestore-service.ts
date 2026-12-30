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
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  Assessment,
  CalendarEvent,
  CareerAnalysis,
  ChatMessage,
  LearningRoadmap,
  RoadmapTask,
  StudentSkill,
  UserProfile,
} from './types.ts';
import { slugifyId } from './domains.ts';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || 'doc';
}

// ---------- Profile ----------
export async function ensureUserProfile(
  uid: string,
  defaults: { displayName: string; email: string; photoURL: string }
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const newProfile: UserProfile = {
      uid,
      displayName: (defaults.displayName || 'Student').slice(0, 120),
      email: (defaults.email || '').slice(0, 200),
      photoURL: (defaults.photoURL || '').slice(0, 500),
      targetRole: 'Full Stack Developer',
      selectedDomains: ['web-development', 'dsa', 'dbms'],
      weeklyHours: 8,
      preferredDifficulty: 'Adaptive',
      preferredLanguage: 'python',
      overallLevel: 'Not Assessed',
      careerReadiness: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newProfile);
    return { ...newProfile, createdAt: new Date(), updatedAt: new Date() };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'targetRole'
      | 'selectedDomains'
      | 'weeklyHours'
      | 'preferredDifficulty'
      | 'preferredLanguage'
      | 'overallLevel'
      | 'careerReadiness'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------- Skills ----------
export async function fetchStudentSkills(uid: string): Promise<StudentSkill[]> {
  const path = `users/${uid}/skills`;
  try {
    const q = query(collection(db, 'users', uid, 'skills'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentSkill, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertStudentSkills(
  uid: string,
  updates: Array<{ domain: string; skillName: string; score: number; level: StudentSkill['level'] }>
): Promise<void> {
  const path = `users/${uid}/skills`;
  try {
    const existingSnap = await getDocs(query(collection(db, 'users', uid, 'skills'), limit(100)));
    const existingMap = new Map<string, StudentSkill>();
    existingSnap.docs.forEach((d) => {
      existingMap.set(d.id, { id: d.id, ...(d.data() as Omit<StudentSkill, 'id'>) });
    });

    const batch = writeBatch(db);
    for (const u of updates.slice(0, 20)) {
      const skillId = sanitizeId(slugifyId(`${u.domain}-${u.skillName}`));
      const ref = doc(db, 'users', uid, 'skills', skillId);
      const prev = existingMap.get(skillId);
      const clampedScore = Math.max(0, Math.min(100, Math.round(u.score)));
      const bestScore = prev ? Math.max(prev.bestScore, clampedScore) : clampedScore;
      const status: StudentSkill['status'] =
        bestScore >= 65 ? 'have' : bestScore >= 40 ? 'improve' : 'missing';

      if (prev) {
        batch.update(ref, {
          level: u.level,
          latestScore: clampedScore,
          bestScore,
          attempts: (prev.attempts || 0) + 1,
          status,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          uid,
          domain: u.domain.slice(0, 100),
          skillName: u.skillName.slice(0, 100),
          level: u.level,
          latestScore: clampedScore,
          bestScore,
          attempts: 1,
          status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- Assessments ----------
export async function fetchAssessments(uid: string): Promise<Assessment[]> {
  const path = `users/${uid}/assessments`;
  try {
    const q = query(
      collection(db, 'users', uid, 'assessments'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assessment, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createAssessment(
  uid: string,
  payload: Omit<Assessment, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/assessments`;
  try {
    const ref = doc(collection(db, 'users', uid, 'assessments'));
    await setDoc(ref, {
      ...payload,
      uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAssessmentProgress(
  uid: string,
  assessmentId: string,
  patch: Partial<Pick<Assessment, 'mcqAnswers' | 'codingSubmissions' | 'remainingSeconds'>>
): Promise<void> {
  const path = `users/${uid}/assessments/${assessmentId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'assessments', assessmentId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function completeAssessment(
  uid: string,
  assessmentId: string,
  result: Pick<
    Assessment,
    | 'mcqAnswers'
    | 'codingSubmissions'
    | 'mcqScore'
    | 'codingScore'
    | 'overallScore'
    | 'skillLevel'
    | 'strongAreas'
    | 'weakAreas'
    | 'improvementTopics'
    | 'codingEvaluations'
    | 'recommendations'
  >
): Promise<void> {
  const path = `users/${uid}/assessments/${assessmentId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'assessments', assessmentId), {
      ...result,
      status: 'completed',
      remainingSeconds: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------- Career Analyses ----------
export async function fetchCareerAnalyses(uid: string): Promise<CareerAnalysis[]> {
  const path = `users/${uid}/careerAnalyses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'careerAnalyses'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CareerAnalysis, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCareerAnalysis(
  uid: string,
  payload: Omit<CareerAnalysis, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/careerAnalyses`;
  try {
    const ref = doc(collection(db, 'users', uid, 'careerAnalyses'));
    await setDoc(ref, {
      ...payload,
      uid,
      jobRole: payload.jobRole.slice(0, 140),
      jobDescription: payload.jobDescription.slice(0, 8000),
      summary: payload.summary.slice(0, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCareerAnalysis(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/careerAnalyses/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'careerAnalyses', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Roadmaps & Tasks ----------
export async function fetchRoadmaps(uid: string): Promise<LearningRoadmap[]> {
  const path = `users/${uid}/roadmaps`;
  try {
    const q = query(
      collection(db, 'users', uid, 'roadmaps'),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LearningRoadmap, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchRoadmapTasks(uid: string): Promise<RoadmapTask[]> {
  const path = `users/${uid}/roadmapTasks`;
  try {
    const q = query(collection(db, 'users', uid, 'roadmapTasks'), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<RoadmapTask, 'id'>) }))
      .sort((a, b) => a.taskOrder - b.taskOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveRoadmapWithTasksAndEvents(
  uid: string,
  roadmapData: Omit<LearningRoadmap, 'id' | 'uid' | 'totalTasks' | 'completedTasks' | 'createdAt' | 'updatedAt'>,
  tasksData: Array<Omit<RoadmapTask, 'id' | 'uid' | 'roadmapId' | 'completed' | 'createdAt' | 'updatedAt'>>
): Promise<string> {
  const path = `users/${uid}/roadmaps`;
  try {
    const batch = writeBatch(db);
    const roadmapRef = doc(collection(db, 'users', uid, 'roadmaps'));
    const roadmapId = roadmapRef.id;

    batch.set(roadmapRef, {
      ...roadmapData,
      uid,
      title: roadmapData.title.slice(0, 160),
      targetRole: roadmapData.targetRole.slice(0, 140),
      totalTasks: tasksData.length,
      completedTasks: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tasksData.slice(0, 16).forEach((t, idx) => {
      const taskRef = doc(collection(db, 'users', uid, 'roadmapTasks'));
      batch.set(taskRef, {
        ...t,
        uid,
        roadmapId,
        title: t.title.slice(0, 180),
        topic: t.topic.slice(0, 100),
        description: t.description.slice(0, 1200),
        resourceTitle: t.resourceTitle.slice(0, 180),
        resourceUrl: t.resourceUrl.slice(0, 500),
        completed: false,
        taskOrder: idx + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Automatically schedule matching calendar event
      const evRef = doc(collection(db, 'users', uid, 'calendarEvents'));
      batch.set(evRef, {
        uid,
        title: t.title.slice(0, 180),
        topic: t.topic.slice(0, 100),
        taskId: taskRef.id,
        roadmapId,
        dateKey: t.dueDate,
        startTime: idx % 2 === 0 ? '18:00' : '19:30',
        durationMinutes: Math.max(30, Math.min(240, t.estimatedMinutes)),
        status: 'pending',
        eventType: t.resourceType === 'project' ? 'project' : t.resourceType === 'practice' ? 'practice' : 'study',
        notes: t.description.slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return roadmapId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function toggleRoadmapTaskCompletion(
  uid: string,
  task: RoadmapTask,
  nextCompleted: boolean,
  roadmapCompletedCount: number,
  linkedEventId?: string
): Promise<void> {
  const path = `users/${uid}/roadmapTasks/${task.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'roadmapTasks', task.id), {
      completed: nextCompleted,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'roadmaps', task.roadmapId), {
      completedTasks: Math.max(0, roadmapCompletedCount),
      updatedAt: serverTimestamp(),
    });
    if (linkedEventId) {
      batch.update(doc(db, 'users', uid, 'calendarEvents', linkedEventId), {
        status: nextCompleted ? 'completed' : 'pending',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function rescheduleTaskAndEvent(
  uid: string,
  eventId: string,
  newDateKey: string,
  newStartTime: string,
  taskId?: string
): Promise<void> {
  const path = `users/${uid}/calendarEvents/${eventId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'calendarEvents', eventId), {
      dateKey: newDateKey,
      startTime: newStartTime,
      updatedAt: serverTimestamp(),
    });
    if (taskId) {
      batch.update(doc(db, 'users', uid, 'roadmapTasks', taskId), {
        dueDate: newDateKey,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------- Calendar Events ----------
export async function fetchCalendarEvents(uid: string): Promise<CalendarEvent[]> {
  const path = `users/${uid}/calendarEvents`;
  try {
    const q = query(collection(db, 'users', uid, 'calendarEvents'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CalendarEvent, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCalendarEvent(
  uid: string,
  payload: Omit<CalendarEvent, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = `users/${uid}/calendarEvents`;
  try {
    const ref = doc(collection(db, 'users', uid, 'calendarEvents'));
    await setDoc(ref, {
      ...payload,
      uid,
      title: payload.title.slice(0, 180),
      topic: payload.topic.slice(0, 100),
      notes: payload.notes.slice(0, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCalendarEvent(
  uid: string,
  eventId: string,
  patch: Partial<Pick<CalendarEvent, 'title' | 'dateKey' | 'startTime' | 'durationMinutes' | 'status' | 'eventType' | 'notes'>>
): Promise<void> {
  const path = `users/${uid}/calendarEvents/${eventId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'calendarEvents', eventId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCalendarEvent(uid: string, eventId: string): Promise<void> {
  const path = `users/${uid}/calendarEvents/${eventId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'calendarEvents', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Chatbot Messages ----------
export async function fetchChatMessages(uid: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/chatMessages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chatMessages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveChatMessage(
  uid: string,
  role: 'user' | 'assistant',
  content: string
): Promise<string> {
  const path = `users/${uid}/chatMessages`;
  try {
    const ref = doc(collection(db, 'users', uid, 'chatMessages'));
    await setDoc(ref, {
      uid,
      role,
      content: content.slice(0, 8000),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearChatMessages(uid: string, messageIds: string[]): Promise<void> {
  const path = `users/${uid}/chatMessages`;
  try {
    const batch = writeBatch(db);
    messageIds.slice(0, 100).forEach((id) => {
      batch.delete(doc(db, 'users', uid, 'chatMessages', id));
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
