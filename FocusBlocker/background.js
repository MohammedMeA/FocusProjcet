// background.js

const DEFAULT_BLOCKLIST = [
    "youtube.com",
    "facebook.com",
    "twitter.com",
    "x.com",
    "instagram.com",
    "tiktok.com"
];

const TRIAL_SESSIONS_LIMIT = 2; // ✅ جلستين فقط للتجربة

const nowMs = () => Date.now();

async function getState() {
    const data = await chrome.storage.local.get([
        "isFocusing",
        "focusEndAt",
        "blocklist",
        "sessionsUsed",
        "isPro"
    ]);
    return {
        isFocusing: data.isFocusing ?? false,
        focusEndAt: data.focusEndAt ?? 0,
        blocklist: data.blocklist ?? DEFAULT_BLOCKLIST,
        sessionsUsed: data.sessionsUsed ?? 0,
        isPro: data.isPro ?? false
    };
}

async function setState(partial) {
    await chrome.storage.local.set(partial);
}

function normalizeHost(host) {
    return (host || "").toLowerCase().replace(/^www\./, "");
}

function isBlockedUrl(url, blocklist) {
    try {
        const u = new URL(url);
        const host = normalizeHost(u.hostname);
        return blocklist.some((d) => host === d || host.endsWith("." + d));
    } catch {
        return false;
    }
}

// ✅ يتحقق إن الجلسة انتهت ويزيد sessionsUsed
async function ensureFocusValidity() {
    const st = await getState();
    if (!st.isFocusing) return st;

    if (st.focusEndAt && nowMs() >= st.focusEndAt) {
        const nextUsed = (st.sessionsUsed || 0) + 1;
        await setState({
            isFocusing: false,
            focusEndAt: 0,
            sessionsUsed: nextUsed
        });
        return { ...st, isFocusing: false, focusEndAt: 0, sessionsUsed: nextUsed };
    }
    return st;
}

async function handleUrl(tabId, url) {
    const st = await ensureFocusValidity();
    if (!st.isFocusing) return;

    // لا تحظر صفحة blocked نفسها
    if (url.startsWith(chrome.runtime.getURL("blocked.html"))) return;

    if (isBlockedUrl(url, st.blocklist)) {
        chrome.tabs.update(tabId, {
            url:
                chrome.runtime.getURL("blocked.html") +
                `?blocked=${encodeURIComponent(url)}`
        });
    }
}

// ✅ يدعم YouTube و SPA
chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (info.url) handleUrl(tabId, info.url);
});

chrome.webNavigation.onHistoryStateUpdated.addListener((d) => {
    if (d.frameId === 0) handleUrl(d.tabId, d.url);
});

chrome.webNavigation.onCommitted.addListener((d) => {
    if (d.frameId === 0) handleUrl(d.tabId, d.url);
});

// ✅ رسائل من الـ popup
chrome.runtime.onMessage.addListener((msg, _, send) => {
    (async () => {
        // START
        if (msg?.type === "START_FOCUS") {
            const st = await getState();

            // ✅ Paywall: غير Pro + استخدم جلستين أو أكثر
            if (!st.isPro && st.sessionsUsed >= TRIAL_SESSIONS_LIMIT) {
                send({
                    ok: false,
                    paywall: true,
                    sessionsUsed: st.sessionsUsed,
                    limit: TRIAL_SESSIONS_LIMIT
                });
                return;
            }

            const minutes = Math.max(1, Number(msg.minutes || 25));
            const endAt = nowMs() + minutes * 60 * 1000;

            await setState({
                isFocusing: true,
                focusEndAt: endAt,
                blocklist: st.blocklist?.length ? st.blocklist : DEFAULT_BLOCKLIST
            });

            send({
                ok: true,
                isFocusing: true,
                focusEndAt: endAt,
                sessionsUsed: st.sessionsUsed,
                limit: TRIAL_SESSIONS_LIMIT,
                isPro: st.isPro
            });
            return;
        }

        // STOP
        if (msg?.type === "STOP_FOCUS") {
            await setState({ isFocusing: false, focusEndAt: 0 });
            send({ ok: true });
            return;
        }

        // STATUS
        if (msg?.type === "GET_STATUS") {
            const st = await ensureFocusValidity();
            send({ ok: true, ...st, now: nowMs(), limit: TRIAL_SESSIONS_LIMIT });
            return;
        }

        // SET BLOCKLIST
        if (msg?.type === "SET_BLOCKLIST") {
            const list = Array.isArray(msg.list) ? msg.list : [];
            const cleaned = list
                .map((d) => String(d).trim().toLowerCase().replace(/^www\./, ""))
                .filter(Boolean);

            await setState({
                blocklist: cleaned.length ? cleaned : DEFAULT_BLOCKLIST
            });

            const st = await getState();
            send({ ok: true, blocklist: st.blocklist });
            return;
        }

        send({ ok: false, error: "Unknown message" });
    })();

    return true;
});
