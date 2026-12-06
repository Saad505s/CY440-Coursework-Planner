// src/auth.js
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut,
  onAuthStateChanged, 
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { 
  doc, 
  setDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import { auth, db } from "./firebase.js";

// 1. REGISTER A NEW USER
export async function registerUser(email, password, username) {
  try {
    // Step A: Create the user in Firebase Authentication (handles the secure password)
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    // Step B: Create their profile in Firestore using their UID as the Document ID
    await setDoc(doc(db, "users", user.uid), {
      username: username,
      email: email,
      createdAt: new Date().toISOString()
    });

    console.log("User registered and profile created!");
    return user;
  } catch (error) {
    console.error("Error registering:", error.message);
    throw error; // Throw error so your HTML can display it to the user
  }
}

// 2. LOG IN AN EXISTING USER
export async function loginUser(email, password) {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    console.log("User logged in:", userCredential.user.email);
    return userCredential.user;
  } catch (error) {
    console.error("Error logging in:", error.message);
    throw error;
  }
}

// 3. LOG OUT
export async function logoutUser() {
  try {
    await signOut(auth);
    console.log("User logged out");
  } catch (error) {
    console.error("Error logging out:", error.message);
  }
}

// 4. WATCH FOR LOGIN STATE CHANGES (Very important for your app!)
// This function runs automatically whenever a user logs in or out.
export function setupAuthListener(onLogin, onLogout) {
  onAuthStateChanged(auth, (user) => {
    if (user) {
      // User is signed in
      onLogin(user);
    } else {
      // User is signed out
      onLogout();
    }
  });
}

// 5. Send email for forgotten passwords
export async function resetPassword(email) {
  return sendPasswordResetEmail(auth, email);
}