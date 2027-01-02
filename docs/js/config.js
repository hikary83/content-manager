/* Public configuration only. Never put API keys in this file.
 * v2.9.0: the server needs a login. The session token lives in this browser only (localStorage when 「로그인 유지」, else sessionStorage). */
window.HIKARY_CONFIG = Object.freeze({ version: '3.20.1', apiUrl: 'https://script.google.com/macros/s/AKfycbzN9mw2OKRKHdEYjUCqv3sYOsp5LPKRLhBP7yR_8pwfK3j1FKY-4eUc5hdG6FOLov1z/exec' });

window.HikaryApi = (() => {
  const endpoint = window.HIKARY_CONFIG.apiUrl;
  const pending = new Set();
  const KEY = 'hikary-session';
  const LONG = 'hikary-longforms'; // v3.20.0: the last 롱폼 list, kept beside the session and gone with it (logout, ended session, new login)
  // Storage can be missing or blocked (private window, tests); then the session simply is not kept.
  function token() { try { return localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || ''; } catch { return ''; } }
  function keepToken(value, keep) {
    try { for (const store of [localStorage, sessionStorage]) { store.removeItem(KEY); store.removeItem(LONG); } if (value) (keep ? localStorage : sessionStorage).setItem(KEY, value); } catch {}
  }
  function keepLongforms(data) { try { const store = [localStorage, sessionStorage].find(one => one.getItem(KEY)); store?.setItem(LONG, JSON.stringify(data)); } catch {} }
  function keptLongforms() { try { return token() ? JSON.parse(localStorage.getItem(LONG) || sessionStorage.getItem(LONG)) : null; } catch { return null; } }
  // v3.15.1: Google sometimes never runs a call, or never sends its answer back — 2026-12-04, 6 of 16 reads stuck past 90 s while the
  // script itself always took 1–6 s. Reads wait 20 s and go again, 3 tries (60 s at most, as before). Writes, 「게시」 and the Coupang
  // calls still go once with 60 s, so nothing is done twice and no Coupang call is spent twice.
  const READS = ['status', 'list', 'requests', 'studies', 'longforms', 'longform', 'longformDoc', 'sotong', 'longformUpload'];
  const again = error => Object.assign(error, { again: true }); // no answer, a 5xx or an unreadable page: worth another try
  async function send(action, payload, requestId, session, wait) {
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST', redirect: 'follow', credentials: 'omit',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload, requestId, ...(session ? { token: session } : {}) }),
        signal: AbortSignal.timeout(wait)
      });
    } catch (error) { throw again(error); }
    if (!response.ok) { const error = new Error(`서버 응답 오류 (${response.status})`); throw response.status >= 500 ? again(error) : error; }
    try { return await response.json(); }
    catch (error) { throw again(error.name === 'TimeoutError' ? error : new Error('웹앱 응답을 읽지 못했어요. 배포 주소와 접근 설정을 확인해주세요.')); }
  }
  async function request(action, payload = {}) {
    const requestId = crypto.randomUUID();
    const startedAt = performance.now();
    const session = token();
    const tries = READS.includes(action) ? 3 : 1;
    pending.add(requestId);
    try {
      let result;
      for (let attempt = 1; ; attempt++) {
        try { result = await send(action, payload, requestId, session, tries > 1 ? 20000 : 60000); break; }
        catch (error) { if (!error.again || attempt >= tries) throw error; await new Promise(done => setTimeout(done, 1000)); }
      }
      if (!result.ok) {
        const error = new Error(result.error || '처리에 실패했어요.');
        // The session ended (logged out elsewhere, 90 days unused): forget it and let the page show the login screen.
        // v3.20.0: only the session this call was sent with — a late answer to an old one must not end a new login.
        if (result.auth) { error.auth = true; if (token() === session) { keepToken(''); window.dispatchEvent?.(new Event('hikary-login')); } }
        throw error;
      }
      return result.data;
    } catch (error) {
      if (error.name === 'TimeoutError') throw new Error(['save', 'delete', 'publish', 'longformPublish'].includes(action) ? '응답이 늦어요. 새로고침해서 반영됐는지 확인한 뒤 다시 시도해주세요.' : '응답 시간이 초과됐어요. 잠시 후 다시 시도해주세요.');
      throw error;
    } finally {
      pending.delete(requestId);
      console.info('[HIKARY]', { action, requestId, elapsedMs: Math.round(performance.now() - startedAt) });
    }
  }
  async function login(id, password, keep) { const result = await request('login', { id, password }); keepToken(result.token, keep); return result; }
  async function logout(all = false) { try { await request('logout', { all }); } finally { keepToken(''); } }
  return { request, login, logout, keepLongforms, keptLongforms, hasSession: () => !!token(), isBusy: () => pending.size > 0 };
})();
