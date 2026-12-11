// The free Firebase project (Spark plan, no card) that carries team notes between iPads.
// These values are not secret: every web app that uses Firebase ships them to the browser.
// What keeps notes private is the team code plus the rules in firestore.rules.
// Until this is filled in, the Online switch says it isn't set up yet and nothing goes online.
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export const FIREBASE_CONFIG: FirebaseWebConfig | null = null;
