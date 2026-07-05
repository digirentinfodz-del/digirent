import { initializeApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';

const config = {
  apiKey: "AIzaSyBeTYRv6t0rY9D4S5xM5F0fJ4x13yDZJLE",
  authDomain: "rent-dz.firebaseapp.com",
  projectId: "rent-dz",
  storageBucket: "rent-dz.firebasestorage.app",
  messagingSenderId: "728995761643",
  appId: "1:728995761643:web:17396626cf8fedb5929dae",
  measurementId: "G-PHD9PFZLYF"
};

async function run() {
  const app = initializeApp(config);
  const auth = getAuth(app);
  try {
    const cred = await createUserWithEmailAndPassword(auth, 'test-user-' + Date.now() + '@example.com', 'password123');
    console.log('Success:', cred.user.uid);
  } catch (err) {
    console.error('Error:', err.message);
  }
}
run();
