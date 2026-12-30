importScripts('lib.js', 'watch.js');
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
// Each product is checked about once a day while Chrome is open, a few at a time.
chrome.runtime.onInstalled.addListener(() => { chrome.alarms.create('watch', { periodInMinutes: 60 }); WATCH.badge(); });
chrome.runtime.onStartup.addListener(async () => { if (!await chrome.alarms.get('watch')) chrome.alarms.create('watch', { periodInMinutes: 60 }); WATCH.badge(); });
chrome.alarms.onAlarm.addListener(async () => {
  const due = (await WATCH.all()).filter(w => Date.now() - w.tried > 22 * 36e5).sort((a, b) => a.tried - b.tried).slice(0, 4);
  for (const w of due) await WATCH.check(w);
});
