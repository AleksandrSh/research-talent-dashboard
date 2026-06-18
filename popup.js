const candidateName = document.querySelector("#candidateName");
const statusEl = document.querySelector("#status");
const useSelection = document.querySelector("#useSelection");
const openDashboard = document.querySelector("#openDashboard");

async function getSelectedText() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return "";

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => window.getSelection().toString().trim()
  });

  return result || "";
}

useSelection.addEventListener("click", async () => {
  statusEl.textContent = "";
  try {
    const text = await getSelectedText();
    if (!text) {
      statusEl.textContent = "No highlighted text found.";
      return;
    }
    candidateName.value = text;
  } catch {
    statusEl.textContent = "Could not read highlighted text on this page.";
  }
});

openDashboard.addEventListener("click", () => {
  const name = candidateName.value.trim();
  const path = name
    ? `dashboard.html?mode=candidate&name=${encodeURIComponent(name)}`
    : "dashboard.html";
  const url = chrome.runtime.getURL(path);
  chrome.tabs.create({ url });
});
