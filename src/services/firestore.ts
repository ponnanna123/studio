"use server";

import { db } from "@/lib/firebase";
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  getDocs,
  doc,
  getDoc,
  updateDoc,
  arrayUnion,
  serverTimestamp,
  Timestamp,
  or
} from "firebase/firestore";
import type { User } from "firebase/auth";

export interface Document {
    id: string;
    name: string;
    owner: string;
    ownerName: string;
    collaborators: string[];
    createdAt: Timestamp;
    updatedAt: Timestamp;
}

// Function to find a user by their email address
export const findUserByEmail = async (email: string) => {
    const usersRef = collection(db, "users");
    const q = query(usersRef, where("email", "==", email));
    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) {
        return null;
    }
    return { id: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() };
}

// We need to store user info separately to query by email
export const storeUserInfo = async (user: User) => {
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
        await updateDoc(userRef, {
            email: user.email,
            displayName: user.displayName,
            photoURL: user.photoURL,
        }, { merge: true });
    }
}

// Create a new document in Firestore
export const createDocument = async (user: User, docName: string): Promise<string> => {
    if (!user) throw new Error("User must be logged in to create a document.");
    
    await storeUserInfo(user);

    const docRef = await addDoc(collection(db, "documents"), {
        name: docName,
        owner: user.uid,
        ownerName: user.displayName || 'Anonymous',
        collaborators: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return docRef.id;
};

// Get all documents owned by the user
export const getDocumentsForUser = async (userId: string): Promise<Document[]> => {
    const q = query(collection(db, "documents"), where("owner", "==", userId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Document));
};

// Get documents shared with the user
export const getSharedDocumentsForUser = async (userId: string): Promise<Document[]> => {
    const q = query(collection(db, "documents"), where("collaborators", "array-contains", userId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Document));
}

// Get a single document by its ID
export const getDocument = async (docId: string): Promise<Document | null> => {
    const docRef = doc(db, "documents", docId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() } as Document;
    } else {
        return null;
    }
};

// Invite a user to a document by email
export const inviteUserToDocument = async (docId: string, inviteeEmail: string): Promise<void> => {
    const invitee = await findUserByEmail(inviteeEmail);

    if (!invitee) {
        throw new Error("User with that email address not found.");
    }
    
    const docRef = doc(db, "documents", docId);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
        throw new Error("Document not found.");
    }

    const docData = docSnap.data();
    if (docData.owner === invitee.id || docData.collaborators.includes(invitee.id)) {
        throw new Error("User is already a collaborator.");
    }

    await updateDoc(docRef, {
        collaborators: arrayUnion(invitee.id),
        updatedAt: serverTimestamp()
    });
};
