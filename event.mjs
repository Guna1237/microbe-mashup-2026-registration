const env = process.env;
const closedActivities = new Set((env.CLOSED_ACTIVITIES ?? 'quiz,ipc,antibiotic,beyond').split(',').map((id) => id.trim()));
function fee(name, fallback) {
  const value = Number(env[name] || fallback);
  if (!Number.isSafeInteger(value) || value < 1 || value > 1000000) {
    throw new Error(name + ' must be a positive whole-rupee amount.');
  }
  return value;
}

export const basicFee = fee('BASIC_FEE', 800);
export const basicRates = { 1: basicFee, 4: 720 };

export function normalizeRegistrationId(value) {
  return typeof value === 'string' ? value.trim().toUpperCase().replace(/^MMSPH-/, 'MMSHP-') : '';
}

export const batches = [
  { id: 'mbbs22', name: '2k22 MBBS', competition: true },
  { id: 'mbbs23', name: '2k23 MBBS', competition: true },
  { id: 'mbbs24', name: '2k24 MBBS', competition: true },
  { id: 'mbbs25', name: '2k25 MBBS', competition: true },
  { id: 'mbbs26', name: '2k26 MBBS', competition: true },
  { id: 'faculty', name: 'Faculty (workshops only)', competition: false },
  { id: 'bds24', name: '2k24 BDS', competition: false },
  { id: 'final', name: 'Final Year / Interns', competition: false },
  { id: 'pg', name: 'Microbiology PGs', competition: false },
];

export const events = [
  { id: 'quiz', name: 'Quiz', category: 'Team competition', fee: 250, teamSize: 3, closed: closedActivities.has('quiz') },
  { id: 'debate', name: 'Debate', category: 'Team competition', description: 'One booking for both speakers', fee: 500,
    teamSize: 2, sides: ['FOR', 'AGAINST'], closed: env.DEBATE_OPEN === '0' },
  { id: 'spell', name: 'Spell Bee', category: 'Active', fee: 250 },
  { id: 'poster', name: 'Poster Presentation', category: 'Passive', fee: 200 },
  { id: 'doodle', name: 'Doodling', category: 'Passive', fee: 200 },
  { id: 'fashion', name: 'Fashion Parade', category: 'Passive', fee: 200 },
  { id: 'mayhem', name: 'Microbe Mayhem', category: 'Team competition', fee: 200, teamSize: 3 },
];

export const workshops = [
  { id: 'ipc', name: 'IPC in Action', description: 'Simulated ICU training', fee: fee('IPC_FEE', 2500) },
  { id: 'antibiotic', name: 'Antibiotic IQ', description: 'Know the Bug, Nail the Drug', fee: fee('ANTIBIOTIC_FEE', 2200) },
  { id: 'beyond', name: 'Beyond the White Coat', description: 'An experiential workshop for medical students', fee: fee('BEYOND_FEE', 3000) },
].map((workshop) => ({ ...workshop, closed: closedActivities.has(workshop.id) }));

export const states = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar',
  'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand',
  'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra',
  'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal',
];

export class InputError extends Error {}

function field(data, name, label, limit = 120) {
  const value = typeof data[name] === 'string' ? data[name].trim() : '';
  if (!value || value.length > limit || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new InputError('Enter a valid ' + label + '.');
  }
  return value;
}

function phone(value) {
  const normalized = value.replace(/[\s()-]/g, '').replace(/^\+91(?=\d{10}$)/, '');
  if (!/^\d{10}$/.test(normalized)) throw new InputError('Enter a 10-digit phone number.');
  return normalized;
}

export function emailAddress(value) {
  const email = field({ value }, 'value', 'email address', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('Enter a valid email address.');
  return email;
}

function participant(body) {
  if (!body || typeof body !== 'object') throw new InputError('Enter the details for every participant.');
  const batch = batches.find(({ id }) => id === body.batch);
  if (!batch) throw new InputError('Select your batch or faculty status.');
  if (!['Veg', 'Non-veg'].includes(body.meal)) throw new InputError('Select a meal preference.');
  const faculty = batch.id === 'faculty';
  const details = {
    name: field(body, 'name', 'full name').toUpperCase(),
    email: emailAddress(body.email),
    phone: phone(field(body, 'phone', 'phone number', 24)),
    batch: batch.id,
    college: field(body, 'college', faculty ? 'university or institution' : 'college name', 180).toUpperCase(),
    ...(faculty ? { designation: field(body, 'designation', 'faculty designation', 120) } : {}),
    meal: body.meal,
  };
  for (const [key, label] of [['city','city'], ['collegeCity','college city']]) {
    if (body[key]) details[key] = field(body, key, label);
  }
  if (body.state) {
    if (!states.includes(body.state)) throw new InputError('Select your state or union territory.');
    details.state = body.state;
  }
  if (body.pincode) {
    const pincode = field(body, 'pincode', 'PIN code', 6);
    if (!/^[1-9]\d{5}$/.test(pincode)) throw new InputError('Enter a six-digit PIN code.');
    details.pincode = pincode;
  }
  return details;
}

export function registration(body) {
  if (body.consent !== true) throw new InputError('Accept the registration data notice.');
  if (body.events?.length) throw new InputError('Book events separately after Basic Registration.');
  const members = body.members === undefined ? [body] : body.members;
  if (!Array.isArray(members) || !Object.hasOwn(basicRates, members.length)) {
    throw new InputError('Register individually or as a group of four.');
  }
  if (members.length > 1 && body.groupConsent !== true) throw new InputError('Confirm you can share the group members’ details.');
  const people = members.map(participant);
  if (new Set(people.map(({ email }) => email)).size !== people.length) {
    throw new InputError('Use a different email address for each participant.');
  }
  return { people, amount: basicRates[people.length] * people.length * 100 };
}

export const activities = [...events.map((item) => ({ ...item, type: 'event' })),
  ...workshops.map((item) => ({ ...item, type: 'workshop' }))];

export const eventEligible = (batchId) => batches.some(({ id, competition }) => id === batchId && competition);

export function activitySelection(body, person) {
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > activities.length ||
      new Set(body.items).size !== body.items.length) throw new InputError('Select one or more activities.');
  const items = body.items.map((id) => activities.find((item) => item.id === id));
  if (items.some((item) => !item)) throw new InputError('Select valid activities.');
  if (items.some(({ type }) => type === 'event') && !eventEligible(person.batch)) {
    throw new InputError('This participant category can book workshops only. Events are open to 2k22 through 2k26 MBBS.');
  }
  return items;
}
