const CDN = 'https://www.gstatic.com/firebasejs/11.0.2';
const ADMIN_EMAIL = 'viktorhridin24@gmail.com';
const SYSTEM_BOT_UID = 'N7AdZLV0p8Yddf6nsqTaRtwuZu53';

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
    addDoc,
    query,
    where,
    limit,
    arrayUnion,
    arrayRemove,
    serverTimestamp
} = await import(`${CDN}/firebase-firestore.js`);

import { firebaseConfig } from './registration.js';
import { getVerifiedBadgeHtml } from './badges.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const profAvatar = document.getElementById('profAvatar');
const profName = document.getElementById('profName');
const profUsername = document.getElementById('profUsername');
const profMutualBadge = document.getElementById('profMutualBadge');
const profRank = document.getElementById('profRank');
const profXpInfo = document.getElementById('profXpInfo');
const profDetails = document.getElementById('profDetails');

const editProfileBtn = document.getElementById('editProfileBtn');
const followBtn = document.getElementById('followBtn');
const dmUserBtn = document.getElementById('dmUserBtn');
const reportUserBtn = document.getElementById('reportUserBtn');
const settingsNavLink = document.getElementById('settingsNavLink');
const adminNavLink = document.getElementById('adminNavLink');
const logoutBtn = document.getElementById('logoutBtn');

const params = new URLSearchParams(window.location.search);
const paramUsername = params.get('u')?.trim().replace(/^@/, '') || '';
const paramUid = params.get('uid')?.trim() || '';

let currentUser = null;
let viewedUser = null;

function isAdminUser(user) {
    return Boolean(user && user.email && user.email.toLowerCase() === ADMIN_EMAIL);
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        .replace(/"/g, '"');
}

function getRankLabel(xp = 0) {
    if (xp >= 500) return 'Петух-Патриарх';
    if (xp >= 200) return 'Боевой петух';
    if (xp >= 80) return 'Цыплёнок-бройлер';
    return 'Свежее яйцо';
}

if (logoutBtn) {
    logoutBtn.addEventListener('click', () => signOut(auth));
}

function renderNotFound(message = 'Профиль не найден') {
    if (profName) profName.textContent = message;
    if (profUsername) profUsername.textContent = '';
    if (profRank) profRank.style.display = 'none';
    if (profXpInfo) profXpInfo.textContent = '';
    if (profDetails) profDetails.innerHTML = '';
    if (profMutualBadge) profMutualBadge.style.display = 'none';
    if (editProfileBtn) editProfileBtn.style.display = 'none';
    if (followBtn) followBtn.style.display = 'none';
    if (dmUserBtn) dmUserBtn.style.display = 'none';
    if (reportUserBtn) reportUserBtn.style.display = 'none';
}

function renderProfile(targetData, currentUserData) {

// Внутри renderProfile:
if (profName) {
    const safeName = escapeHtml(targetData.displayName || targetData.username || 'яйцо');
    profName.innerHTML = `${safeName}${getVerifiedBadgeHtml(targetData)}`;
}

    viewedUser = targetData;
    const isOwn = Boolean(currentUser && currentUser.uid === targetData.uid);

    if (profAvatar) {
        profAvatar.src = targetData.avatarUrl || 'https://i.postimg.cc/8z7Y1x2L/egg-default.png';
    }
    if (profName) {
        profName.textContent = targetData.displayName || targetData.username || 'яйцо';
    }
    if (profUsername) {
        profUsername.textContent = targetData.username ? `@${targetData.username}` : '';
    }

    const xp = Number(targetData.xp || 0);
    if (profRank) {
        profRank.style.display = 'inline-block';
        profRank.textContent = targetData.rank || getRankLabel(xp);
    }
    if (profXpInfo) {
        profXpInfo.textContent = `Опыт: ${xp} XP`;
    }

    const rows = [];
    if (targetData.hobbies) rows.push(`<div><strong>Хобби:</strong> ${escapeHtml(targetData.hobbies)}</div>`);
    if (targetData.gender) rows.push(`<div><strong>Пол:</strong> ${escapeHtml(targetData.gender)}</div>`);
    if (targetData.pronouns) rows.push(`<div><strong>Местоимения:</strong> ${escapeHtml(targetData.pronouns)}</div>`);
    if (profDetails) {
        profDetails.innerHTML = rows.join('');
    }

    // Проверка взаимной подписки
    const myFollowing = Array.isArray(currentUserData?.following) ? currentUserData.following : [];
    const theirFollowing = Array.isArray(targetData.following) ? targetData.following : [];
    const iFollowThem = Boolean(currentUser && myFollowing.includes(targetData.uid));
    const theyFollowMe = Boolean(currentUser && theirFollowing.includes(currentUser.uid));

    if (profMutualBadge) {
        profMutualBadge.style.display = !isOwn && iFollowThem && theyFollowMe ? 'inline-block' : 'none';
    }

    if (editProfileBtn) {
        editProfileBtn.style.display = isOwn ? 'inline-block' : 'none';
    }

    if (followBtn) {
        if (currentUser && !isOwn) {
            followBtn.style.display = 'inline-block';
            followBtn.textContent = iFollowThem ? 'отписаться' : 'подписаться';
        } else {
            followBtn.style.display = 'none';
        }
    }

    if (dmUserBtn) {
        dmUserBtn.style.display = currentUser && !isOwn ? 'inline-block' : 'none';
    }

    if (reportUserBtn) {
        reportUserBtn.style.display = currentUser && !isOwn && targetData.uid !== SYSTEM_BOT_UID
            ? 'inline-block'
            : 'none';
    }
    
}

async function resolveTargetUser(user) {
    if (paramUid) {
        const snap = await getDoc(doc(db, 'users', paramUid));
        return snap.exists() ? { uid: snap.id, ...snap.data() } : null;
    }

    if (paramUsername) {
        const q = query(collection(db, 'users'), where('username', '==', paramUsername), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
            const d = snap.docs[0];
            return { uid: d.id, ...d.data() };
        }
        return null;
    }

    if (user) {
        const snap = await getDoc(doc(db, 'users', user.uid));
        if (snap.exists()) {
            const data = { uid: snap.id, ...snap.data() };
            if (data.username) {
                const nextUrl = `${window.location.pathname}?u=${encodeURIComponent(data.username)}`;
                window.history.replaceState({}, '', nextUrl);
            }
            return data;
        }
    }

    return null;
}

async function loadPage(user) {
    try {
        const target = await resolveTargetUser(user);
        if (!target) {
            renderNotFound(user ? 'Профиль не найден' : 'Войди в аккаунт, чтобы открыть свой профиль');
            return;
        }

        let currentUserData = null;
        if (user) {
            const mySnap = await getDoc(doc(db, 'users', user.uid));
            if (mySnap.exists()) {
                currentUserData = { uid: mySnap.id, ...mySnap.data() };
            }
        }

        renderProfile(target, currentUserData);
    } catch (err) {
        console.error('Ошибка загрузки профиля:', err);
        renderNotFound('Не удалось загрузить профиль');
    }
}

if (followBtn) {
    followBtn.addEventListener('click', async () => {
        if (!currentUser || !viewedUser || currentUser.uid === viewedUser.uid) return;
        const myRef = doc(db, 'users', currentUser.uid);
        const mySnap = await getDoc(myRef);
        const myFollowing = Array.isArray(mySnap.data()?.following) ? mySnap.data().following : [];
        const alreadyFollowing = myFollowing.includes(viewedUser.uid);

        await setDoc(myRef, {
            following: alreadyFollowing ? arrayRemove(viewedUser.uid) : arrayUnion(viewedUser.uid)
        }, { merge: true });

        await setDoc(doc(db, 'users', viewedUser.uid), {
            followers: alreadyFollowing ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
        }, { merge: true });

        await loadPage(currentUser);
    });
}

if (dmUserBtn) {
    dmUserBtn.addEventListener('click', () => {
        if (!viewedUser) return;
        window.location.href = `messages.html?uid=${encodeURIComponent(viewedUser.uid)}`;
    });
}

if (reportUserBtn) {
    reportUserBtn.addEventListener('click', async () => {
        if (!currentUser || !viewedUser) return;
        const reason = window.prompt(`Укажи причину жалобы на @${viewedUser.username || viewedUser.uid}:`);
        if (!reason || !reason.trim()) return;

        await addDoc(collection(db, 'reports'), {
            targetUid: viewedUser.uid,
            targetUsername: viewedUser.username || '',
            reporterUid: currentUser.uid,
            reporterEmail: currentUser.email || '',
            reason: reason.trim(),
            status: 'pending',
            createdAt: serverTimestamp()
        });

        alert('Жалоба отправлена администрации.');
    });
}

onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    if (logoutBtn) logoutBtn.style.display = user ? 'inline-block' : 'none';
    if (settingsNavLink) settingsNavLink.style.display = user ? 'inline' : 'none';
    if (adminNavLink) adminNavLink.style.display = isAdminUser(user) ? 'inline' : 'none';
    await loadPage(user);
});
