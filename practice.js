// Practice mode: try the app with a copy of your data. Localhost only, with ?practice=1 in the address.
// Loads after the Firebase SDK and before app.js. It removes the SDK, so nothing can reach the real
// database, and gives every storage key its own name.
function isPracticeUrl(hostname, search) {
  return ['localhost', '127.0.0.1'].includes(hostname) && new URLSearchParams(search).get('practice') === '1';
}
const PRACTICE_MODE = typeof window !== 'undefined' && isPracticeUrl(window.location.hostname, window.location.search);
function practiceKey(key) { return PRACTICE_MODE ? 'practice_' + key : key; }

function practiceBanner() {
  const el = document.createElement('div');
  el.id = 'practice-banner';
  el.innerHTML = `<strong>Practice copy</strong> <span>Nothing here changes your real campaigns.</span>
    <label class="btn btn-sm">Load exported file<input type="file" id="practice-file" accept=".json" onchange="importData(event)" style="display:none"></label>`;
  document.body.append(el);
}
if (PRACTICE_MODE) {
  window.firebase = undefined;
  document.addEventListener('DOMContentLoaded', practiceBanner);
}
if (typeof module !== 'undefined') module.exports = { isPracticeUrl };
