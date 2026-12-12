import { doc, runTransaction } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}


export function sanitizeImageUrl(rawUrl = "") {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return "";
  } catch {
    return "";
  }
}

export function renderPostImageHtml(imageUrl = "") {
  const safeUrl = sanitizeImageUrl(imageUrl);
  if (!safeUrl) return "";

  return `<img class="post-image" src="${escapeHtml(safeUrl)}" alt="картинка в посте" loading="lazy">`;
}

export function formatPostText(rawText = "") {
  const extractedUrls = [];

  // Если в текст вставили [img:https://...] или <img src="https://...">, выносим безопасный URL отдельно
  const cleanedRaw = String(rawText || "")
    .replace(/\[img:\s*(https?:\/\/[^\s\]]+)\s*\]/gi, (_, url) => {
      const safe = sanitizeImageUrl(url);
      if (safe) extractedUrls.push(safe);
      return "";
    })
    .replace(/<img\b[^>]*\bsrc=["']?(https?:\/\/[^"'\s>]+)["']?[^>]*>(?:\s*<\/img>)?/gi, (_, url) => {
      const safe = sanitizeImageUrl(url);
      if (safe) extractedUrls.push(safe);
      return "";
    });

  let text = escapeHtml(cleanedRaw.trim());

  text = text.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  text = text.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  text = text.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
  text = text.replace(/\r?\n/g, "<br>");

  const inlineImagesHtml = extractedUrls
    .map((url) => renderPostImageHtml(url))
    .join("");

  return `${text}${inlineImagesHtml}`;
}

export function renderPollHtml(postId, poll, currentUserId) {
  if (!poll || !Array.isArray(poll.options) || poll.options.length === 0) {
    return "";
  }

  const totalVotes = poll.options.reduce(
    (sum, opt) => sum + (Array.isArray(opt.votes) ? opt.votes.length : 0),
    0
  );

  const optionsHtml = poll.options
    .map((opt) => {
      const votes = Array.isArray(opt.votes) ? opt.votes : [];
      const count = votes.length;
      const percent = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
      const isSelected = currentUserId ? votes.includes(currentUserId) : false;

      return `
        <button
          type="button"
          class="poll-option ${isSelected ? "is-voted" : ""}"
          data-post-id="${escapeHtml(postId)}"
          data-option-id="${escapeHtml(opt.id)}"
        >
          <span class="poll-option-bar" style="width: ${percent}%"></span>
          <span class="poll-option-content">
            <span class="poll-option-text">${escapeHtml(opt.text)}</span>
            <span class="poll-option-stats">${percent}% (${count})</span>
          </span>
        </button>
      `;
    })
    .join("");

  return `
    <div class="poll-box">
      <div class="poll-question">${escapeHtml(poll.question)}</div>
      <div class="poll-options">${optionsHtml}</div>
      <div class="poll-total">Всего голосов: ${totalVotes}</div>
    </div>
  `;
}

export async function togglePollVote(db, postId, optionId, userId) {
  if (!userId) return;

  const postRef = doc(db, "posts", postId);

  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(postRef);
    if (!snap.exists()) return;

    const data = snap.data();
    if (!data.poll || !Array.isArray(data.poll.options)) return;

    const updatedOptions = data.poll.options.map((opt) => {
      const votes = Array.isArray(opt.votes) ? [...opt.votes] : [];
      const alreadyVotedThis = votes.includes(userId);
      const filteredVotes = votes.filter((uid) => uid !== userId);

      if (opt.id === optionId && !alreadyVotedThis) {
        filteredVotes.push(userId);
      }

      return {
        ...opt,
        votes: filteredVotes,
      };
    });

    transaction.update(postRef, {
      "poll.options": updatedOptions,
    });
  });
}
