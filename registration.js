const CDN = 'https://www.gstatic.com/firebasejs/11.0.2';
const { formatPostText, renderPollHtml, togglePollVote, sanitizeImageUrl, renderPostImageHtml } = await import('./post-extras.js');

const { initializeApp } = await import(`${CDN}/firebase-app.js`);
const {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
} = await import(`${CDN}/firebase-auth.js`);
const {
    getFirestore,
    collection,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    addDoc,
    onSnapshot,
    query,
    orderBy,
    serverTimestamp,
    increment
} = await import(`${CDN}/firebase-firestore.js`);

export const firebaseConfig = {
    apiKey: "AIzaSyDWofVNh2U4wHxYF6j2ryV48Q4SR7Rfb1s",
    authDomain: "vktrsoc.firebaseapp.com",
    projectId: "vktrsoc",
    storageBucket: "vktrsoc.firebasestorage.app",
    messagingSenderId: "568983198457",
    appId: "1:568983198457:web:5422cb7b3bda90bd562028",
    measurementId: "G-NQH27J9193"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Ранги по очкам активности (xp)
export function getRankByXp(xp = 0) {
    if (xp >= 100) return { title: "петух", emoji: "🐓", minXp: 100 };
    if (xp >= 40)  return { title: "курочка", emoji: "🐔", minXp: 40 };
    if (xp >= 15)  return { title: "цыпленок", emoji: "🐥", minXp: 15 };
    return { title: "маленькое яичко", emoji: "🥚", minXp: 0 };
}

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

const authForm = document.getElementById('authForm');
const emailInput = document.getElementById('emailInput');
const passwordInput = document.getElementById('passwordInput');
const loginBtn = document.getElementById('loginBtn');
const logoutBtn = document.getElementById('logoutBtn');
const regBlock = document.querySelector('.startregistration');
const feedSection = document.getElementById('feedSection');
const postForm = document.getElementById('postForm');
const postText = document.getElementById('postText');
const postImageUrlInput = document.getElementById('postImageUrl');
const postsList = document.getElementById('postsList');

const togglePollBtn = document.getElementById('togglePollBtn');
const pollCreator = document.getElementById('pollCreator');
const pollQuestionInput = document.getElementById('pollQuestionInput');
const pollOption1Input = document.getElementById('pollOption1Input');
const pollOption2Input = document.getElementById('pollOption2Input');
const pollOption3Input = document.getElementById('pollOption3Input');

if (togglePollBtn && pollCreator) {
    togglePollBtn.addEventListener('click', () => {
        const isHidden = pollCreator.style.display === 'none' || !pollCreator.style.display;
        pollCreator.style.display = isHidden ? 'flex' : 'none';
    });
}

document.querySelectorAll('.fmt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
        if (!postText) return;
        const wrap = btn.dataset.wrap || '';
        const start = postText.selectionStart ?? postText.value.length;
        const end = postText.selectionEnd ?? postText.value.length;
        const selected = postText.value.slice(start, end) || 'текст';
        const replacement = `${wrap}${selected}${wrap}`;

        postText.setRangeText(replacement, start, end, 'select');
        postText.focus();
    });
});

let currentUserProfile = null;
let unsubscribePosts = null;

async function ensureUserDoc(user) {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
        const defaultUsername = user.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 16) || 'chick';
        const initialData = {
            uid: user.uid,
            email: user.email,
            displayName: defaultUsername,
            username: defaultUsername.toLowerCase(),
            avatarUrl: "https://i.postimg.cc/c12nS5Gc/avatarka-eg-klassik.png",
            xp: 0
        };
        await setDoc(userRef, initialData);
        return initialData;
    }
    return snap.data();
}

onAuthStateChanged(auth, async (user) => {
    if (user) {
        try {
            currentUserProfile = await ensureUserDoc(user);
        } catch (err) {
            console.error('Ошибка загрузки профиля:', err);
        }
        if (regBlock) regBlock.style.display = 'none';
        if (feedSection) feedSection.style.display = 'block';
        if (logoutBtn) logoutBtn.style.display = 'inline-block';
        subscribeFeed();
    } else {
        currentUserProfile = null;
        if (regBlock) regBlock.style.display = 'block';
        if (feedSection) feedSection.style.display = 'none';
        if (logoutBtn) logoutBtn.style.display = 'none';
        if (unsubscribePosts) {
            unsubscribePosts();
            unsubscribePosts = null;
        }
    }
});

if (authForm) {
    authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = emailInput.value.trim();
        const password = passwordInput.value;

        if (isEnemy(email) || isEnemy(password)) {
            alert('Неверный ник или пароль! Причина: Реклама запрещенных в eg сетей.');
            return;
        }

        try {
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            currentUserProfile = await ensureUserDoc(cred.user);
            alert('Поздравляем, вы вылупились!');
        } catch (error) {
            alert('Ошибка вылупления: ' + error.message);
        }
    });
}

if (loginBtn) {
    loginBtn.addEventListener('click', async () => {
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        try {
            await signInWithEmailAndPassword(auth, email, password);
        } catch (error) {
            alert('Неверная почта или секретный писк: ' + error.message);
        }
    });
}

if (logoutBtn) {
    logoutBtn.addEventListener('click', () => signOut(auth));
}

if (postForm) {
    const submitBtn = postForm.querySelector('button[type="submit"]');

    postForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const user = auth.currentUser;
        if (!user) return;

        const imageInputEl = postImageUrlInput || document.getElementById('postImageUrl');
        const text = postText ? postText.value.trim() : '';
        const rawImageUrl = imageInputEl ? imageInputEl.value.trim() : '';
        const imageUrl = sanitizeImageUrl(rawImageUrl);

        if (!text && !imageUrl) return;

        if (isEnemy(text)) {
            alert('Пост заблокирован: обнаружены запрещённые сети.');
            return;
        }

        if (rawImageUrl && !imageUrl) {
            alert('Ссылка на картинку должна начинаться с http:// или https://.');
            return;
        }

        let pollData = null;
        if (pollCreator && pollCreator.style.display !== 'none') {
            const question = pollQuestionInput?.value.trim() || '';
            const rawOptions = [
                pollOption1Input?.value.trim() || '',
                pollOption2Input?.value.trim() || '',
                pollOption3Input?.value.trim() || ''
            ].filter(Boolean);

            if (question && rawOptions.length >= 2) {
                pollData = {
                    question,
                    options: rawOptions.map((optText, idx) => ({
                        id: `opt_${idx}`,
                        text: optText,
                        votes: []
                    }))
                };
            } else if (question || rawOptions.length > 0) {
                alert('Для опроса нужен вопрос и минимум 2 варианта ответа.');
                return;
            }
        }

        if (submitBtn) submitBtn.disabled = true;

        try {
            const profile = await ensureUserDoc(user);
            const currentXp = Number(profile.xp || 0);
            const rank = getRankByXp(currentXp);

            await addDoc(collection(db, 'posts'), {
                authorUid: user.uid,
                displayName: profile.displayName,
                username: profile.username,
                avatarUrl: profile.avatarUrl,
                rankTitle: `${rank.emoji} ${rank.title}`,
                text,
                imageUrl,
                poll: pollData,
                createdAt: serverTimestamp()
            });

            if (postText) postText.value = '';
            if (imageInputEl) imageInputEl.value = '';
            if (pollQuestionInput) pollQuestionInput.value = '';
            if (pollOption1Input) pollOption1Input.value = '';
            if (pollOption2Input) pollOption2Input.value = '';
            if (pollOption3Input) pollOption3Input.value = '';
            if (pollCreator) pollCreator.style.display = 'none';

            try {
                await updateDoc(doc(db, 'users', user.uid), {
                    xp: increment(5)
                });
                currentUserProfile = { ...profile, xp: currentXp + 5 };
            } catch (xpError) {
                console.error('Пост создан, но не удалось начислить XP:', xpError);
                currentUserProfile = profile;
            }
        } catch (error) {
            console.error('Ошибка публикации поста:', error);
            alert('Ошибка публикации поста: ' + error.message);
        } finally {
            if (submitBtn) submitBtn.disabled = false;
        }
    });
}

function subscribeFeed() {
    if (!postsList) return;
    if (unsubscribePosts) unsubscribePosts();

    if (!postsList.dataset.pollBound) {
        postsList.dataset.pollBound = 'true';
        postsList.addEventListener('click', async (e) => {
            const optionBtn = e.target.closest('.poll-option');
            if (!optionBtn) return;

            const user = auth.currentUser;
            if (!user) {
                alert('Войдите в аккаунт, чтобы проголосовать.');
                return;
            }

            const { postId, optionId } = optionBtn.dataset;
            if (!postId || !optionId) return;

            try {
                await togglePollVote(db, postId, optionId, user.uid);
            } catch (err) {
                console.error('Ошибка голосования:', err);
            }
        });
    }

    const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
    unsubscribePosts = onSnapshot(q, (snapshot) => {
        postsList.innerHTML = '';
        snapshot.forEach((docSnap) => {
            const p = docSnap.data();
            const item = document.createElement('div');
            item.className = 'post';
            item.innerHTML = `
                <img class="avatar-sq" src="${escapeHtml(p.avatarUrl || '')}" alt="аватарка" onerror="this.style.opacity='0.3'">
                <div class="post-body">
                    <div class="post-meta">
                        <strong class="nameofuser">${escapeHtml(p.displayName || 'Без имени')}</strong>
                        <span>@${escapeHtml(p.username || 'user')}</span>
                        <span class="rank-badge">${escapeHtml(p.rankTitle || '🥚 маленькое яичко')}</span>
                    </div>
                    <div class="post-text">${formatPostText(p.text || '')}</div>
                    ${renderPostImageHtml(p.imageUrl || '')}
                    ${renderPollHtml(docSnap.id, p.poll, auth.currentUser?.uid)}
                </div>
            `;
            postsList.appendChild(item);
        });
    }, (error) => {
        console.error('Ошибка чтения ленты:', error);
    });
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        .replace(/"/g, '"');
}
