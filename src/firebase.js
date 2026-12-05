// src/firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCYP2ReGoxG1WD0zLn-LiG_8nvkf65Hk5E",
  authDomain: "courseworkplanner-9d42a.firebaseapp.com",
  projectId: "courseworkplanner-9d42a",
  storageBucket: "courseworkplanner-9d42a.firebasestorage.app",
  messagingSenderId: "532821507929",
  appId: "1:532821507929:web:4c71ce97f4842554e35648",
  measurementId: "G-LJH643JJCD"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Export these so other files can use them
export const auth = getAuth(app);
export const db = getFirestore(app);