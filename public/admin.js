const byId = (id) => document.getElementById(id);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const time = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const filters = byId('order-filters');
const review = byId('review-dialog');
const detailsDialog = byId('order-detail-dialog');
let currentTab = 'orders';
let page = 1;
let paging = false;
let ticket = 0;
let paymentAction;
let staffRole;
let activityFilter;

function node(tag, text, className) {
  const result = document.createElement(tag);
  if (text !== undefined) result.textContent = text;
  if (className) result.className = className;
  return result;
}
function action(text, handler, primary = false) {
  const button = node('button', text, primary ? '' : 'secondary');
  button.type = 'button';
  button.addEventListener('click', () => withButton(button, handler));
  return button;
}
async function withButton(button, handler) {
  if (button.disabled) return;
  button.disabled = true;
  try { await handler(); }
  catch (error) {
    if (error.status === 401) showLogin('Your session expired. Sign in again.');
    else setMessage(review.open ? 'review-error' : detailsDialog.open ? 'order-detail-message' : 'admin-message', error.message);
  } finally { button.disabled = false; }
}
function setMessage(id, message = '') {
  const element = byId(id);
  element.hidden = !message;
  element.textContent = message;
}

async function api(path, payload) {
  const response = await fetch('/api/admin/' + path, payload === undefined ? undefined : {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Please try again.'), { status: response.status });
  return result;
}

function showLogin(message = '') {
  ticket++;
  if (review.open) review.close();
  if (detailsDialog.open) detailsDialog.close();
  byId('loading').hidden = true;
  byId('dashboard').hidden = true;
  for (const id of ['order-list', 'mail-list', 'audit-list', 'activity-summary-list', 'review-fields']) byId(id).replaceChildren();
  activityFilter = undefined;
  filters.reset();
  page = 1;
  paymentAction = undefined;
  byId('login-panel').hidden = false;
  byId('login-form').reset();
  setMessage('login-message', message);
  byId('passphrase').focus();
}

async function refreshDashboard({ initial = false } = {}) {
  const overview = await api('overview');
  byId('loading').hidden = true;
  byId('login-panel').hidden = true;
  byId('dashboard').hidden = false;
  byId('admin-preview').hidden = !overview.demo;
  byId('mail-paused').hidden = !overview.mailPaused;
  byId('mail-paused').textContent = overview.launchHold
    ? 'Launch setup is in progress. Registration, workshop booking and outgoing email are paused.'
    : 'Outgoing email is paused on this host.';
  staffRole = overview.role;
  const owner = staffRole === 'owner';
  const checkin = staffRole === 'checkin';
  const payments = staffRole === 'payments';
  byId('staff-identity').textContent = overview.user + ' · ' +
    { owner: 'Owner', payments: 'Payment reviewer', checkin: 'Check-in staff' }[staffRole];
  byId('export-roster').hidden = !owner;
  byId('registration-controls').hidden = !owner;
  byId('view-filter').hidden = checkin;
  const view = filters.elements.view;
  for (const option of view.options) option.hidden = payments && !['review', 'paid'].includes(option.value);
  if (payments && view.selectedOptions[0]?.hidden) view.value = 'review';
  if (initial && !checkin && overview.review === 0) view.value = owner ? 'all' : 'paid';
  document.querySelector('[data-tab=orders]').textContent = payments ? 'Payments' : 'Orders & check-in';
  byId('orders-heading').textContent = payments ? 'Payment verification' : 'Orders & check-in';
  byId('orders-heading').nextElementSibling.textContent = payments
    ? 'Review submitted UPI payments and look up paid orders.'
    : 'Review UPI payments and check in verified attendees.';
  filters.elements.q.placeholder = checkin ? 'Name or attendee ID' : 'Name, email, attendee ID, or UTR';
  document.querySelector('[data-tab=audit]').hidden = !owner;
  document.querySelector('[data-tab=activity-summary]').hidden = !owner;
  const mailButton = document.querySelector('[data-tab=mail]');
  mailButton.hidden = !owner;
  const metrics = checkin ? [['Paid summit attendees', overview.summitPaid], ['Checked in', overview.checkedIn]]
    : payments ? [['Needs review', overview.review], ['Recorded payments', money.format(overview.received / 100)]] : [
    ['Basic participants paid', overview.summitPaid + ' / ' + overview.registrations],
    ['Needs review', overview.review], ['Activity bookings paid', overview.workshopPaid + overview.eventPaid],
    ['Checked in', overview.checkedIn], ['Recorded payments', money.format(overview.received / 100)],
  ];
  byId('metrics').replaceChildren(...metrics.map(([label, value]) => {
    const card = node('div', undefined, 'metric');
    card.append(node('span', label), node('strong', value));
    return card;
  }));
  const controls = owner ? Object.entries({ summit: 'Basic Registration', workshops: 'Events & Workshops' }).map(([key, label]) => {
    const open = overview.controls[key];
    const button = action(label + (open ? ' open · Pause' : ' paused · Reopen'), async () => {
      await change('controls', { name: key, open: !open });
    });
    if (overview.launchHold) {
      button.disabled = true;
      button.textContent = label + ' closed for setup';
    }
    return button;
  }) : [];
  byId('controls').replaceChildren(...controls);
  if (owner) mailButton.textContent = 'Email queue' + (overview.mail.issues ? ' (' + overview.mail.issues + ' need attention)' : '');
}

async function change(path, body) {
  const result = await api(path, body);
  setMessage('admin-message', result.message);
  await Promise.all([refreshDashboard(), refreshView()]);
}

function empty(container, text) {
  container.replaceChildren(node('p', text, 'empty'));
}

function paymentReference(utr) {
  const row = node('div', undefined, 'payment-reference');
  const code = node('code', utr);
  const copy = action('Copy UPI ref', async () => {
    try {
      await navigator.clipboard.writeText(utr);
      copy.textContent = 'Copied';
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = 'Selected · copy';
    }
  });
  row.append(code, copy);
  return row;
}

function renderOrder(order) {
  const item = node('article', undefined, 'order-item');
  const person = node('div');
  person.append(node('h3', order.name + ' · ' + order.attendeeId));
  if (order.email) person.append(node('p', order.email));
  person.append(node('p', order.label));
  if (order.members?.length) person.append(node('p', 'Group of ' + (order.members.length + 1) + ' · ' +
    order.members.map(({ name, attendeeId }) => name + ' (' + attendeeId + ')').join(', ')));
  if (order.selections?.length) {
    person.append(node('p', order.selections.map(({ name }) => name).join(', ')));
    for (const { name, team } of order.selections) {
      if (!team?.leaderId) continue;
      person.append(node('p', team.teamRegistration ? name + ' · ' + debateSpeakers(team) : name + ' leader: ' + team.leaderId +
        (team.side ? ' · ' + team.side : '') +
        (team.memberIds ? ' · Teammates: ' + team.memberIds.join(', ') : '')));
    }
  }
  const payment = node('div');
  const paid = order.state === 'paid';
  let status = 'Awaiting payment';
  if (paid) status = order.checkedInAt && order.product === 'summit' ? 'Checked in' : 'Paid';
  else if ((order.utr || order.hasProof) && order.state === 'pending') status = 'Needs review';
  else if (order.reason) status = 'Correction requested';
  else if (order.state !== 'pending') status = order.state;
  payment.append(node('span', status + (order.amount === undefined ? '' : ' · ' + money.format(order.amount)), 'queue-status' + (paid ? ' verified' : '')));
  if (order.utr) payment.append(paymentReference(order.utr));
  if (order.submittedAt) payment.append(node('p', 'Submitted ' + time.format(order.submittedAt)));
  if (staffRole !== 'checkin') payment.append(node('p', order.ref));
  const controls = node('div', undefined, 'actions');
  if (!paid && (order.utr || order.hasProof) && order.state === 'pending') {
    controls.append(action('Verify', () => reviewPayment(order, false), true));
    controls.append(action('Request correction', () => reviewPayment(order, true)));
  } else if (paid && order.product === 'summit' && staffRole !== 'payments') {
    controls.append(action(order.checkedInAt ? 'Undo check-in' : 'Check in', async () => {
      if (order.checkedInAt && !confirm('Undo check-in for ' + order.attendeeId + '?')) return;
      await change('check-in', { ref: order.ref, attendeeId: order.attendeeId, checkedIn: !order.checkedInAt });
    }, !order.checkedInAt));
  }
  if (staffRole === 'owner') controls.append(action('Order details', () => showOrderDetails(order.ref)));
  item.append(person, payment, controls);
  return item;
}

function detailFields(fields) {
  const list = node('dl', undefined, 'order-detail-fields');
  for (const [label, value] of fields) {
    if (value === undefined || value === null || value === '') continue;
    list.append(node('dt', label), node('dd', value));
  }
  return list;
}

async function showOrderDetails(ref) {
  const { order, participants, mail, canRemind } = await api('order-details?ref=' + encodeURIComponent(ref));
  const body = byId('order-detail-body');
  byId('order-detail-heading').textContent = order.label + ' · ' + order.attendeeId;
  setMessage('order-detail-message');
  const timestamp = (value) => value ? time.format(value) : undefined;
  const status = order.state === 'paid' ? 'Verified'
    : order.reason ? 'Correction requested'
    : order.hasProof || order.utr ? 'Needs payment review'
    : order.state === 'pending' ? 'Awaiting payment proof' : order.state;
  body.replaceChildren(detailFields([
    ['Order reference', order.ref], ['Payment status', status], ['Order amount', money.format(order.amount)],
    ['UPI reference', order.utr], ['Proof submitted', timestamp(order.submittedAt)], ['Payment verified', timestamp(order.paidAt)],
    ['Correction reason', order.reason?.replaceAll('-', ' ')],
  ]));
  if (order.hasProof) {
    const link = node('a', 'Open payment screenshot');
    link.href = '/api/admin/payment-proof?ref=' + encodeURIComponent(ref);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    body.append(link);
  }
  if (canRemind) {
    const actions = node('div', undefined, 'actions');
    actions.append(action('Email payment link', async () => {
      if (!confirm('Email a private payment link to ' + order.email + '?')) return;
      const result = await api('remind-payment', { ref });
      await showOrderDetails(ref);
      setMessage('order-detail-message', result.message);
    }));
    body.append(actions);
  }
  body.append(node('h3', participants.length > 1 ? 'Group participants' : 'Participant'));
  for (const person of participants.length ? participants : [order]) {
    const profile = person.details;
    body.append(node('h4', profile.name + ' · ' + person.attendeeId), detailFields([
      ['Email', person.email], ['Phone', profile.phone], ['Batch or status', profile.batch === 'faculty' ? 'Faculty' : profile.batch],
      ['University, institution or college', profile.college], ['Designation', profile.designation], ['College location', profile.collegeCity], ['City', profile.city],
      ['State', profile.state], ['PIN code', profile.pincode], ['Meal preference', profile.meal],
      ['Registered', timestamp(person.createdAt)], ['Checked in', timestamp(person.checkedInAt)],
      ['Tally submission ID', profile.sourceSubmissionId],
    ]));
  }
  if (order.selections.length) {
    const list = node('ul');
    for (const { name, team } of order.selections) {
      const details = team?.teamRegistration ? [debateSpeakers(team)] : [team?.leaderId && 'Leader ' + team.leaderId, team?.side,
        team?.memberIds?.length && 'Teammates ' + team.memberIds.join(', ')].filter(Boolean);
      list.append(node('li', [name, ...details].join(' · ')));
    }
    body.append(node('h3', 'Events & Workshops'), list);
  }
  if (order.product === 'summit') {
    const actions = node('div', undefined, 'actions');
    const remove = action('Remove registration', async () => {
      const count = participants.length;
      const scope = count > 1 ? 'Remove all ' + count + ' members of this group and their orders?' :
        'Remove this registration and its orders?';
      const confirmation = prompt(scope + '\nPayment refunds are handled separately.\nType ' + order.attendeeId + ' to confirm.');
      if (confirmation === null) return;
      const result = await api('remove-registration', {
        ref, confirmation, participantCount: count, state: order.state,
      });
      detailsDialog.close();
      setMessage('admin-message', result.message);
      await Promise.all([refreshDashboard(), refreshView()]);
    });
    remove.classList.add('danger-action');
    actions.append(remove);
    body.append(actions);
  }
  body.append(node('h3', 'Order emails'));
  if (mail.length) {
    const list = node('ul');
    for (const entry of mail) list.append(node('li', entry.subject + ' · ' + entry.recipient + ' · ' +
      (entry.sent ? 'Sent ' + time.format(entry.sent) : entry.error ? 'Needs attention · ' + entry.error : 'Queued')));
    body.append(list);
  } else body.append(node('p', 'No emails recorded for this order.', 'hint'));
  if (!detailsDialog.open) detailsDialog.showModal();
}

function debateSpeakers(team) {
  const partnerSide = team.side === 'FOR' ? 'AGAINST' : 'FOR';
  return team.side + ' ' + team.leaderId + ' · ' + partnerSide + ' ' + team.memberIds[0];
}

async function refreshView(requestedPage = page) {
  const id = ++ticket;
  const tab = currentTab;
  if (tab === 'orders') {
    const data = new URLSearchParams({ view: filters.elements.view.value, q: filters.elements.q.value, page: requestedPage });
    byId('activity-filter').hidden = !activityFilter;
    if (activityFilter) {
      data.set('activity', activityFilter.id);
      byId('activity-filter-label').textContent = activityFilter.name;
    }
    const result = await api('orders?' + data);
    if (id !== ticket) return;
    if (requestedPage > result.pages) return refreshView(result.pages);
    page = result.page;
    if (activityFilter) {
      const label = result.total === 1 ? ' booking' : ' bookings';
      byId('activity-filter-label').textContent = activityFilter.name + ' · ' + result.total + label;
    }
    if (result.rows.length) byId('order-list').replaceChildren(...result.rows.map(renderOrder));
    else {
      const list = byId('order-list');
      const view = filters.elements.view;
      empty(list, view.value === 'review' && !data.get('q') ? 'No payments need review.' : 'No orders match this view.');
      if (view.value === 'review') {
        list.append(action(staffRole === 'owner' ? 'Show all orders' : 'Show paid orders', () => {
          view.value = staffRole === 'owner' ? 'all' : 'paid';
          filters.elements.q.value = '';
          activityFilter = undefined;
          page = 1;
          return refreshView();
        }));
      }
    }
    byId('order-pager').hidden = result.pages <= 1;
    byId('page').textContent = 'Page ' + result.page + ' of ' + result.pages + ' · ' + result.total + ' orders';
    byId('prev').disabled = page <= 1;
    byId('next').disabled = page >= result.pages;
    return;
  }
  const { entries, provider } = await api(tab);
  if (id !== ticket) return;
  if (tab === 'mail') {
    setMessage('mail-provider-status', provider ? provider.reason + '. The next provider retry is after ' +
      time.format(provider.retryAt) + ' IST.' : '');
  }
  const container = byId(tab + '-list');
  if (!entries.length) return empty(container, tab === 'mail' ? 'No queued emails.' : 'No organizer actions yet.');
  container.replaceChildren(...entries.map((entry) => {
    const item = node('article', undefined, 'order-item');
    const main = node('div');
    const meta = node('div');
    if (tab === 'activity-summary') {
      main.append(node('h3', entry.name), node('p', entry.type === 'event' ? 'Event' : 'Workshop'));
      meta.append(node('span', entry.paid + ' confirmed · ' + entry.pending + ' awaiting payment', 'queue-status'));
      const buttons = node('div', undefined, 'actions');
      buttons.append(action('View bookings', () => {
        activityFilter = { id: entry.id, name: entry.name };
        filters.elements.view.value = 'activities';
        filters.elements.q.value = '';
        page = 1;
        return pickTab('orders');
      }));
      item.append(main, meta, buttons);
      return item;
    } else if (tab === 'mail') {
      main.append(node('h3', entry.subject), node('p', entry.recipient));
      meta.append(node('p', entry.error || 'Queued for sending'));
      if (entry.canRetry) {
        const buttons = node('div', undefined, 'actions');
        buttons.append(action('Retry email', () => change('retry-email', { id: entry.id })));
        item.append(main, meta, buttons);
        return item;
      }
    } else {
      const names = {
        'payment-verified': 'Payment verified', 'payment-rejected': 'Correction requested',
        'check-in': 'Checked in', 'check-in-undone': 'Check-in undone',
        'registration-paused': 'Registration paused', 'registration-resumed': 'Registration reopened',
        'email-retry-requested': 'Email retry requested', 'roster-exported': 'Roster exported',
      };
      main.append(node('h3', names[entry.action] || entry.action), node('p', entry.target));
      meta.append(node('p', time.format(entry.created_at)), node('p', 'By ' + entry.actor));
      if (entry.detail) meta.append(node('p', entry.detail));
    }
    item.append(main, meta);
    return item;
  }));
}

function pickTab(tab) {
  currentTab = tab;
  document.querySelectorAll('[data-tab]').forEach((button) => {
    if (button.dataset.tab === tab) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  document.querySelectorAll('.admin-view').forEach((section) => { section.hidden = section.id !== tab; });
  return refreshView();
}

function reviewPayment(order, reject, initialReason = '') {
  paymentAction = { order, reject };
  byId('review-heading').textContent = reject ? 'Request a payment correction' : 'Verify UPI payment';
  byId('review-help').textContent = order.name + ' · ' + order.attendeeId + ' · ' + order.label +
    (order.members?.length ? ' · ' + (order.members.length + 1) + ' participants' : '');
  byId('review-submit').textContent = reject ? 'Send back for correction' : 'Verify ' + money.format(order.amount);
  setMessage('review-error');
  const fields = byId('review-fields');
  const comparison = node('div', undefined, 'payment-comparison');
  comparison.append(node('small', 'Expected bank credit'), node('strong', money.format(order.amount)));
  const selections = order.selections?.length ? node('p', order.selections.map(({ name }) => name).join(', '), 'hint') : null;
  fields.replaceChildren(comparison);
  if (order.hasProof) {
    const proof = node('a', 'Open full screenshot');
    proof.href = '/api/admin/payment-proof?ref=' + encodeURIComponent(order.ref);
    proof.target = '_blank';
    proof.rel = 'noopener noreferrer';
    const image = node('img');
    image.src = proof.href;
    image.alt = 'Screenshot uploaded as proof of payment';
    image.className = 'review-proof';
    fields.append(image, proof);
  } else {
    fields.append(node('p', 'No screenshot was attached. Compare the transaction with the credit in your bank app.', 'hint'));
  }
  if (selections) fields.append(selections);
  if (reject) {
    const label = node('label', 'Why does the payment need correction?', 'field');
    const select = node('select');
    select.name = 'reason';
    select.required = true;
    for (const [id, name] of [['', 'Select a reason'], ['not-found', 'Reference not found'], ['wrong-amount', 'Amount does not match'], ['wrong-account', 'Wrong receiving account']]) {
      const option = node('option', name);
      option.value = id;
      select.append(option);
    }
    select.value = initialReason;
    label.append(select);
    fields.append(label);
  } else {
    const confirmation = node('label', undefined, 'consent');
    const box = node('input');
    box.type = 'checkbox';
    box.name = 'matched';
    box.required = true;
    confirmation.append(box, node('span', 'I matched this payment to a settled credit of ' + money.format(order.amount) + ' in the receiving account.'));
    const correction = action('Amount differs', () => reviewPayment(order, true, 'wrong-amount'));
    correction.classList.add('payment-difference');
    fields.append(confirmation);
    fields.append(correction);
  }
  if (!review.open) review.showModal();
  if (reject) fields.querySelector('select').focus();
}

function guarded(handler) {
  return async () => {
    try { await handler(); }
    catch (error) {
      if (error.status === 401) showLogin('Your session expired. Sign in again.');
      else setMessage('admin-message', error.message);
    }
  };
}

byId('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  setMessage('login-message');
  try {
    await api('login', { user: event.target.elements.user.value, password: byId('passphrase').value });
    event.target.reset();
    await refreshDashboard({ initial: true });
    await pickTab('orders');
  } catch (error) { showLogin(error.message); }
  finally { button.disabled = false; }
});
byId('logout').addEventListener('click', guarded(async () => {
  await api('logout', {});
  showLogin('Signed out.');
}));
document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', guarded(() => pickTab(button.dataset.tab))));
document.querySelectorAll('[data-refresh]').forEach((button) => button.addEventListener('click', guarded(async () => {
  await Promise.all([refreshDashboard(), refreshView()]);
})));
filters.addEventListener('submit', (event) => { event.preventDefault(); page = 1; guarded(refreshView)(); });
filters.elements.view.addEventListener('change', () => { activityFilter = undefined; page = 1; guarded(refreshView)(); });
byId('clear-activity-filter').addEventListener('click', guarded(() => { activityFilter = undefined; page = 1; return refreshView(); }));
async function turnPage(direction) {
  if (paging) return;
  paging = true;
  setMessage('admin-message');
  const before = page;
  try {
    await refreshView(before + direction);
    if (page !== before && currentTab === 'orders') byId('orders-heading').focus();
  } finally {
    paging = false;
  }
}
byId('prev').addEventListener('click', guarded(() => turnPage(-1)));
byId('next').addEventListener('click', guarded(() => turnPage(1)));
detailsDialog.addEventListener('close', () => {
  byId('order-detail-body').replaceChildren();
  setMessage('order-detail-message');
});
byId('review-close').addEventListener('click', () => review.close());
byId('review-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const { order, reject } = paymentAction;
  const body = { ref: order.ref, submittedAt: order.submittedAt };
  if (reject) body.reason = form.elements.reason.value;
  else { body.amount = order.amount; body.matched = form.elements.matched.checked; }
  withButton(byId('review-submit'), async () => {
    const result = await api(reject ? 'reject' : 'verify', body);
    review.close();
    setMessage('admin-message', result.message);
    await Promise.all([refreshDashboard(), refreshView()]);
  });
});

try {
  await refreshDashboard({ initial: true });
  await pickTab('orders');
} catch (error) { showLogin(error.status === 401 ? '' : error.message); }
