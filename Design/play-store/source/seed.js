// Demo data for the Play Store screenshots, in the app's persisted shape (version 7).
const fs = require('fs');
const path = require('path');

const categories = [
  { id: 'cat-food', name: 'Food & Dining', icon: 'Coffee', color: '#F97316' },
  { id: 'cat-transport', name: 'Transport', icon: 'Bus', color: '#3B82F6' },
  { id: 'cat-lodging', name: 'Accommodation', icon: 'Bed', color: '#8B5CF6' },
  { id: 'cat-shopping', name: 'Shopping', icon: 'ShoppingBag', color: '#10B981' },
  { id: 'cat-flight', name: 'Flight', icon: 'Plane', color: '#0EA5E9' },
  { id: 'cat-fuel', name: 'Fuel', icon: 'Fuel', color: '#EF4444' },
  { id: 'cat-activities', name: 'Activities', icon: 'Map', color: '#EC4899' },
];

const members = ['Maya', 'Leo', 'Priya', 'Sam'].map((name, i) => ({
  id: `member-${name.toLowerCase()}`,
  name,
  addedAt: `2026-12-1${i}T10:00:00.000Z`,
}));
const M = Object.fromEntries(members.map((m) => [m.name, m.id]));

const equalShares = (amount, ids) => {
  const cents = Math.round(amount * 100);
  const base = Math.floor(cents / ids.length);
  let rest = cents - base * ids.length;
  return ids.map((memberId) => ({ memberId, amount: (base + (rest-- > 0 ? 1 : 0)) / 100 }));
};

const trips = [
  { id: 'trip-bigsur', title: 'Big Sur road trip', startDate: '2026-12-20', endDate: '2026-12-28', budget: 3200, members, createdAt: '2026-12-01T09:00:00.000Z' },
  { id: 'trip-banff', title: 'Banff winter cabin', startDate: '2027-02-12', endDate: '2027-02-16', budget: 1800, createdAt: '2026-11-28T09:00:00.000Z' },
  { id: 'trip-tulum', title: 'Tulum beach week', startDate: '2026-10-03', endDate: '2026-10-10', budget: 2500, createdAt: '2026-09-01T09:00:00.000Z' },
  { id: 'trip-chicago', title: 'Chicago by train', startDate: '2026-08-14', endDate: '2026-08-16', budget: 900, createdAt: '2026-07-20T09:00:00.000Z' },
  { id: 'trip-yosemite', title: 'Yosemite camping', startDate: '2026-06-05', endDate: '2026-06-08', budget: 600, createdAt: '2026-05-10T09:00:00.000Z' },
];

let n = 0;
const expenses = [];
const add = (tripId, date, title, categoryId, amount, extra = {}) =>
  expenses.push({ id: `exp-${++n}`, tripId, title, amount, date, categoryId, ...extra });
const group = (date, title, categoryId, amount, payer, extra = {}) =>
  add('trip-bigsur', date, title, categoryId, amount, {
    paidByMemberId: M[payer],
    splitShares: equalShares(amount, members.map((m) => m.id)),
    ...extra,
  });

group('2026-12-20', 'Car rental', 'cat-transport', 412.6, 'Maya');
group('2026-12-20', 'Gas in Santa Cruz', 'cat-fuel', 58.4, 'Leo');
group('2026-12-20', 'Tacos in Monterey', 'cat-food', 64.8, 'Priya');
group('2026-12-21', 'Cabin, 4 nights', 'cat-lodging', 780, 'Maya');
group('2026-12-21', 'Groceries', 'cat-shopping', 96.25, 'Sam');
group('2026-12-22', 'Point Lobos parking', 'cat-activities', 40, 'Leo');
group('2026-12-22', 'Dinner by the cliffs', 'cat-food', 186.4, 'Priya');
group('2026-12-23', 'Gas in Big Sur', 'cat-fuel', 71.9, 'Sam');
group('2026-12-23', 'Coffee and pastries', 'cat-food', 28.6, 'Leo');
group('2026-12-24', 'Kayak rental', 'cat-activities', 96, 'Maya');
group('2026-12-24', 'Christmas Eve dinner', 'cat-food', 214.5, 'Sam', { note: 'Table for 4, with dessert' });
group('2026-12-25', 'Brunch in Carmel', 'cat-food', 88.2, 'Priya');
group('2026-12-25', 'Firewood and snacks', 'cat-shopping', 34.75, 'Leo');

add('trip-banff', '2026-11-30', 'Cabin deposit', 'cat-lodging', 300);

add('trip-tulum', '2026-10-03', 'Beach hotel, 7 nights', 'cat-lodging', 1260);
add('trip-tulum', '2026-10-03', 'Shuttle from Cancún', 'cat-transport', 85);
add('trip-tulum', '2026-10-04', 'Cenote tour', 'cat-activities', 140);
add('trip-tulum', '2026-10-05', 'Seafood dinner', 'cat-food', 92.4);
add('trip-tulum', '2026-10-06', 'Bike rental', 'cat-transport', 36);
add('trip-tulum', '2026-10-07', 'Ruins entry', 'cat-activities', 48);
add('trip-tulum', '2026-10-08', 'Market souvenirs', 'cat-shopping', 74.5);
add('trip-tulum', '2026-10-09', 'Tacos and drinks', 'cat-food', 61.2);

add('trip-chicago', '2026-08-14', 'Train tickets', 'cat-transport', 186);
add('trip-chicago', '2026-08-14', 'Hotel, 2 nights', 'cat-lodging', 398);
add('trip-chicago', '2026-08-15', 'Architecture boat tour', 'cat-activities', 52);
add('trip-chicago', '2026-08-15', 'Deep-dish pizza', 'cat-food', 44.8);
add('trip-chicago', '2026-08-16', 'Museum tickets', 'cat-activities', 38);

add('trip-yosemite', '2026-06-05', 'Campsite, 3 nights', 'cat-lodging', 108);
add('trip-yosemite', '2026-06-05', 'Gas', 'cat-fuel', 64.3);
add('trip-yosemite', '2026-06-05', 'Camping groceries', 'cat-shopping', 132.6);
add('trip-yosemite', '2026-06-06', 'Park entry', 'cat-activities', 35);
add('trip-yosemite', '2026-06-07', 'Pizza in the village', 'cat-food', 58.9);

const settlements = [
  { id: 'stl-1', tripId: 'trip-bigsur', fromMemberId: M.Sam, toMemberId: M.Maya, amount: 100, date: '2026-12-23T20:15:00.000Z' },
];

const payload = { state: { trips, expenses, settlements, categories, currency: 'USD' }, version: 7 };
fs.writeFileSync(path.join(__dirname, 'seed.json'), JSON.stringify(payload));
const total = expenses.filter((e) => e.tripId === 'trip-bigsur').reduce((s, e) => s + e.amount, 0);
console.log(`${trips.length} trips, ${expenses.length} expenses, Big Sur total ${total.toFixed(2)}`);
