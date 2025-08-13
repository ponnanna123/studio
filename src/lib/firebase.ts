import { initializeApp, getApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  "projectId": "codeloom-m0ukz",
  "appId": "1:262869127432:web:20de578ed499c0c416dcbd",
  "storageBucket": "codeloom-m0ukz.firebasestorage.app",
  "apiKey": "AIzaSyB2ZVwnMN3tq-QscywuGhwg2SktvhkHWaM",
  "authDomain": "codeloom-m0ukz.firebaseapp.com",
  "measurementId": "",
  "messagingSenderId": "262869127432"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };
