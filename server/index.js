const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');

let db = { users: [], ads: [] };
if (fs.existsSync(DB_FILE)) {
  db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
} else {
  // Seed
  db.ads = [
    { id: 1, name: 'Laura', age: 28, category: 'Privé', subcategory: 'Dames', location: 'Antwerpen', description: 'Rustige en aandachtige ontvangst in een comfortabele omgeving. Ik zorg voor een ontspannen en persoonlijke ervaring.', phone: '0470 12 34 56', boosted: 1, user_id: null, price: 150 },
    { id: 2, name: 'Sophie', age: 32, category: 'Escort', subcategory: 'Dames', location: 'Gent', description: 'Stijlvol gezelschap voor een avond of langer. Discreet en met oog voor detail.', phone: '0495 67 89 01', boosted: 0, user_id: null, price: 200 },
    { id: 3, name: 'Elena', age: 25, category: 'Massage', subcategory: '', location: 'Brussel', description: 'Kalmerende massage die lichaam en geest laat ontspannen.', phone: '0468 22 33 44', boosted: 0, user_id: null, price: 80 },
    { id: 4, name: 'Couple M&J', age: 35, category: 'Swingers', subcategory: 'Koppels', location: 'Limburg', description: 'Gezellig en open koppel dat graag nieuwe mensen ontmoet.', phone: '0478 99 88 77', boosted: 0, user_id: null, price: 0 },
    { id: 5, name: 'Nira', age: 30, category: 'Massage', subcategory: '', location: 'Leuven', description: 'Thai-geïnspireerde massage met focus op ontspanning.', phone: '0492 11 22 33', boosted: 1, user_id: null, price: 90 },
    { id: 6, name: 'Alex', age: 29, category: 'Escort', subcategory: 'Gigolo', location: 'Antwerpen', description: 'Betrouwbaar en attent gezelschap. Flexibel in planning.', phone: '0476 55 66 77', boosted: 0, user_id: null, price: 180 },
    { id: 7, name: 'Lina', age: 27, category: 'Privé', subcategory: 'Dames', location: 'Brussel', description: 'Warme ontvangst met veel aandacht voor jouw comfort.', phone: '0488 33 44 55', boosted: 0, user_id: null, price: 140 },
    { id: 8, name: 'Mia', age: 31, category: 'Escort', subcategory: 'Dames', location: 'Gent', description: 'Elegante begeleiding voor een bijzondere avond of privé-moment.', phone: '0471 22 33 44', boosted: 1, user_id: null, price: 220 },
    { id: 9, name: 'Job: Hostess gezocht', age: 0, category: 'Jobs', subcategory: '', location: 'Antwerpen', description: 'Privéhuis zoekt discrete en vriendelijke hostess. Flexibele uren.', phone: 'info@maisonprive.be', boosted: 0, user_id: null, price: 0 },
  ];
  save();
}

function save() { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }

function hash(pw) { return crypto.createHash('sha256').update(pw).digest('hex'); }

function parseBody(req) {
  return new Promise(resolve => {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => resolve(body ? JSON.parse(body) : {}));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  // API
  if (pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json');

    if (pathname === '/api/register' && req.method === 'POST') {
      const { email, password } = await parseBody(req);
      if (db.users.find(u => u.email === email)) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'E-mail al in gebruik' })); return;
      }
      const user = { id: Date.now(), email, password: hash(password), subscription: 'none' };
      db.users.push(user);
      save();
      res.end(JSON.stringify({ token: Buffer.from(email).toString('base64'), email }));
      return;
    }

    if (pathname === '/api/login' && req.method === 'POST') {
      const { email, password } = await parseBody(req);
      const user = db.users.find(u => u.email === email && u.password === hash(password));
      if (!user) { res.writeHead(401); res.end(JSON.stringify({ error: 'Ongeldig' })); return; }
      res.end(JSON.stringify({ token: Buffer.from(email).toString('base64'), email, subscription: user.subscription }));
      return;
    }

    if (pathname === '/api/ads' && req.method === 'GET') {
      const ads = [...db.ads].sort((a, b) => b.boosted - a.boosted);
      res.end(JSON.stringify(ads));
      return;
    }

    // Simple auth via token = base64 email
    const auth = req.headers.authorization?.split(' ')[1];
    const email = auth ? Buffer.from(auth, 'base64').toString() : null;
    const user = db.users.find(u => u.email === email);

    if (pathname === '/api/ads' && req.method === 'POST') {
      if (!user) { res.writeHead(401); res.end(JSON.stringify({ error: 'Login nodig' })); return; }
      const body = await parseBody(req);
      const ad = { id: Date.now(), ...body, boosted: 0, user_id: user.id };
      db.ads.unshift(ad);
      save();
      res.end(JSON.stringify({ id: ad.id }));
      return;
    }

    if (pathname.startsWith('/api/ads/') && pathname.endsWith('/boost') && req.method === 'POST') {
      const id = parseInt(pathname.split('/')[3]);
      const ad = db.ads.find(a => a.id === id && a.user_id === user?.id);
      if (ad) { ad.boosted = 1; save(); }
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (pathname.startsWith('/api/ads/') && req.method === 'PUT') {
      const id = parseInt(pathname.split('/')[3]);
      if (!user) { res.writeHead(401); res.end(JSON.stringify({ error: 'Login nodig' })); return; }
      const body = await parseBody(req);
      const ad = db.ads.find(a => a.id === id && a.user_id === user.id);
      if (ad) {
        Object.assign(ad, body);
        save();
      }
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (pathname.startsWith('/api/ads/') && req.method === 'DELETE') {
      const id = parseInt(pathname.split('/')[3]);
      if (!user) { res.writeHead(401); res.end('{}'); return; }
      db.ads = db.ads.filter(a => !(a.id === id && a.user_id === user.id));
      save();
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (pathname === '/api/me' && req.method === 'GET') {
      if (!user) { res.writeHead(401); res.end('{}'); return; }
      const myAds = db.ads.filter(a => a.user_id === user.id);
      res.end(JSON.stringify({ user, ads: myAds }));
      return;
    }

    if (pathname === '/api/subscribe' && req.method === 'POST') {
      if (!user) { res.writeHead(401); res.end('{}'); return; }
      const { plan } = await parseBody(req);
      user.subscription = plan;
      save();
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    res.writeHead(404); res.end('{}');
    return;
  }

  // Static files
  let filePath = path.join(__dirname, '../public', pathname === '/' ? 'index.html' : pathname);
  if (!fs.existsSync(filePath)) filePath = path.join(__dirname, '../public/index.html');
  const ext = path.extname(filePath);
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  res.writeHead(200, { 'Content-Type': types[ext] || 'text/plain' });
  res.end(fs.readFileSync(filePath));
});

server.listen(PORT, () => console.log(`MaisonPrivé draait op http://localhost:${PORT}`));
