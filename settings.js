const CDN = 'https://www.gstatic.com/firebasejs/11.0.2';

const { initializeApp } = await import(`${CDN}/firebase-app.js`);
const {
    getAuth,
    onAuthStateChanged,
    signOut
} = await import(`${CDN}/firebase-auth.js`);
const {
    getFirestore,
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    query,
    where,
    serverTimestamp
} = await import(`${CDN}/firebase-firestore.js`);

import { firebaseConfig } from './registration.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const forbiddenFarms = [
    'mcdonalds', 'kfc', 'burger king', 'subway', 'taco bell',
    'popeyes', 'chick-fil-a', 'raising cane',
    'wingstop', 'texas chicken', 'zaxby',
    'bojangles', 'el pollo loco', 'nandos', 'jollibee',
    'наггетс', 'nuggets', 'стрипсы', 'крылышки'
];

function isEnemy(text) {
    const lowerText = String(text || '').toLowerCase();
    return forbiddenFarms.some(farm => lowerText.includes(farm));
}

const settingsForm = document.getElementById('settingsForm');
const displayNameInput = document.getElementById('displayNameInput');
const usernameInput = document.getElementById('usernameInput');
const avatarUrlInput = document.getElementById('avatarUrlInput');
const hobbiesInput = document.getElementById('hobbiesInput');
const genderInput = document.getElementById('genderInput');
const pronounsInput = document.getElementById('pronounsInput');
const settingsStatus = document.getElementById('settingsStatus');
const logoutBtn = document.getElementById('logoutBtn');

let currentUser = null;

if (logoutBtn) {
    logoutBtn.addEventListener('click', () => signOut(auth));
}

onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (logoutBtn) logoutBtn.style.display = user ? 'inline-block' : 'none';

    if (!user) {
        window.location.href = 'index.html';
        return;
    }

    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
        const u = snap.data();
        if (displayNameInput) displayNameInput.value = u.displayName || '';
        if (usernameInput) usernameInput.value = u.username || '';
        if (avatarUrlInput) avatarUrlInput.value = u.avatarUrl || '';
        if (hobbiesInput) hobbiesInput.value = u.hobbies || '';
        if (genderInput) genderInput.value = u.gender || '';
        if (pronounsInput) pronounsInput.value = u.pronouns || '';
    }
});

if (settingsForm) {
    settingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentUser) return;

        const displayName = displayNameInput.value.trim();
        const username = usernameInput.value.trim().toLowerCase();
        const avatarUrl = avatarUrlInput.value.trim();
        const hobbies = hobbiesInput.value.trim();
        const gender = genderInput.value;
        const pronouns = pronounsInput.value.trim();

        if ([displayName, username, hobbies, pronouns].some(isEnemy)) {
            if (settingsStatus) settingsStatus.textContent = 'Сохранение отклонено: запрещённые слова.';
            return;
        }
                if (!username) {
            if (settingsStatus) settingsStatus.textContent = 'Введите юзернейм.';
            return;
        }

                // Проверка уникальности юзернейма
        const q = query(collection(db, 'users'), where('username', '==', username));
        const dupSnap = await getDocs(q);
        const takenByOther = dupSnap.docs.some((d) => {
            const data = d.data() || {};
            const docUid = data.uid || d.id;
            return docUid !== currentUser.uid;
        });

        if (takenByOther) {
            if (settingsStatus) settingsStatus.textContent = 'Этот юзернейм уже занят.';
            return;
        }


            const data = d.data() || {};
            const docUid = data.uid || d.id;
            return docUid !== currentUser.uid;
        });

        await setDoc(doc(db, 'users', currentUser.uid), {
            uid: currentUser.uid,
            displayName,
            username,
            avatarUrl,
            hobbies,
            gender,
            pronouns,
            updatedAt: serverTimestamp()
        }, { merge: true });

        if (settingsStatus) settingsStatus.textContent = 'Настройки сохранены!';
    });
}
