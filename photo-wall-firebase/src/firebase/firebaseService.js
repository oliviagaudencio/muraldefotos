import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

import firebaseConfig from './config';

// 1. Inicializa o App Firebase
const app = initializeApp(firebaseConfig);

// 2. Obtém os Serviços Exportáveis
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Nota: Em um projeto real, você faria o tratamento de erros e chamaria
// o getAnalytics(app) se estivesse usando Analytics.