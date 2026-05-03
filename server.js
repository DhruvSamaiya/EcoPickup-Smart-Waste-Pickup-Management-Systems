const express = require('express');
const path = require('path');
const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- IN-MEMORY DATA STORE (no database needed) ---
let users = [
  { id: 1, name: 'Demo User', email: 'user@demo.com', password: '1234', role: 'user', points: 120 }
];
let workers = [
  { id: 1, name: 'Ramesh Kumar', email: 'worker@demo.com', password: '1234', role: 'worker' },
  { id: 2, name: 'Suresh Singh', email: 'worker2@demo.com', password: '1234', role: 'worker' }
];
let admins = [
  { id: 1, name: 'Admin', email: 'admin@demo.com', password: 'admin123', role: 'admin' }
];
let pickups = [];
let nextPickupId = 1;

// --- AUTH ROUTES ---

// Register new user
app.post('/api/register', (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password)
    return res.json({ success: false, message: 'All fields required' });
  if (users.find(u => u.email === email))
    return res.json({ success: false, message: 'Email already registered' });
  const newUser = { id: users.length + 1, name, email, password, role: 'user', points: 0 };
  users.push(newUser);
  res.json({ success: true, message: 'Registration successful' });
});

// Login (user / admin / worker)
app.post('/api/login', (req, res) => {
  const { email, password, role } = req.body;
  let found = null;
  if (role === 'user') found = users.find(u => u.email === email && u.password === password);
  if (role === 'admin') found = admins.find(a => a.email === email && a.password === password);
  if (role === 'worker') found = workers.find(w => w.email === email && w.password === password);
  if (!found) return res.json({ success: false, message: 'Invalid credentials' });
  res.json({ success: true, user: { id: found.id, name: found.name, email: found.email, role: found.role, points: found.points || 0 } });
});

// --- PICKUP ROUTES ---

// Submit a pickup request (user)
app.post('/api/pickups', (req, res) => {
  const { userId, userName, wasteType, date, time, address, notes } = req.body;
  if (!userId || !wasteType || !date || !time || !address)
    return res.json({ success: false, message: 'Missing required fields' });
  const pickup = {
    id: nextPickupId++,
    userId, userName, wasteType, date, time, address,
    notes: notes || '',
    status: 'pending',
    workerId: null,
    workerName: null,
    workerRemarks: '',
    createdAt: new Date().toLocaleDateString('en-IN')
  };
  pickups.push(pickup);
  // Add recycling points to user
  const user = users.find(u => u.id == userId);
  if (user) user.points = (user.points || 0) + 10;
  res.json({ success: true, message: 'Pickup request submitted!', pickup });
});

// Get all pickups for a user
app.get('/api/pickups/user/:userId', (req, res) => {
  const userPickups = pickups.filter(p => p.userId == req.params.userId);
  res.json({ success: true, pickups: userPickups });
});

// Get all pickups (admin)
app.get('/api/pickups/all', (req, res) => {
  res.json({ success: true, pickups });
});

// Assign worker to a pickup (admin)
app.post('/api/pickups/assign', (req, res) => {
  const { pickupId, workerId } = req.body;
  const pickup = pickups.find(p => p.id == pickupId);
  if (!pickup) return res.json({ success: false, message: 'Pickup not found' });
  // Check if worker is already assigned at same date & time (no double-booking)
  const conflict = pickups.find(p =>
    p.workerId == workerId && p.date === pickup.date &&
    p.time === pickup.time && p.id != pickupId
  );
  if (conflict) return res.json({ success: false, message: 'Worker already assigned at this time slot!' });
  const worker = workers.find(w => w.id == workerId);
  pickup.workerId = workerId;
  pickup.workerName = worker ? worker.name : 'Unknown';
  pickup.status = 'assigned';
  res.json({ success: true, message: 'Worker assigned successfully!', pickup });
});

// Get pickups assigned to a worker
app.get('/api/pickups/worker/:workerId', (req, res) => {
  const workerPickups = pickups.filter(p => p.workerId == req.params.workerId);
  res.json({ success: true, pickups: workerPickups });
});

// Worker updates pickup status
app.post('/api/pickups/update', (req, res) => {
  const { pickupId, status, remarks } = req.body;
  const pickup = pickups.find(p => p.id == pickupId);
  if (!pickup) return res.json({ success: false, message: 'Pickup not found' });
  pickup.status = status;
  pickup.workerRemarks = remarks || '';
  pickup.rating = req.body.rating || null;

  res.json({ success: true, message: 'Status updated!', pickup });
});

// Get all workers (for admin assign dropdown)
app.get('/api/workers', (req, res) => {
  res.json({ success: true, workers: workers.map(w => ({ id: w.id, name: w.name })) });
});
// REGISTER NEW WORKER (ADMIN)
app.post('/api/workers/register', (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.json({ success: false, message: 'All fields are required' });
  }

  if (workers.find(w => w.email === email)) {
    return res.json({ success: false, message: 'Worker email already exists' });
  }

  const newWorker = {
    id: workers.length + 1,
    name,
    email,
    password,
    role: 'worker'
  };

  workers.push(newWorker);

  res.json({ success: true, message: 'Worker registered successfully' });
});
// DELETE WORKER
app.delete('/api/workers/:id', (req, res) => {
  const id = parseInt(req.params.id);

  const index = workers.findIndex(w => w.id === id);

  if (index === -1) {
    return res.json({ success: false, message: 'Worker not found' });
  }

  workers.splice(index, 1);

  res.json({ success: true, message: 'Worker removed successfully' });
});


// Get user points
app.get('/api/user/:userId/points', (req, res) => {
  const user = users.find(u => u.id == req.params.userId);
  res.json({ success: true, points: user ? user.points : 0 });
});

// Stats for admin
app.get('/api/stats', (req, res) => {
  const total = pickups.length;
  const pending = pickups.filter(p => p.status === 'pending').length;
  const assigned = pickups.filter(p => p.status === 'assigned').length;
  const completed = pickups.filter(p => p.status === 'completed').length;
  const byType = {};
  pickups.forEach(p => { byType[p.wasteType] = (byType[p.wasteType] || 0) + 1; });
  res.json({ success: true, stats: { total, pending, assigned, completed, byType } });
});

app.listen(PORT, () => {
  console.log(`\n✅ Server running at http://localhost:${PORT}`);
  console.log('📋 Test Accounts:');
  console.log('   User  → user@demo.com / 1234');
  console.log('   Admin → admin@demo.com / admin123');
  console.log('   Worker→ worker@demo.com / 1234\n');
});
