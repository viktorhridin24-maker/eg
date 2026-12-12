const CDN = 'https://www.gstatic.com/firebasejs/11.0.2';
const SYSTEM_BOT_UID = 'N7AdZLV0p8Yddf6nsqTaRtwuZu53';
const ADMIN_EMAIL = 'viktorhridin24@gmail.com';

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
    getDocs,
    onSnapshot,
    serverTimestamp
} = await import(`${CDN}/firebase-firestore.js`);

import { firebaseConfig } from './registration.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const deniedCard = document.getElementById('deniedCard');
const adminPanel = document.getElementById('adminPanel');
const logoutBtn = document.getElementById('logoutBtn');
const botRequestsList = document.getElementById('botRequestsList');

let usersMap = new Map();
let unsubChats = null;

function isAdminUser(user) {
    return Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        .replace(/"/g, '"');
}

if (logoutBtn) {
    logoutBtn.addEventListener('click', () => signOut(auth));
}

async function loadUsersMap() {
    usersMap.clear();
    const snap = await getDocs(collection(db, 'users'));
    snap.forEach((docSnap) => {
        const u = docSnap.data();
        usersMap.set(u.uid || docSnap.id, u);
    });
}

function subscribeBotRequests() {
    if (unsubChats) unsubChats();
    unsubChats = onSnapshot(collection(db, 'chats'), (snapshot) => {
        if (!botRequestsList) return;
        botRequestsList.innerHTML = '';

        const items = [];
        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data?.botAccessRequest) {
                items.push({ id: docSnap.id, ...data });
            }
        });

        if (items.length === 0) {
            botRequestsList.innerHTML = '<p>Запросов пока нет.</p>';
            return;
        }

        items.forEach((chat) => {
            const req = chat.botAccessRequest;
            const user = usersMap.get(req.fromUid);
            const reasonText = req.reason === 'idea'
                ? 'идея для eg'
                : 'оспорить предупреждение / бан';

            const row = document.createElement('div');
            row.className = 'admin-request-item';
            row.innerHTML = `
                <div>
                    <strong>${escapeHtml(user?.displayName || user?.username || req.fromUid)}</strong>
                    <span>(@${escapeHtml(user?.username || 'user')})</span>
                    <div>Причина: <strong>${escapeHtml(reasonText)}</strong></div>
                    <div>Статус: <code>${escapeHtml(req.status || 'pending')}</code> · Писать разрешено: <code>${Boolean(chat.canWriteToBot)}</code></div>
                </div>
                <div class="admin-request-actions">
                    <button type="button" class="action-btn" data-action="approve" data-chat-id="${escapeHtml(chat.id)}">разрешить писать</button>
                    <button type="button" class="action-btn" data-action="close" data-chat-id="${escapeHtml(chat.id)}">закрыть доступ</button>
                </div>
            `;
            botRequestsList.appendChild(row);
        });
    });
}

if (botRequestsList) {
    botRequestsList.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-action][data-chat-id]');
        if (!btn) return;
        const { action, chatId } = btn.dataset;
        const isApprove = action === 'approve';

        await setDoc(doc(db, 'chats', chatId), {
            canWriteToBot: isApprove,
            'botAccessRequest.status': isApprove ? 'approved' : 'closed',
            'botAccessRequest.updatedAt': serverTimestamp()
        }, { merge: true });
    });
}

onAuthStateChanged(auth, async (user) => {
    const isAdmin = isAdminUser(user);
    if (logoutBtn) logoutBtn.style.display = user ? 'inline-block' : 'none';

    if (!isAdmin) {
        if (deniedCard) deniedCard.style.display = 'block';
        if (adminPanel) adminPanel.style.display = 'none';
        if (unsubChats) unsubChats();
        return;
    }

    if (deniedCard) deniedCard.style.display = 'none';
    if (adminPanel) adminPanel.style.display = 'block';
    await loadUsersMap();
    subscribeBotRequests();
});
