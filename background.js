// 点「立即学习」会新开外部课件标签，几秒后把焦点切回北森标签，保证学习时长在北森页累计。
// 只处理 http(s) 外部课件页，不抢 chrome:// 等用户自己开的标签。
chrome.tabs.onCreated.addListener((tab) => {
  if (!tab.openerTabId) return;
  chrome.tabs.get(tab.openerTabId, (opener) => {
    if (chrome.runtime.lastError || !opener || !opener.url) return;
    if (!opener.url.includes('cloud.italent.cn')) return;
    setTimeout(() => {
      chrome.tabs.get(tab.id, (created) => {
        if (chrome.runtime.lastError || !created || !created.url) return;
        if (!/^https?:/.test(created.url) || created.url.includes('cloud.italent.cn')) return;
        chrome.tabs.update(opener.id, { active: true }, () => void chrome.runtime.lastError);
        if (opener.windowId) chrome.windows.update(opener.windowId, { focused: true }, () => void chrome.runtime.lastError);
      });
    }, 4000);
  });
});
