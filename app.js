import { ack, fetchIncidents } from './api.js';

const list = document.querySelector('[data-testid="incident-list"]');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const error = document.querySelector('#board-error');
const rows = new Map();
const locale = navigator.language;
const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit' });
const dayFirst = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '))
  .has(new Intl.Locale(locale).maximize().region);
let refreshing = false;

function formatTime(value) {
  const instant = new Date(value);
  if (!dayFirst) return date.format(instant) + ' ' + time.format(instant);
  const parts = date.formatToParts(instant);
  const day = parts.find((part) => part.type === 'day').value;
  const month = parts.find((part) => part.type === 'month').value;
  return day + '/' + month + ' ' + time.format(instant);
}

function showError(message) {
  error.textContent = message;
  error.hidden = !message;
}

function upsert(incident) {
  let row = rows.get(incident.id);
  if (!row) {
    const element = document.createElement('li');
    element.dataset.testid = 'incident-row';
    element.dataset.id = incident.id;
    element.innerHTML = '<span class="id"></span><span class="sev"></span><span class="what"></span><time></time><button type="button" data-testid="ack">Ack</button>';
    const button = element.querySelector('button');
    button.setAttribute('aria-label', 'Ack ' + incident.id);
    button.addEventListener('click', async () => {
      button.disabled = true;
      showError('');
      try {
        await ack(incident.id);
        const mark = document.createElement('span');
        mark.dataset.testid = 'acked';
        mark.setAttribute('role', 'status');
        mark.textContent = 'Acked';
        button.replaceWith(mark);
      } catch {
        button.disabled = false;
        showError('Could not acknowledge ' + incident.id + '. Try again.');
      }
    });
    row = { element, openedAt: incident.openedAt };
    rows.set(incident.id, row);
  }

  row.openedAt = incident.openedAt;
  row.element.className = 'row ' + incident.severity;
  row.element.querySelector('.id').textContent = incident.id;
  row.element.querySelector('.sev').textContent = incident.severity;
  row.element.querySelector('.what').textContent = [incident.service, incident.region, incident.summary].join(' · ');
  const timestamp = row.element.querySelector('time');
  timestamp.dateTime = incident.openedAt;
  timestamp.textContent = formatTime(incident.openedAt);
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const page = await fetchIncidents();
    for (const incident of page.incidents) upsert(incident);
    const sorted = [...rows.values()].sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
    for (const [index, row] of sorted.entries()) {
      if (list.children[index] !== row.element) list.insertBefore(row.element, list.children[index] ?? null);
    }
    loader.hidden = true;
    list.hidden = !rows.size;
    empty.hidden = Boolean(rows.size);
    if (error.textContent === 'Could not refresh incidents. Retrying…') showError('');
  } catch {
    showError('Could not refresh incidents. Retrying…');
  } finally {
    refreshing = false;
  }
}

void refresh();
setInterval(refresh, 2000);
