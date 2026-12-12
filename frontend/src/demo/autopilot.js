/*
 * Demo autopilot: walks through the main GoBnB flows by itself, with a visible
 * "finger" and captions, so a screen recording can be made on the iOS Simulator
 * for App Review. Only included when the app is built with
 * REACT_APP_DEMO_AUTOPILOT=1 (never in store builds).
 */
/* eslint-disable no-await-in-loop */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SPEED = 1;
const pause = (ms) => sleep(ms * SPEED);

let finger;
let caption;

function setupOverlay() {
  finger = document.createElement('div');
  Object.assign(finger.style, {
    position: 'fixed', width: '34px', height: '34px', borderRadius: '50%', zIndex: 2147483647,
    background: 'rgba(30,30,30,0.35)', border: '2px solid rgba(255,255,255,0.9)', pointerEvents: 'none',
    left: '50%', top: '60%', transform: 'translate(-50%,-50%)', transition: 'left .45s ease, top .45s ease, transform .15s',
    boxShadow: '0 2px 8px rgba(0,0,0,.3)',
  });
  caption = document.createElement('div');
  Object.assign(caption.style, {
    position: 'fixed', left: '10px', right: '10px', bottom: 'calc(env(safe-area-inset-bottom) + 86px)', zIndex: 2147483646,
    background: 'rgba(20,20,20,0.86)', color: '#fff', font: '600 14px/1.35 -apple-system, system-ui, sans-serif',
    padding: '9px 12px', borderRadius: '12px', pointerEvents: 'none', textAlign: 'center',
  });
  document.body.appendChild(finger);
  document.body.appendChild(caption);
}

function say(text) {
  if (caption) caption.textContent = text;
  // eslint-disable-next-line no-console
  console.log('[autopilot]', text);
}

const visible = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const s = window.getComputedStyle(el);
  return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
};

function q(selector) {
  const all = [...document.querySelectorAll(selector)];
  return all.find(visible) || null;
}

function byText(text, tags = 'button,a,[role=button],[role=menuitem],[role=tab],label,span,div') {
  const want = text.toLowerCase();
  const els = [...document.querySelectorAll(tags)].filter(visible);
  // prefer the smallest element whose own text matches
  const hits = els.filter((e) => (e.innerText || '').trim().toLowerCase() === want);
  if (hits.length) return hits[hits.length - 1];
  const part = els.filter((e) => (e.innerText || '').trim().toLowerCase().startsWith(want) && (e.innerText || '').length < want.length + 40);
  return part.length ? part[part.length - 1] : null;
}

async function waitFor(fn, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const v = typeof fn === 'string' ? q(fn) : fn();
    if (v) return v;
    await sleep(250);
  }
  return null;
}

async function moveTo(el) {
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  await pause(500);
  const r = el.getBoundingClientRect();
  finger.style.left = `${r.left + r.width / 2}px`;
  finger.style.top = `${r.top + r.height / 2}px`;
  await pause(550);
}

async function tap(target, timeout = 15000) {
  const el = typeof target === 'string' ? await waitFor(target, timeout) : target;
  if (!el) throw new Error(`not found: ${target}`);
  await moveTo(el);
  finger.style.transform = 'translate(-50%,-50%) scale(0.7)';
  await pause(150);
  const r = el.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerType: 'mouse', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointerdown', opts));
  el.dispatchEvent(new MouseEvent('mousedown', opts));
  el.dispatchEvent(new PointerEvent('pointerup', opts));
  el.dispatchEvent(new MouseEvent('mouseup', opts));
  el.click();
  finger.style.transform = 'translate(-50%,-50%) scale(1)';
  await pause(700);
  return el;
}

async function tapText(text, tags, timeout = 15000) {
  const el = await waitFor(() => byText(text, tags), timeout);
  if (!el) throw new Error(`text not found: ${text}`);
  return tap(el);
}

const setValue = (el, value) => {
  const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

async function type(target, text) {
  const el = typeof target === 'string' ? await waitFor(target) : target;
  if (!el) throw new Error(`input not found: ${target}`);
  await tap(el);
  el.focus();
  let v = '';
  for (const ch of text) {
    v += ch;
    setValue(el, v);
    await sleep(70 * SPEED);
  }
  await pause(400);
}

function go(path) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

async function scrollPage(px, steps = 4) {
  for (let i = 0; i < steps; i += 1) {
    window.scrollBy({ top: px / steps, behavior: 'smooth' });
    await pause(450);
  }
}

async function closeDialogs() {
  for (let i = 0; i < 3 && q('[role=dialog]'); i += 1) {
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await pause(600);
  }
}

async function dismissCookies() {
  const b = q('[data-testid=consent-necessary]');
  if (b) await tap(b);
}

async function step(name, fn, optional = false) {
  try {
    await fn();
  } catch (e) {
    say(`(${name}: ${e.message})`);
    // eslint-disable-next-line no-console
    console.warn('[autopilot] step failed', name, e);
    await pause(1500);
    if (!optional) throw e;
  }
}

async function pickDates() {
  const min = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  for (let i = 0; i < 3; i += 1) {
    const days = [...document.querySelectorAll('[data-testid^="day-"]')]
      .filter((d) => visible(d) && !d.disabled && d.dataset.testid.slice(4) >= min);
    for (let k = 0; k + 2 < days.length; k += 1) {
      const a = days[k].dataset.testid.slice(4);
      const c = days[k + 2].dataset.testid.slice(4);
      if ((new Date(c) - new Date(a)) / 864e5 === 2) {
        await tap(days[k]);
        const again = q(`[data-testid="day-${c}"]`);
        if (again && !again.disabled) { await tap(again); return; }
      }
    }
    const next = q('[aria-label="Next month"]');
    if (!next) break;
    await tap(next);
  }
  throw new Error('no free dates');
}

export async function runAutopilot({ city = 'Goa' } = {}) {
  if (window.__autopilotStarted) return;
  window.__autopilotStarted = true;
  await sleep(2500);
  setupOverlay();
  if (sessionStorage.getItem('autopilot_deleting')) {
    sessionStorage.removeItem('autopilot_deleting');
    say('Account deleted: the app is back at the start. Thanks for reviewing GoBnB!');
    await pause(6000);
    say('Demo finished');
    window.__autopilotDone = true;
    return;
  }
  const phone = `9${String(Date.now()).slice(-9)}`;

  say('GoBnB: book homestays and villas in India');
  await pause(2500);

  await step('signup', async () => {
    say('1. Sign up with a mobile number (demo OTP)');
    await tap('[data-testid=welcome-phone]');
    await dismissCookies();
    await type('[data-testid=otp-phone]', phone);
    await tap('[data-testid=otp-send]');
    await waitFor('[data-testid=otp-demo]');
    say('1. Enter the one-time code');
    await type('[data-testid=otp-code]', (q('[data-testid=otp-demo] b')?.textContent || '').trim());
    await tap('[data-testid=otp-verify]');
    const nameBox = await waitFor('#otp-name', 8000);
    if (nameBox) {
      say('1. New account: add your name');
      await type(nameBox, 'Demo Guest');
      await tap('[data-testid=otp-verify]');
    }
    await waitFor(() => !q('[data-testid=otp-verify]'), 15000);
    await pause(1500);
  });

  await step('search', async () => {
    say(`2. Search for a stay in ${city}`);
    go('/');
    await dismissCookies();
    await tap('[data-testid=mobile-search-open]');
    await tap('[data-testid=m-where-open]');
    await type('[data-testid=m-where-input]', city);
    await pause(1200);
    await tap('[data-testid=suggest-item]');
    say('2. Pick dates and guests');
    const chips = await waitFor(() => [...document.querySelectorAll('[data-testid=mobile-search-sheet] .scrollbar-hide button')].filter(visible));
    if (chips && chips.length) await tap(chips[Math.min(1, chips.length - 1)]);
    await tap('[data-testid=mobile-search-submit]');
    await pause(2500);
  });

  await step('listing', async () => {
    say('3. Open a listing: photos, amenities, reviews, house rules');
    let card = await waitFor('[data-testid=listing-card]', 10000);
    if (!card) { go('/explore'); card = await waitFor('[data-testid=listing-card]', 15000); }
    await tap(card);
    await pause(2500);
    await scrollPage(900);
    await scrollPage(900);
    await pause(800);
  });

  await step('report-listing', async () => {
    say('4. Report content: every listing, review and message has "Report"');
    const rep = await waitFor('[data-testid=report-review]', 2000) || await waitFor('[data-testid=report-listing]');
    await tap(rep);
    await tapText('Fake or misleading', 'span,label');
    await type('[role=dialog] textarea', 'Demo report for App Review');
    await tap('[data-testid=report-submit]');
    say('4. Report sent to the GoBnB team (reviewed within 24 hours)');
    await pause(2500);
  }, true);

  await step('book', async () => {
    say('5. Reserve and pay (demo payment, no real money)');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await pause(800);
    await tap('[data-testid=mobile-reserve]');
    await pause(1200);
    const ci = await waitFor('[data-testid=book-check-in]', 5000);
    if (ci && /add date/i.test(ci.innerText)) {
      say('5. Choose check-in and check-out dates');
      await tap(ci);
      await pickDates();
    }
    const reserve = await waitFor(() => q('[role=dialog] #reserve-button') || q('#reserve-button'));
    await tap(reserve);
    await pause(2000);
    const pay = await waitFor('[data-testid=pay-button]', 20000);
    await scrollPage(400, 2);
    await tap(pay);
    await pause(3000);
    say('5. Booking request sent to the host');
    await pause(1500);
  });

  await step('chat', async () => {
    say('6. Message the host from Trips');
    const trips = q('[data-testid=view-trips]');
    if (trips) await tap(trips); else go('/dashboard');
    await pause(2000);
    await tapText('Message host', 'button,a', 15000);
    const box = await waitFor('input[placeholder="Type a message..."]', 15000);
    await type(box, 'Hi! What time is check-in?');
    await tap(box.form.querySelector('button[type=submit]'));
    await pause(1500);
  });

  await step('block', async () => {
    say('7. Block a user: chat menu > Block');
    await tap('[data-testid=chat-safety-menu]');
    await tap('[data-testid=chat-block-user]');
    await tap('[data-testid=chat-block-confirm]');
    await pause(2000);
    say('7. Blocked: they cannot message you. Unblock any time from Profile');
    await pause(2000);
    await tap('[data-testid=chat-safety-menu]');
    await tap('[data-testid=chat-report-user]');
    say('7. Users can also be reported from the chat');
    await tapText('Harassment or threats', 'span,label');
    await tap('[data-testid=report-submit]');
    await pause(2000);
  }, true);

  await step('cancel', async () => {
    await closeDialogs();
    say('8. Cancel the trip (refund by cancellation policy)');
    go('/dashboard');
    await pause(2000);
    await tapText('Cancel', 'button', 10000);
    await pause(1500);
    await tapText('Cancel booking', 'button', 10000);
    await pause(2500);
  }, true);

  await step('delete', async () => {
    await closeDialogs();
    say('9. Delete account: Profile > Account > Delete my account');
    go('/dashboard?tab=profile');
    await pause(1500);
    const acc = byText('Account', 'button,[role=tab]');
    if (acc) await tap(acc);
    await pause(1200);
    await tapText('Delete my account', 'button');
    await type('#del-confirm', 'DELETE');
    sessionStorage.setItem('autopilot_deleting', '1');
    await tapText('Delete account permanently', 'button');
    await waitFor(() => !q('#del-confirm'), 10000);
    await pause(2500);
    if (q('#del-confirm')) throw new Error('account was not deleted');
    say('Account deleted. Thanks for reviewing GoBnB!');
    await pause(4000);
  }, true);

  say('Demo finished');
  window.__autopilotDone = true;
}
