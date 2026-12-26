import { $, $$, h, fill, icon, toast, group, int, ms, duration, dateTime, confirmDialog } from './ds/ds.js';
import { api, connect, stream } from './ds/local.js';
import { PROVIDERS, SAMPLE_PROVIDERS, NAMES, score, rank, parseServers } from './lib/servers.js';

/* Compare --------------------------------------------------------------- */
const servers = [];
let running = null;
let ranked = [];
function choose(address, name, note, on) {
  if (servers.some((s) => s.address === address)) return;
  const box = h('input', { type: 'checkbox', checked: on, 'data-ip': address });
  servers.push({ address, name, box });
  $('#providers').append(
    h(
      'li',
      null,
      h(
        'label.check',
        null,
        box,
        h('span', null, name, h('small', null, h('span.mono', null, address), note && `, ${note.toLowerCase()}`)),
      ),
    ),
  );
}
$('#custom').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#custom-ip').value.trim();
  if (!/^[0-9a-f:.]{3,45}$/i.test(v)) {
    toast('Enter an IP address', 'warn');
    return;
  }
  choose(v, 'Custom server', '', true);
  $('#custom-ip').value = '';
});
function render(rows, final) {
  const top = Math.max(1, ...rows.map((r) => r.score.p95 ?? 0)) * 1.05;
  const pos = (v) => `${((v ?? 0) / top) * 100}%`;
  ranked = rank(rows);
  fill(
    $('#table'),
    h(
      'div.res.head',
      null,
      h('span'),
      h('span', null, 'Server'),
      h('span', null, 'Lowest to 95%, median marked'),
      h('span.v', null, 'Median'),
      h('span.v', { tip: 'First time each name was asked' }, 'First ask'),
      h('span.v', { tip: 'Same names asked again, usually answered from the server cache' }, 'Repeat'),
      h('span.v', { tip: 'Questions without an answer' }, 'Failed'),
      h('span'),
    ),
    ranked.map((r, i) =>
      h(
        `div.res${i === 0 && r.score.median !== null ? '.best' : ''}`,
        { 'data-ip': r.address },
        h('span.pos', null, i + 1),
        h('div', null, r.name, h('small.mono', null, r.address)),
        h(
          'div.track',
          {
            tip:
              r.score.median === null
                ? 'No replies'
                : `Lowest ${ms(r.score.min)}, median ${ms(r.score.median)}, 95% under ${ms(r.score.p95)}`,
          },
          r.score.median !== null && [
            h('div.range', {
              style: { left: pos(r.score.min), width: `calc(${pos(r.score.p95)} - ${pos(r.score.min)})` },
            }),
            h('div.mid', { style: { left: pos(r.score.median) } }),
          ],
        ),
        h('span.v.big', null, ms(r.score.median)),
        h('span.v', null, ms(r.score.first)),
        h('span.v', null, ms(r.score.repeat)),
        h(`span.v${r.score.failed ? '.bad' : ''}`, null, r.score.failed),
        final && r.score.median !== null
          ? h('button.btn.sm', { onclick: () => useServer(r.address) }, 'Use')
          : h('span'),
      ),
    ),
  );
}
$('#run').addEventListener('click', async () => {
  if (running) {
    running.abort();
    return;
  }
  const list = servers.filter((s) => s.box.checked);
  const names = parseServers($('#names').value);
  if (!list.length) {
    toast('Select at least one server', 'warn');
    return;
  }
  running = new AbortController();
  fill($('#run'), icon('stop'), 'Stop');
  $('#idle').hidden = true;
  $('#table').hidden = $('#progress').hidden = false;
  const rows = list.map((s) => ({ address: s.address, name: s.name, replies: [], score: score([]) }));
  let painted = 0;
  let complete = false;
  try {
    await stream(
      'benchmark',
      { servers: list.map((s) => s.address), names, rounds: 4, timeout: 1500 },
      (e) => {
        rows[e.server].replies.push(e);
        $('#progress i').style.width = `${(e.done / e.total) * 100}%`;
        complete = e.done === e.total;
        if (performance.now() - painted > 250) {
          painted = performance.now();
          for (const r of rows) r.score = score(r.replies);
          render(rows, false);
        }
      },
      running.signal,
    );
  } catch (e) {
    if (e.name !== 'AbortError') toast(e.message, 'bad');
  }
  for (const r of rows) r.score = score(r.replies);
  render(rows, complete);
  running = null;
  $('#progress').hidden = true;
  fill($('#run'), icon('play'), complete ? 'Test again' : 'Start test');
  document.body.dataset.tested = String(complete);
});

/* Settings -------------------------------------------------------------- */
let providers = PROVIDERS;
const preset = (address) => providers.find((p) => p.v4.includes(address) || p.v6.includes(address));
let wanted = null;
function useServer(address) {
  wanted = address;
  tab('settings');
}
const describe = (a) => {
  const fixed = [...a.static4, ...a.static6];
  return fixed.length ? 'Set by hand' : 'Automatic from the network';
};
async function loadAdapters() {
  const box = $('#adapters');
  let list;
  try {
    list = await api('adapters');
  } catch (e) {
    fill(box, h('div.empty', null, h('p', null, e.message)));
    return;
  }
  list.sort((a, b) => b.online - a.online);
  fill(
    box,
    list.length
      ? list.map((a) => adapter(a))
      : h(
          'div.empty',
          null,
          h('h2', null, 'No connected network adapter'),
          h('p', null, 'Connect to a network, then open this page again.'),
        ),
  );
}
function adapter(a) {
  const field = h('input.input', {
    'aria-label': 'DNS servers',
    placeholder: '1.1.1.1, 1.0.0.1',
    autocomplete: 'off',
    spellcheck: 'false',
    style: { width: '420px', 'max-width': '100%' },
  });
  const v6 = a.servers.some((s) => s.includes(':'));
  const pick = (list, button) => {
    field.value = list.join(', ');
    for (const b of $$('button', choices)) b.setAttribute('aria-pressed', String(b === button));
  };
  const choices = h(
    'div.choices',
    null,
    providers.map((p) => {
      const b = h(
        'button',
        {
          type: 'button',
          'aria-pressed': 'false',
          'data-provider': p.id,
          onclick: () => pick([...p.v4, ...(v6 ? p.v6 : [])], b),
        },
        p.name,
        h('small', null, p.note),
      );
      return b;
    }),
  );
  if (wanted && a.online) {
    const p = preset(wanted);
    if (p) pick([...p.v4, ...(v6 ? p.v6 : [])], $(`[data-provider="${p.id}"]`, choices));
    else field.value = wanted;
    wanted = null;
  }
  return h(
    'article.adapter',
    { 'data-adapter': a.id },
    h(
      'header',
      null,
      icon(a.kind === 'Wi-Fi' ? 'wifi' : 'ethernet'),
      h('h2', null, a.name),
      a.online ? h('span.tagline.ok', null, 'Connected') : h('span.tagline', null, 'No gateway'),
    ),
    h(
      'dl.now',
      null,
      h(
        'div',
        null,
        h('dt', null, 'DNS servers in use'),
        h(
          'dd',
          null,
          a.servers.map((s) => h('div', null, s, preset(s) && h('span.muted', null, ` ${preset(s).name}`))),
        ),
      ),
      h('div', null, h('dt', null, 'Source'), h('dd', { style: { 'font-family': 'var(--sans)' } }, describe(a))),
      a.original &&
        h(
          'div',
          null,
          h('dt', null, `Original, saved ${dateTime(a.original.saved)}`),
          h('dd', null, a.original.servers.length ? a.original.servers.map((s) => h('div', null, s)) : 'Automatic'),
        ),
    ),
    choices,
    h(
      'form',
      {
        onsubmit: (e) => {
          e.preventDefault();
          change(a, parseServers(field.value));
        },
      },
      h('label.field', null, h('span', null, 'Servers to use'), field),
      h('button.btn.primary', null, 'Review change'),
      a.original &&
        h(
          'button.btn',
          { type: 'button', 'data-restore': '', onclick: () => change(a, a.original.servers, true) },
          icon('undo'),
          'Restore original',
        ),
    ),
  );
}
async function change(a, list, restore = false) {
  if (!list.length && !restore) {
    toast('Choose a provider or enter a server', 'warn');
    return;
  }
  let plan;
  try {
    plan = await api('plan', { id: a.id, servers: list });
  } catch (e) {
    toast(e.message, 'bad');
    return;
  }
  const ok = await confirmDialog({
    title: restore ? 'Restore the original DNS settings?' : `Change DNS for ${a.name}?`,
    body: [
      h(
        'dl.diff',
        null,
        h('dt', null, 'Now'),
        h('dd', null, a.servers.join(', ') || 'None'),
        h('dt', null, 'After'),
        h('dd', null, list.join(', ') || 'Automatic from the network'),
      ),
      h('p', null, 'Windows asks for administrator permission and runs exactly this:'),
      h('pre', null, plan.command),
      !restore &&
        h('p.small', null, 'The current settings are saved first, so you can restore them here at any time.'),
    ],
    confirm: restore ? 'Restore' : 'Change DNS',
  });
  if (!ok) return;
  try {
    await api(restore ? 'restore' : 'apply', restore ? { id: a.id } : { id: a.id, servers: list });
    toast(restore ? 'Original settings restored' : 'DNS servers changed');
  } catch (e) {
    toast(e.message, 'bad');
  }
  await loadAdapters();
}

/* Cache ----------------------------------------------------------------- */
let cache = [];
function drawCache() {
  const q = $('#cache-q').value.trim().toLowerCase();
  const rows = cache.filter((e) => !q || e.name.toLowerCase().includes(q) || e.data.toLowerCase().includes(q));
  $('#cache-count').textContent =
    `${int(rows.length)} of ${int(cache.length)} entries. Windows keeps these answers until their time runs out.`;
  fill(
    $('#cache-rows'),
    rows
      .slice(0, 1000)
      .map((e) =>
        h(
          'tr',
          null,
          h('td', null, e.name),
          h('td', null, e.type),
          h('td', null, e.missing ? h('span.muted', null, 'Remembered as missing') : e.data),
          h('td.r', null, e.missing ? '-' : duration(e.ttl)),
        ),
      ),
  );
}
async function loadCache() {
  $('#cache-count').textContent = 'Reading the cache';
  try {
    cache = await api('cache');
    drawCache();
  } catch (e) {
    $('#cache-count').textContent = e.message;
  }
}
$('#cache-q').addEventListener('input', drawCache);
$('#cache-load').addEventListener('click', loadCache);
$('#cache-clear').addEventListener('click', async () => {
  if (
    !(await confirmDialog({
      title: 'Clear the DNS cache?',
      body: h(
        'p',
        null,
        'Windows forgets saved answers and asks again when needed. The next visit to each site can be slightly slower. This cannot be undone, and nothing else changes.',
      ),
      confirm: 'Clear cache',
    }))
  )
    return;
  try {
    await api('clear-cache');
    toast('DNS cache cleared');
    await loadCache();
  } catch (e) {
    toast(e.message, 'bad');
  }
});

const show = group($('#nav'), 'aria-selected', (v) => {
  for (const id of ['compare', 'settings', 'cache']) $(`#${id}`).hidden = id !== v;
  if (v === 'settings') loadAdapters();
  if (v === 'cache') loadCache();
});
const tab = (v) => show(v);
show('compare');
if ((await connect()).sample) providers = SAMPLE_PROVIDERS;
$('#names').value = NAMES.join('\n');
for (const a of await api('current')) choose(a, preset(a)?.name ?? 'Current server', 'in use now', true);
for (const p of providers) choose(p.v4[0], p.name, p.note, true);
document.body.dataset.ready = 'true';
