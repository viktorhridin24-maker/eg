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
    setDoc,
    addDoc,
    getDocs,
    onSnapshot,
    query,
    where,
    orderBy,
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

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        .replace(/"/g, '"');
}

function getChatId(uidA, uidB) {
    return [uidA, uidB].sort().join('_');
}

const needAuthCard = document.getElementById('needAuthCard');
const dmSection = document.getElementById('dmSection');
const logoutBtn = document.getElementById('logoutBtn');
const userSelect = document.getElementById('userSelect');
const startChatBtn = document.getElementById('startChatBtn');
const chatsList = document.getElementById('chatsList');
const chatTitle = document.getElementById('chatTitle');
const chatMessages = document.getElementById('chatMessages');
const messageForm = document.getElementById('messageForm');
const messageInput = document.getElementById('messageInput');

let currentUser = null;
let usersMap = new Map();
let activeChatId = null;
let unsubChats = null;
let unsubMessages = null;

if (logoutBtn) {
    logoutBtn.addEventListener('click', () => signOut(auth));
}

onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
        if (needAuthCard) needAuthCard.style.display = 'none';
        if (dmSection) dmSection.style.display = 'block';
        if (logoutBtn) logoutBtn.style.display = 'inline-block';
        await loadUsers();
        subscribeChats(user.uid);
    } else {
        if (needAuthCard) needAuthCard.style.display = 'block';
        if (dmSection) dmSection.style.display = 'none';
        if (logoutBtn) logoutBtn.style.display = 'none';
        if (unsubChats) unsubChats();
        if (unsubMessages) unsubMessages();
    }
});

async function loadUsers() {
    usersMap.clear();
    if (userSelect) {
        userSelect.innerHTML = '<option value="">Выбери собеседника...</option>';
    }
    const snap = await getDocs(collection(db, 'users'));
    snap.forEach((docSnap) => {
        const u = docSnap.data();
        const uid = u.uid || docSnap.id;
        usersMap.set(uid, u);
        if (currentUser && uid !== currentUser.uid && userSelect) {
            const opt = document.createElement('option');
            opt.value = uid;
            opt.textContent = `${u.displayName || u.username || 'яйцо'} (@${u.username || 'user'})`;
            userSelect.appendChild(opt);
        }
    });
}

async function openChatWith(otherUid) {
    if (!currentUser || !otherUid || otherUid === currentUser.uid) return;
    const chatId = getChatId(currentUser.uid, otherUid);
    const chatRef = doc(db, 'chats', chatId);

    await setDoc(chatRef, {
        participants: [currentUser.uid, otherUid],
        updatedAt: serverTimestamp()
    }, { merge: true });

    activeChatId = chatId;
    const peer = usersMap.get(otherUid);
    if (chatTitle) {
        chatTitle.textContent = `Чат с ${peer?.displayName || peer?.username || 'собеседником'}`;
    }
    if (messageForm) {
        messageForm.style.display = 'flex';
    }
    subscribeMessages(chatId);
}

if (startChatBtn) {
    startChatBtn.addEventListener('click', () => {
        const targetUid = userSelect?.value;
        if (targetUid) openChatWith(targetUid);
    });
}

function subscribeChats(uid) {
    if (unsubChats) unsubChats();
    const q = query(collection(db, 'chats'), where('participants', 'array-contains', uid));
    unsubChats = onSnapshot(q, (snapshot) => {
        if (!chatsList) return;
        chatsList.innerHTML = '';
        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            const otherUid = (data.participants || []).find((p) => p !== uid);
            const peer = usersMap.get(otherUid);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `chat-item ${docSnap.id === activeChatId ? 'is-active' : ''}`;
            btn.innerHTML = `
                <strong>${escapeHtml(peer?.displayName || peer?.username || 'Собеседник')}</strong>
                <span>${escapeHtml(data.lastMessage || 'Нет сообщений')}</span>
            `;
            btn.addEventListener('click', () => {
                if (otherUid) openChatWith(otherUid);
            });
            chatsList.appendChild(btn);
        });
    });
}

function subscribeMessages(chatId) {
    if (unsubMessages) unsubMessages();
    const q = query(
        collection(db, 'chats', chatId, 'messages'),
        orderBy('createdAt', 'asc')
    );
    unsubMessages = onSnapshot(q, (snapshot) => {
        if (!chatMessages) return;
        chatMessages.innerHTML = '';
        snapshot.forEach((docSnap) => {
            const m = docSnap.data();
            const isMine = m.senderUid === currentUser?.uid;
            const div = document.createElement('div');
            div.className = `dm-msg ${isMine ? 'is-mine' : 'is-theirs'}`;
            div.innerHTML = `<span>${escapeHtml(m.text || '')}</span>`;
            chatMessages.appendChild(div);
        });
        chatMessages.scrollTop = chatMessages.scrollHeight;
    });
}

if (messageForm) {
    messageForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentUser || !activeChatId || !messageInput) return;
        const text = messageInput.value.trim();
        if (!text) return;

        if (isEnemy(text)) {
            alert('Сообщение заблокировано: обнаружены запрещённые сети.');
            return;
        }

        await addDoc(collection(db, 'chats', activeChatId, 'messages'), {
            senderUid: currentUser.uid,
            text,
            createdAt: serverTimestamp()
        });

        await setDoc(doc(db, 'chats', activeChatId), {
            lastMessage: text,
            updatedAt: serverTimestamp()
        }, { merge: true });

        messageInput.value = '';
    });
}
