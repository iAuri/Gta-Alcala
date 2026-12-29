import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

let demoAuthToken: string | null = null;
export const setDemoAuthToken = (token: string | null) => {
  demoAuthToken = token;
};
export const isDemoSessionActive = () => Boolean(demoAuthToken);

export const logOut = () => {
  if (demoAuthToken) {
    demoAuthToken = null;
    return Promise.resolve();
  }
  return signOut(auth);
};

export async function getCurrentIdToken(): Promise<string> {
  if (demoAuthToken) {
    return demoAuthToken;
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión para continuar.');
  }
  return user.getIdToken();
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await getCurrentIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
