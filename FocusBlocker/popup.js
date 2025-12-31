// popup.js

const PAYMENT_URL = "https://your-payment-link.com"; // غيّره لاحقًا

const $ = (id) => document.getElementById(id);
let timer = null;

function mmss(ms) {
    const s = Math.max(0, (ms / 1000) | 0);
    const m = ((s / 60) | 0).toString().padStart(2, "0");
    const r = (s % 60).toString().padStart(2, "0");
    return `${m}:${r}`;
}

function setUI(r) {
    $("status").textContent = r.isFocusing ? "Focusing" : "Not focusing";
    $("status").className = "pill " + (r.isFocusing ? "on" : "off");

    $("timeLeft").textContent = r.isFocusing
        ? `Time left: ${mmss(r.focusEndAt - r.now)}`
        : "";

    // ✅ معلومات التجربة
    if (!r.isPro) {
        const left = Math.max(0, r.limit - r.sessionsUsed);
        $("trialInfo").textContent = `Trial sessions left: ${left} / ${r.limit}`;
    } else {
        $("trialInfo").textContent = `Pro: Active ✅`;
    }

    $("blocklist").value = (r.blocklist || []).join("\n");
}

async function refresh() {
    const r = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
    if (r?.ok) setUI(r);
}

$("start").onclick = async () => {
    const res = await chrome.runtime.sendMessage({
        type: "START_FOCUS",
        minutes: +$("minutes").value || 25
    });

    // ✅ انتهت التجربة
    if (res?.paywall) {
        alert(
            `🔒 انتهت التجربة المجانية\n\nاستخدمت: ${res.sessionsUsed}/${res.limit} جلسات\nفعّل النسخة الكاملة للمتابعة.`
        );
        window.open(PAYMENT_URL, "_blank");
        return;
    }

    refresh();
};

$("stop").onclick = async () => {
    await chrome.runtime.sendMessage({ type: "STOP_FOCUS" });
    refresh();
};

$("saveList").onclick = async () => {
    await chrome.runtime.sendMessage({
        type: "SET_BLOCKLIST",
        list: $("blocklist").value.split("\n")
    });
    refresh();
};

refresh();
timer = setInterval(refresh, 1000);
