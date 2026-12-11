// The free Firebase project (Spark plan, no card) that carries team notes between iPads.
// These values are not secret: every web app that uses Firebase ships them to the browser.
// What keeps notes private is the team code plus the rules in firestore.rules.
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export const FIREBASE_CONFIG: FirebaseWebConfig | null = {
  apiKey: 'AIzaSyDBvRq0n7_VTME_gZyvHoXUO6bFXx3OYq8',
  authDomain: 'dodgy-cb48e.firebaseapp.com',
  projectId: 'dodgy-cb48e',
  storageBucket: 'dodgy-cb48e.firebasestorage.app',
  messagingSenderId: '927361993605',
  appId: '1:927361993605:web:b69f7e3f23da4ee22b52ec',
};
