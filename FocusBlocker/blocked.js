const p = new URLSearchParams(location.search);
document.getElementById("url").textContent = p.get("blocked") || "";

async function refresh() {
    const r = await chrome.runtime.sendMessage({ type: "GET_STATUS" });
    if (r.isFocusing)
        document.getElementById("time").textContent =
            "⏳ باقي: " + ((r.focusEndAt - r.now) / 1000 | 0) + " ثانية";
    else
        document.getElementById("time").textContent =
            "✅ انتهى وقت التركيز";
}

refresh();
setInterval(refresh, 1000);