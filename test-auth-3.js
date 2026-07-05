import { initializeApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword } from 'firebase/auth';
import { readFile } from 'fs/promises';

async function run() {
  const config = JSON.parse(await readFile('./firebase-applet-config.json', 'utf-8'));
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
