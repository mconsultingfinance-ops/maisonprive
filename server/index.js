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
  db.ads = [
    { id: 1, name: 'Laura', age: 28, category: 'Privé', subcategory: 'Dames', location: 'Antwerpen', description: 'Rustige en aandachtige ontvangst in een comfortabele omgeving.', phone: '0470 12 34 56', boosted: 1, user_id: null, price: 150 },
    { id: 2, name: 'Sophie', age: 32, category: 'Escort', subcategory: 'Dames', location: 'Gent', description: 'Stijlvol gezelschap voor een avond of langer.', phone: '0495 67 89 01', boosted: 0, user_id: null, price: 200 }
  ];
  save();
}

function save() { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }

function hash(pw) { return crypto.createHash('sha256').update(pw).digest('hex'); }

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > 1024 * 1024) { reject(new Error('Te groot')); return; }
      body += c;
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(new Error('Ongeldige JSON')); }
    });
  });
}

function getUser(req) {
  const auth = req.headers.authorization?.split(' ')[1];
  if (!auth) return null;
  try {
    const email = Buffer.from(auth, 'base64').toString();
    return db.users.find(u => u.email === email);
  } catch { return null; }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  if (pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json');

    if (pathname === '/api/register' && req.method === 'POST') {
      try {
        const { email, password } = await parseBody(req);
        if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
          res.writeHead(400); res.end(JSON.stringify({ error: 'E-mail en wachtwoord verplicht' })); return;
        }
        if (password.length < 6) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Wachtwoord minstens 6 tekens' })); return;
        }
        const emailLower = email.toLowerCase().trim();
        if (db.users.find(u => u.email === emailLower)) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'E-mail al in gebruik' })); return;
        }
        const user = { id: Date.now(), email: emailLower, password: hash(password), subscription: 'none' };
        db.users.push(user);
        save();
        res.end(JSON.stringify({ token: Buffer.from(emailLower).toString('base64'), email: emailLower }));
      } catch (e) {
        res.writeHead(400); res.end(JSON.stringify({ error: e.message || 'Fout' }));
      }
      return;
    }

    if (pathname === '/api/login' && req.method === 'POST') {
      try {
        const { email, password } = await parseBody(req);
        if (!email || !password) { res.writeHead(400); res.end(JSON.stringify({ error: 'Vul e-mail en wachtwoord in' })); return; }
        const emailLower = email.toLowerCase().trim();
        const user = db.users.find(u => u.email === emailLower && u.password === hash(password));
        if (!user) { res.writeHead(401); res.end(JSON.stringify({ error: 'Ongeldig' })); return; }
        res.end(JSON.stringify({ token: Buffer.from(emailLower).toString('base64'), email: emailLower, subscription: user.subscription }));
      } catch (e) {
        res.writeHead(400); res.end(JSON.stringify({ error: 'Fout' }));
      }
      return;
    }

    if (pathname === '/api/ads' && req.method === 'GET') {
      const ads = [...db.ads].sort((a, b) => b.boosted - a.boosted);
      res.end(JSON.stringify(ads));
      return;
    }

    const user = getUser(req);

    if (pathname === '/api/ads' && req.method === 'POST') {
      if (!user) { res.writeHead(401); res.end(JSON.stringify({ error: 'Login nodig' })); return; }
      try {
        const body = await parseBody(req);
        const { name, phone, category, location } = body;
        if (!name || !phone || !category || !location) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Naam, telefoon, categorie en locatie zijn verplicht' })); return;
        }
        if (body.category !== 'Jobs' && body.age && body.age < 18) {
          res.writeHead(400); res.end(JSON.stringify({ error: 'Leeftijd moet minstens 18 zijn' })); return;
        }
        const ad = {
          id: Date.now(),
          name: String(name).slice(0, 100),
          age: body.age ? Math.max(18, parseInt(body.age)) : null,
          category,
          subcategory: body.subcategory || '',
          location,
          description: String(body.description || '').slice(0, 2000),
          phone: String(phone).slice(0, 50),
          price: body.price ? parseInt(body.price) : null,
          photo: body.photo && body.photo.startsWith('data:image/') ? body.photo : null,
          boosted: 0,
          user_id: user.id
        };
        db.ads.unshift(ad);
        save();
        res.end(JSON.stringify({ id: ad.id }));
      } catch (e) {
        res.writeHead(400); res.end(JSON.stringify({ error: e.message || 'Fout bij plaatsen' }));
      }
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
      if (!user) { res.writeHead(401); res.end(JSON.stringify({ error: 'Login nodig' })); return; }
      const myAds = db.ads.filter(a => a.user_id === user.id);
      res.end(JSON.stringify({ user: { email: user.email, subscription: user.subscription }, ads: myAds }));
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

  let filePath = path.join(__dirname, '../public', pathname === '/' ? 'index.html' : pathname);
  if (!fs.existsSync(filePath)) filePath = path.join(__dirname, '../public/index.html');
  const ext = path.extname(filePath);
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  res.writeHead(200, { 'Content-Type': types[ext] || 'text/plain' });
  res.end(fs.readFileSync(filePath));
});

server.listen(PORT, () => console.log(`MaisonPrivé draait op http://localhost:${PORT}`));
