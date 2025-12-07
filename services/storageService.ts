import { Note, DialogSession, NoteType, Message } from '../types';

// We use localStorage/IndexedDB logic here to simulate Firebase behavior 
// so the app works instantly without requiring the user to set up a Firebase project.
// In a real production app, this would use 'firebase/firestore' and 'firebase/storage'.

const DB_KEY_NOTES = 'nova_notes_v1';
const DB_KEY_DIALOGS = 'nova_dialogs_v1';
const USER_ID = 'default_user'; // Simulating users/{userId}/...

// Helper to simulate network delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// --- Internal Sync Helpers (Atomic Operations) ---

const getNotesSync = (): Note[] => {
  const data = localStorage.getItem(`${DB_KEY_NOTES}_${USER_ID}`);
  return data ? JSON.parse(data) : [];
};

const saveNotesSync = (notes: Note[]) => {
  localStorage.setItem(`${DB_KEY_NOTES}_${USER_ID}`, JSON.stringify(notes));
};

const getDialogsSync = (): DialogSession[] => {
  const data = localStorage.getItem(`${DB_KEY_DIALOGS}_${USER_ID}`);
  return data ? JSON.parse(data) : [];
};

const saveDialogsSync = (dialogs: DialogSession[]) => {
  localStorage.setItem(`${DB_KEY_DIALOGS}_${USER_ID}`, JSON.stringify(dialogs));
};

// --- Notes Public API (Async Wrappers) ---

export const getNotes = async (): Promise<Note[]> => {
  await delay(100);
  return getNotesSync();
};

export const saveNote = async (note: Note): Promise<void> => {
  await delay(200); // Delay BEFORE reading ensures atomic read-modify-write
  const notes = getNotesSync();
  // Check if update or create
  const index = notes.findIndex(n => n.id === note.id);
  if (index >= 0) {
    notes[index] = note;
  } else {
    notes.unshift(note);
  }
  saveNotesSync(notes);
};

export const deleteNote = async (noteId: string): Promise<void> => {
  await delay(200); // Delay BEFORE reading
  const notes = getNotesSync();
  const filtered = notes.filter(n => n.id !== noteId);
  saveNotesSync(filtered);
};

// --- Dialogs Public API (Async Wrappers) ---

export const getDialogs = async (): Promise<DialogSession[]> => {
  await delay(100);
  return getDialogsSync();
};

export const saveDialog = async (session: DialogSession): Promise<void> => {
  await delay(200); // Delay BEFORE reading
  const dialogs = getDialogsSync();
  const index = dialogs.findIndex(d => d.id === session.id);
  if (index >= 0) {
    dialogs[index] = session;
  } else {
    dialogs.unshift(session);
  }
  saveDialogsSync(dialogs);
};

export const deleteDialog = async (dialogId: string): Promise<void> => {
  await delay(200); // Delay BEFORE reading
  const dialogs = getDialogsSync();
  const filtered = dialogs.filter(d => d.id !== dialogId);
  saveDialogsSync(filtered);
};

// --- Storage (Firebase Storage Simulation) ---

export const uploadFile = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
    reader.readAsDataURL(file);
  });
};