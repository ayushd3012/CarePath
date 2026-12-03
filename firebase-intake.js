import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut
} from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where
} from "firebase/firestore";
import { auth, authReady, db, isFirebaseConfigured } from "./firebase.js";

const intakes = () => collection(db, "intakes");

export { isFirebaseConfigured };

export async function watchAuth(callback) {
  if (!auth) throw new Error("Firebase is not configured.");
  await authReady;
  return onAuthStateChanged(auth, callback);
}

export async function createAccount(email, password) {
  if (!auth) throw new Error("Firebase is not configured.");
  await authReady;
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  await sendEmailVerification(user);
  return user;
}

export async function signIn(email, password) {
  if (!auth) throw new Error("Firebase is not configured.");
  await authReady;
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  return user;
}

export async function signOutAccount() {
  if (!auth) throw new Error("Firebase is not configured.");
  await authReady;
  await signOut(auth);
}

export async function refreshUser(user) {
  await reload(user);
  await user.getIdToken(true);
  return user;
}

export async function resendVerification(user) {
  await sendEmailVerification(user);
}

export async function hasCareStaffClaim(user) {
  const token = await user.getIdTokenResult();
  return token.claims.careStaff === true;
}

export async function isRetentionEnabled() {
  if (!db) return false;
  const retentionConfig = await getDoc(doc(db, "appConfig", "retention"));
  return retentionConfig.exists() && retentionConfig.data().ttlReady === true;
}

export async function saveIntake(user, details, symptoms, duration, severity) {
  if (!db || !user?.emailVerified) {
    throw new Error("Sign in with a verified email before saving a check-in.");
  }

  const preferredName = details.preferredName?.trim();
  const age = Number(details.age);
  const phone = details.phone?.trim();
  const address = details.address?.trim();
  const symptomDescription = symptoms.trim();
  if (!preferredName || !Number.isInteger(age) || age < 0 || age > 120 || !phone || !address || !symptomDescription) {
    throw new Error("Enter your name, a whole-number age from 0 to 120, phone number, full address, and symptoms.");
  }

  const record = {
    ownerUid: user.uid,
    preferredName,
    age,
    phone,
    address,
    symptoms: symptomDescription,
    duration,
    severity,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000 + 2 * 60 * 1000))
  };

  const savedDocument = await addDoc(intakes(), record);
  return savedDocument.id;
}

export async function getSavedIntakes(user, includeAll = false) {
  if (!db || !user?.emailVerified) {
    throw new Error("A verified account is required to view saved check-ins.");
  }

  const constraints = [orderBy("createdAt", "desc"), limit(50)];
  if (!includeAll) constraints.unshift(where("ownerUid", "==", user.uid));
  const snapshot = await getDocs(query(intakes(), ...constraints));
  return snapshot.docs.map((savedDocument) => ({
    id: savedDocument.id,
    ...savedDocument.data()
  }));
}

export async function removeIntake(id) {
  if (!db || !auth?.currentUser?.emailVerified) {
    throw new Error("A verified account is required to delete a check-in.");
  }
  await deleteDoc(doc(db, "intakes", id));
}
