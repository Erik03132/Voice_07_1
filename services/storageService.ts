import { Note, DialogSession, NoteType, Message } from '../types';

// We use localStorage/IndexedDB logic here to simulate Firebase behavior 
// so the app works instantly without requiring the user to set up a Firebase project.
// In a real production app, this would use 'firebase/firestore' and 'firebase/storage'.

const DB_KEY_NOTES = 'nova_notes_v1';
const DB_KEY_DIALOGS = 'nova_dialogs_v1';
const USER_ID = 'default_user'; // Simulating users/{userId}/...

// Helper to simulate network delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// --- Notes (Firestore: users/{userId}/notes/{noteId}) ---

export const getNotes = async (): Promise<Note[]> => {
  await delay(100);
  const data = localStorage.getItem(`${DB_KEY_NOTES}_${USER_ID}`);
  return data ? JSON.parse(data) : [];
};

export const saveNote = async (note: Note): Promise<void> => {
  await delay(200);
  const notes = await getNotes();
  // Check if update or create
  const index = notes.findIndex(n => n.id === note.id);
  if (index >= 0) {
    notes[index] = note;
  } else {
    notes.unshift(note);
  }
  localStorage.setItem(`${DB_KEY_NOTES}_${USER_ID}`, JSON.stringify(notes));
};

export const deleteNote = async (noteId: string): Promise<void> => {
  await delay(200);
  const notes = await getNotes();
  const filtered = notes.filter(n => n.id !== noteId);
  localStorage.setItem(`${DB_KEY_NOTES}_${USER_ID}`, JSON.stringify(filtered));
};

// --- Dialogs (Firestore: users/{userId}/dialogs/{dialogId}) ---

export const getDialogs = async (): Promise<DialogSession[]> => {
  await delay(100);
  const data = localStorage.getItem(`${DB_KEY_DIALOGS}_${USER_ID}`);
  return data ? JSON.parse(data) : [];
};

export const saveDialog = async (session: DialogSession): Promise<void> => {
  await delay(200);
  const dialogs = await getDialogs();
  const index = dialogs.findIndex(d => d.id === session.id);
  if (index >= 0) {
    dialogs[index] = session;
  } else {
    dialogs.unshift(session);
  }
  localStorage.setItem(`${DB_KEY_DIALOGS}_${USER_ID}`, JSON.stringify(dialogs));
};

export const deleteDialog = async (dialogId: string): Promise<void> => {
  await delay(200);
  const dialogs = await getDialogs();
  const filtered = dialogs.filter(d => d.id !== dialogId);
  localStorage.setItem(`${DB_KEY_DIALOGS}_${USER_ID}`, JSON.stringify(filtered));
};

// --- Storage (Firebase Storage) ---
// Simulating file upload by converting to Base64 (not efficient for large files, but works for demo)

export const uploadFile = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
    reader.readAsDataURL(file);
  });
};
