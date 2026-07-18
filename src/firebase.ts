/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Configuration fetched from firebase-applet-config.json
const firebaseConfig = {
  apiKey: "AIzaSyAOmcSFiKYr2NVmB7zct85xs4-joxt3MF8",
  authDomain: "gen-lang-client-0758453129.firebaseapp.com",
  projectId: "gen-lang-client-0758453129",
  storageBucket: "gen-lang-client-0758453129.firebasestorage.app",
  messagingSenderId: "338236728763",
  appId: "1:338236728763:web:7d1bcc7151e6a431aa909e"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Auth
export const auth = getAuth(app);

// Initialize Firestore with specific database ID from the config
export const db = getFirestore(app, "ai-studio-6b307613-46f8-4034-994e-1ff42049f581");
