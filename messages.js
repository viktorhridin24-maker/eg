const CDN = 'https://www.gstatic.com/firebasejs/11.0.2';
const SYSTEM_BOT_UID = 'N7AdZLV0p8Yddf6nsqTaRtwuZu53';
const ADMIN_UIDS = [SYSTEM_BOT_UID]; // сюда можно дописать и свой основной UID
const ADMIN_EMAIL = 'viktorhridin24@gmail.com';

function isAdminUser(user) {
    return Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL);
}


const botLockBanner = document.getElementById('botLockBanner');
const requestIdeaBtn = document.getElementById('requestIdeaBtn');
const requestAppealBtn = document.getElementById('requestAppealBtn');
const botRequestStatus = document.getElementById('botRequestStatus');
const adminNavLink = document.getElementById('adminNavLink');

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
let unsubActiveChat = null;

if (logoutBtn) {
    logoutBtn.addEventListener('click', () => signOut(auth));
}

function applyChatPermissions(chatData) {
    if (!currentUser) return;
    const participants = chatData?.participants || [];
    const isBotChat = Boolean(SYSTEM_BOT_UID) && participants.includes(SYSTEM_BOT_UID);
    const isAdmin = ADMIN_UIDS.includes(currentUser.uid);
    const canWrite = !isBotChat || isAdmin || Boolean(chatData?.canWriteToBot);

    if (messageForm) {
        messageForm.style.display = canWrite ? 'flex' : 'none';
    }
    if (botLockBanner) {
        botLockBanner.style.display = canWrite ? 'none' : 'block';
    }

    const req = chatData?.botAccessRequest;
    if (botRequestStatus) {
        if (!req || req.fromUid !== currentUser.uid) {
            botRequestStatus.textContent = '';
        } else if (req.status === 'pending') {
            const label = req.reason === 'idea'
                ? 'идея для eg'
                : 'оспорить предупреждение / бан';
            botRequestStatus.textContent = `Запрос отправлен (${label}). Ожидай решения бота.`;
        } else if (req.status === 'approved') {
            botRequestStatus.textContent = 'Бот разрешил написать.';
        } else if (req.status === 'closed') {
            botRequestStatus.textContent = 'Доступ к боту закрыт.';
        }
    }
}

function subscribeActiveChatMeta(chatId) {
    if (unsubActiveChat) unsubActiveChat();
    unsubActiveChat = onSnapshot(doc(db, 'chats', chatId), (snap) => {
        applyChatPermissions(snap.exists() ? snap.data() : {});
    });
}

async function sendBotRequest(reason) {
    if (!currentUser || !activeChatId) return;
    await setDoc(doc(db, 'chats', activeChatId), {
        canWriteToBot: false,
        botAccessRequest: {
            fromUid: currentUser.uid,
            reason,
            status: 'pending',
            updatedAt: serverTimestamp()
        }
    }, { merge: true });
}

if (requestIdeaBtn) {
    requestIdeaBtn.addEventListener('click', () => sendBotRequest('idea'));
}
if (requestAppealBtn) {
    requestAppealBtn.addEventListener('click', () => sendBotRequest('appeal'));
}

onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (user) {
        if (needAuthCard) needAuthCard.style.display = 'none';
        if (dmSection) dmSection.style.display = 'block';
        if (logoutBtn) logoutBtn.style.display = 'inline-block';
        if (adminNavLink) {
            adminNavLink.style.display = ADMIN_UIDS.includes(user.uid) ? 'inline' : 'none';
        }
        await loadUsers();
        const preselectUid = new URLSearchParams(window.location.search).get('uid');
if (preselectUid && preselectUid !== user.uid) {
    if (userSelect) userSelect.value = preselectUid;
    await openChatWith(preselectUid);
}

        subscribeChats(user.uid);
    } else {
        if (needAuthCard) needAuthCard.style.display = 'block';
        if (dmSection) dmSection.style.display = 'none';
        if (logoutBtn) logoutBtn.style.display = 'none';
        if (adminNavLink) adminNavLink.style.display = 'none';
        if (unsubChats) unsubChats();
        if (unsubMessages) unsubMessages();
        if (unsubActiveChat) unsubActiveChat();
    }
});

async function loadUsers() {
    usersMap.clear();
    const seenUids = new Set();

    if (userSelect) {
        userSelect.innerHTML = '<option value="">Выбери собеседника...</option>';
    }

    const snap = await getDocs(collection(db, 'users'));
    snap.forEach((docSnap) => {
        const u = docSnap.data();
        const uid = u.uid || docSnap.id;
        if (!uid || seenUids.has(uid)) return;
        seenUids.add(uid);

        usersMap.set(uid, { ...u, uid });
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
    subscribeMessages(chatId);
    subscribeActiveChatMeta(chatId);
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
