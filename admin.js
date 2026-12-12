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
    addDoc,
    deleteDoc,
    getDocs,
    onSnapshot,
    query,
    orderBy,
    limit,
    increment,
    arrayUnion,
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

const ruleViolationWords = [
    ...forbiddenFarms,
    'спам', 'реклама', 'скам', 'оск', 'мат'
];

const deniedCard = document.getElementById('deniedCard');
const adminPanel = document.getElementById('adminPanel');
const logoutBtn = document.getElementById('logoutBtn');
const adminStats = document.getElementById('adminStats');
const botRequestsList = document.getElementById('botRequestsList');
const warnForm = document.getElementById('warnForm');
const warnUserSelect = document.getElementById('warnUserSelect');
const warnReasonInput = document.getElementById('warnReasonInput');
const warnNotifyDmCheck = document.getElementById('warnNotifyDmCheck');
const flaggedPostsList = document.getElementById('flaggedPostsList');
const userReportsList = document.getElementById('userReportsList');
const broadcastForm = document.getElementById('broadcastForm');
const broadcastTextInput = document.getElementById('broadcastTextInput');
const broadcastImageInput = document.getElementById('broadcastImageInput');
const broadcastStatus = document.getElementById('broadcastStatus');
const verifyForm = document.getElementById('verifyForm');
const verifyUserSelect = document.getElementById('verifyUserSelect');
const revokeVerifyBtn = document.getElementById('revokeVerifyBtn');
const adminLogsList = document.getElementById('adminLogsList');

let currentAdmin = null;
let usersMap = new Map();
let chatsCount = 0;
let pendingRequestsCount = 0;
let postsCount = 0;
let flaggedPostsCount = 0;
let pendingReportsCount = 0;
let unsubChats = null;
let unsubPosts = null;
let unsubReports = null;
let unsubLogs = null;

function isAdminUser(user) {
    return Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL);
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        .replace(/"/g, '"');
}

function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getChatId(uidA, uidB) {
    return [uidA, uidB].sort().join('_');
}

function detectRuleViolations(text) {
    const source = String(text || '');
    return ruleViolationWords.filter((word) => {
        const pattern = new RegExp(`(^|[^а-яёa-z0-9_])${escapeRegExp(word)}([^а-яёa-z0-9_]|$)`, 'i');
        return pattern.test(source);
    });
}

function renderStats() {
    if (!adminStats) return;
    let totalWarnings = 0;
    usersMap.forEach((u) => {
        totalWarnings += Number(u.warnings || 0);
    });

    adminStats.innerHTML = `
        <div class="stat-box"><strong>${usersMap.size}</strong><span>пользователей</span></div>
        <div class="stat-box"><strong>${chatsCount}</strong><span>чатов</span></div>
        <div class="stat-box"><strong>${pendingRequestsCount}</strong><span>запросов к боту</span></div>
        <div class="stat-box"><strong>${postsCount}</strong><span>постов</span></div>
        <div class="stat-box"><strong>${flaggedPostsCount}</strong><span>нарушений</span></div>
        <div class="stat-box"><strong>${pendingReportsCount}</strong><span>жалоб</span></div>
        <div class="stat-box"><strong>${totalWarnings}</strong><span>предупреждений</span></div>
    `;
}

async function logAdminAction(actionType, details) {
    if (!currentAdmin) return;
    await addDoc(collection(db, 'adminLogs'), {
        adminEmail: currentAdmin.email,
        adminUid: currentAdmin.uid,
        actionType,
        details,
        createdAt: serverTimestamp()
    });
}

if (logoutBtn) {
    logoutBtn.addEventListener('click', () => signOut(auth));
}

async function loadUsers() {
    usersMap.clear();
    const seenUids = new Set();

    if (warnUserSelect) {
        warnUserSelect.innerHTML = '<option value="">Выбери пользователя...</option>';
    }
    if (verifyUserSelect) {
        verifyUserSelect.innerHTML = '<option value="">Выбери пользователя...</option>';
    }

    const snap = await getDocs(collection(db, 'users'));
    snap.forEach((docSnap) => {
        const u = docSnap.data();
        const uid = u.uid || docSnap.id;
        if (!uid || seenUids.has(uid)) return;
        seenUids.add(uid);

        usersMap.set(uid, { ...u, uid });
        if (uid === SYSTEM_BOT_UID) return;

        const label = `${u.displayName || u.username || 'яйцо'} (@${u.username || 'user'})`;

        if (warnUserSelect) {
            const opt = document.createElement('option');
            opt.value = uid;
            opt.textContent = `${label} — пред: ${Number(u.warnings || 0)}`;
            warnUserSelect.appendChild(opt);
        }

        if (verifyUserSelect) {
            const vOpt = document.createElement('option');
            vOpt.value = uid;
            vOpt.textContent = `${label}${u.verified ? ' ✓' : ''}`;
            verifyUserSelect.appendChild(vOpt);
        }
    });

    renderStats();
}

async function setUserVerified(targetUid, state) {
    if (!targetUid) return;
    await setDoc(doc(db, 'users', targetUid), {
        verified: state
    }, { merge: true });

    const peerName = usersMap.get(targetUid)?.username || targetUid;
    await logAdminAction(
        state ? 'verify_user' : 'unverify_user',
        `${state ? 'Выдал' : 'Снял'} галочку-яичко пользователю @${peerName}`
    );
    await loadUsers();
}

if (verifyForm) {
    verifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await setUserVerified(verifyUserSelect?.value, true);
    });
}

if (revokeVerifyBtn) {
    revokeVerifyBtn.addEventListener('click', async () => {
        await setUserVerified(verifyUserSelect?.value, false);
    });
}

function subscribeChatsAndRequests() {
    if (unsubChats) unsubChats();
    unsubChats = onSnapshot(collection(db, 'chats'), (snapshot) => {
        chatsCount = snapshot.size;
        pendingRequestsCount = 0;

        if (!botRequestsList) return;
        botRequestsList.innerHTML = '';

        const items = [];
        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data?.botAccessRequest?.status === 'pending') {
                pendingRequestsCount += 1;
            }
            if (data?.botAccessRequest) {
                items.push({ id: docSnap.id, ...data });
            }
        });

        renderStats();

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
                    <button type="button" class="action-btn" data-action="approve" data-chat-id="${escapeHtml(chat.id)}" data-target-uid="${escapeHtml(req.fromUid)}">разрешить писать</button>
                    <button type="button" class="action-btn" data-action="close" data-chat-id="${escapeHtml(chat.id)}" data-target-uid="${escapeHtml(req.fromUid)}">закрыть доступ</button>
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
        const { action, chatId, targetUid } = btn.dataset;
        const isApprove = action === 'approve';

        await setDoc(doc(db, 'chats', chatId), {
            canWriteToBot: isApprove,
            'botAccessRequest.status': isApprove ? 'approved' : 'closed',
            'botAccessRequest.updatedAt': serverTimestamp()
        }, { merge: true });

        await logAdminAction(
            isApprove ? 'bot_access_approved' : 'bot_access_closed',
            `${isApprove ? 'Разрешил' : 'Закрыл'} доступ к боту для ${usersMap.get(targetUid)?.username || targetUid}`
        );
    });
}

if (warnForm) {
    warnForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const targetUid = warnUserSelect?.value;
        const reason = warnReasonInput?.value.trim();
        if (!targetUid || !reason) return;

        const userRef = doc(db, 'users', targetUid);
        await setDoc(userRef, {
            warnings: increment(1),
            lastWarningReason: reason,
            warningHistory: arrayUnion({
                reason,
                byEmail: currentAdmin.email,
                createdAt: new Date().toISOString()
            })
        }, { merge: true });

        if (warnNotifyDmCheck?.checked && SYSTEM_BOT_UID) {
            const chatId = getChatId(SYSTEM_BOT_UID, targetUid);
            const warnMsg = `⚠️ Предупреждение от администрации eg. Причина: ${reason}`;
            await setDoc(doc(db, 'chats', chatId), {
                participants: [SYSTEM_BOT_UID, targetUid],
                lastMessage: warnMsg,
                updatedAt: serverTimestamp()
            }, { merge: true });
            await addDoc(collection(db, 'chats', chatId, 'messages'), {
                senderUid: SYSTEM_BOT_UID,
                text: warnMsg,
                createdAt: serverTimestamp()
            });
        }

        const peerName = usersMap.get(targetUid)?.username || targetUid;
        await logAdminAction('warn_user', `Выдал предупреждение @${peerName}: ${reason}`);

        warnReasonInput.value = '';
        await loadUsers();
    });
}

function subscribeFlaggedPosts() {
    if (unsubPosts) unsubPosts();
    unsubPosts = onSnapshot(collection(db, 'posts'), (snapshot) => {
        postsCount = snapshot.size;
        const flagged = [];

        snapshot.forEach((docSnap) => {
            const post = docSnap.data();
            const hits = detectRuleViolations(post.text || '');
            if (hits.length > 0) {
                flagged.push({ id: docSnap.id, hits, ...post });
            }
        });

        flaggedPostsCount = flagged.length;
        renderStats();

        if (!flaggedPostsList) return;
        flaggedPostsList.innerHTML = '';

        if (flagged.length === 0) {
            flaggedPostsList.innerHTML = '<p>Постов с нарушениями правил не обнаружено.</p>';
            return;
        }

        flagged.forEach((post) => {
            const row = document.createElement('div');
            row.className = 'admin-request-item';
            row.innerHTML = `
                <div>
                    <strong>@${escapeHtml(post.username || post.authorName || 'user')}</strong>
                    <div>Совпадения: <code>${escapeHtml(post.hits.join(', '))}</code></div>
                    <p>${escapeHtml(post.text || '')}</p>
                </div>
                <div class="admin-request-actions">
                    <button type="button" class="action-btn" data-post-action="warn" data-post-id="${escapeHtml(post.id)}" data-author-uid="${escapeHtml(post.uid || post.authorUid || '')}">пред автору</button>
                    <button type="button" class="action-btn" data-post-action="delete" data-post-id="${escapeHtml(post.id)}">удалить пост</button>
                </div>
            `;
            flaggedPostsList.appendChild(row);
        });
    });
}

if (flaggedPostsList) {
    flaggedPostsList.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-post-action][data-post-id]');
        if (!btn) return;
        const { postAction, postId, authorUid } = btn.dataset;

        if (postAction === 'delete') {
            await deleteDoc(doc(db, 'posts', postId));
            await logAdminAction('delete_post', `Удалил пост ${postId} за нарушение правил`);
        } else if (postAction === 'warn' && authorUid && authorUid !== SYSTEM_BOT_UID) {
            await setDoc(doc(db, 'users', authorUid), {
                warnings: increment(1),
                lastWarningReason: 'Нарушение правил в посте',
                warningHistory: arrayUnion({
                    reason: 'Нарушение правил в посте',
                    byEmail: currentAdmin.email,
                    createdAt: new Date().toISOString()
                })
            }, { merge: true });
            await logAdminAction('warn_post_author', `Выдал предупреждение автору поста ${postId}`);
            await loadUsers();
        }
    });
}

function subscribeUserReports() {
    if (unsubReports) unsubReports();
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(40));
    unsubReports = onSnapshot(q, (snapshot) => {
        const reports = [];
        let openCount = 0;

        snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if ((data.status || 'pending') === 'pending') {
                openCount += 1;
            }
            reports.push({ id: docSnap.id, ...data });
        });

        pendingReportsCount = openCount;
        renderStats();

        if (!userReportsList) return;
        userReportsList.innerHTML = '';

        if (reports.length === 0) {
            userReportsList.innerHTML = '<p>Жалоб пока нет.</p>';
            return;
        }

        reports.forEach((rep) => {
            const targetUser = usersMap.get(rep.targetUid);
            const reporterUser = usersMap.get(rep.reporterUid);
            const targetLabel = targetUser?.username
                ? `@${targetUser.username}`
                : (rep.targetUsername ? `@${rep.targetUsername}` : rep.targetUid || 'пользователь');
            const reporterLabel = reporterUser?.username
                ? `@${reporterUser.username}`
                : (rep.reporterEmail || rep.reporterUid || 'кто-то');

            const row = document.createElement('div');
            row.className = 'admin-request-item';
            row.innerHTML = `
                <div>
                    <strong>На: ${escapeHtml(targetLabel)}</strong>
                    <span>(от ${escapeHtml(reporterLabel)})</span>
                    <div>Причина: <strong>${escapeHtml(rep.reason || '')}</strong></div>
                    <div>Статус: <code>${escapeHtml(rep.status || 'pending')}</code></div>
                </div>
                <div class="admin-request-actions">
                    <button type="button" class="action-btn" data-report-action="warn" data-report-id="${escapeHtml(rep.id)}" data-target-uid="${escapeHtml(rep.targetUid || '')}" data-reason="${escapeHtml(rep.reason || 'Жалоба модератора')}">выдать пред</button>
                    <button type="button" class="action-btn" data-report-action="resolve" data-report-id="${escapeHtml(rep.id)}" data-target-label="${escapeHtml(targetLabel)}">закрыть</button>
                    <button type="button" class="action-btn" data-report-action="delete" data-report-id="${escapeHtml(rep.id)}" data-target-label="${escapeHtml(targetLabel)}">удалить</button>
                </div>
            `;
            userReportsList.appendChild(row);
        });
    });
}

if (userReportsList) {
    userReportsList.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-report-action][data-report-id]');
        if (!btn) return;
        const { reportAction, reportId, targetUid, targetLabel, reason } = btn.dataset;
        const reportRef = doc(db, 'reports', reportId);

        if (reportAction === 'warn' && targetUid && targetUid !== SYSTEM_BOT_UID) {
            const warnReason = `По жалобе: ${reason}`;
            await setDoc(doc(db, 'users', targetUid), {
                warnings: increment(1),
                lastWarningReason: warnReason,
                warningHistory: arrayUnion({
                    reason: warnReason,
                    byEmail: currentAdmin.email,
                    createdAt: new Date().toISOString()
                })
            }, { merge: true });

            await setDoc(reportRef, {
                status: 'resolved',
                resolvedAt: serverTimestamp()
            }, { merge: true });

            await logAdminAction('warn_from_report', `Выдал предупреждение ${usersMap.get(targetUid)?.username || targetUid} по жалобе`);
            await loadUsers();
        } else if (reportAction === 'resolve') {
            await setDoc(reportRef, {
                status: 'resolved',
                resolvedAt: serverTimestamp()
            }, { merge: true });
            await logAdminAction('resolve_report', `Закрыл жалобу на ${targetLabel || reportId}`);
        } else if (reportAction === 'delete') {
            await deleteDoc(reportRef);
            await logAdminAction('delete_report', `Удалил жалобу на ${targetLabel || reportId}`);
        }
    });
}

if (broadcastForm) {
    broadcastForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = broadcastTextInput?.value.trim();
        const imageUrl = broadcastImageInput?.value.trim();
        if (!text) return;

        if (forbiddenFarms.some(f => text.toLowerCase().includes(f))) {
            if (broadcastStatus) {
                broadcastStatus.textContent = 'Рассылка заблокирована фильтром запрещённых сетей.';
            }
            return;
        }

        if (broadcastStatus) broadcastStatus.textContent = 'Отправляем рассылку...';

        let sentCount = 0;
        for (const [uid] of usersMap.entries()) {
            if (uid === SYSTEM_BOT_UID) continue;
            const chatId = getChatId(SYSTEM_BOT_UID, uid);
            await setDoc(doc(db, 'chats', chatId), {
                participants: [SYSTEM_BOT_UID, uid],
                lastMessage: imageUrl ? `🖼 ${text}` : text,
                updatedAt: serverTimestamp()
            }, { merge: true });

            await addDoc(collection(db, 'chats', chatId, 'messages'), {
                senderUid: SYSTEM_BOT_UID,
                text,
                imageUrl: imageUrl || '',
                isBroadcast: true,
                createdAt: serverTimestamp()
            });
            sentCount += 1;
        }

        await logAdminAction('broadcast_image', `Отправил рассылку (${sentCount} получателям)`);
        broadcastTextInput.value = '';
        if (broadcastImageInput) broadcastImageInput.value = '';
        if (broadcastStatus) {
            broadcastStatus.textContent = `Готово: отправлено ${sentCount} пользователям.`;
        }
    });
}

function subscribeAdminLogs() {
    if (unsubLogs) unsubLogs();
    const q = query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(25));
    unsubLogs = onSnapshot(q, (snapshot) => {
        if (!adminLogsList) return;
        adminLogsList.innerHTML = '';
        if (snapshot.empty) {
            adminLogsList.innerHTML = '<p>Действий пока не зафиксировано.</p>';
            return;
        }
        snapshot.forEach((docSnap) => {
            const log = docSnap.data();
            const row = document.createElement('div');
            row.className = 'admin-log-item';
            row.innerHTML = `
                <code>${escapeHtml(log.actionType || 'action')}</code>
                <span>${escapeHtml(log.details || '')}</span>
            `;
            adminLogsList.appendChild(row);
        });
    });
}

onAuthStateChanged(auth, async (user) => {
    currentAdmin = user;
    const isAdmin = isAdminUser(user);
    if (logoutBtn) logoutBtn.style.display = user ? 'inline-block' : 'none';

    if (!isAdmin) {
        if (deniedCard) deniedCard.style.display = 'block';
        if (adminPanel) adminPanel.style.display = 'none';
        if (unsubChats) unsubChats();
        if (unsubPosts) unsubPosts();
        if (unsubReports) unsubReports();
        if (unsubLogs) unsubLogs();
        return;
    }

    if (deniedCard) deniedCard.style.display = 'none';
    if (adminPanel) adminPanel.style.display = 'block';

    await loadUsers();
    subscribeChatsAndRequests();
    subscribeFlaggedPosts();
    subscribeUserReports();
    subscribeAdminLogs();
});
