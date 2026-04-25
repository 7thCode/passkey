const express = require('express');
const cors = require('cors');
const session = require('express-session');
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require('@simplewebauthn/server');

const app = express();
const PORT = 3001;
const RP_NAME = 'Passkey Demo';
const RP_ID = 'localhost';
const ORIGIN = 'http://localhost:5173';

app.use(cors({ origin: ORIGIN, credentials: true }));
app.use(express.json());
app.use(session({
  secret: 'passkey-demo-secret-key',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, sameSite: 'lax' },
}));

// In-memory store: username -> { id, username, credentials[] }
const users = new Map();

function getOrCreateUser(username) {
  if (!users.has(username)) {
    users.set(username, {
      id: Buffer.from(username).toString('base64url'),
      username,
      credentials: [],
    });
  }
  return users.get(username);
}

// --- Registration ---

app.post('/register/start', async (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ error: 'username required' });

  const user = getOrCreateUser(username);

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userName: username,
    userID: new TextEncoder().encode(user.id),
    attestationType: 'none',
    excludeCredentials: user.credentials.map(c => ({
      id: c.id,
      transports: c.transports,
    })),
    authenticatorSelection: {
      residentKey: 'preferred',
      userVerification: 'preferred',
    },
  });

  req.session.challenge = options.challenge;
  req.session.pendingUsername = username;
  res.json(options);
});

app.post('/register/finish', async (req, res) => {
  const username = req.session.pendingUsername;
  if (!username) return res.status(400).json({ error: 'session expired' });

  const user = users.get(username);
  if (!user) return res.status(400).json({ error: 'user not found' });

  try {
    const verification = await verifyRegistrationResponse({
      response: req.body,
      expectedChallenge: req.session.challenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
    });

    if (!verification.verified) {
      return res.status(400).json({ error: 'verification failed' });
    }

    const { credential } = verification.registrationInfo;
    user.credentials.push({
      id: credential.id,
      publicKey: credential.publicKey,
      counter: credential.counter,
      transports: req.body.response.transports ?? [],
    });

    req.session.challenge = null;
    req.session.pendingUsername = null;
    res.json({ verified: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// --- Authentication ---

app.post('/login/start', async (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ error: 'username required' });

  const user = users.get(username);
  if (!user || user.credentials.length === 0) {
    return res.status(400).json({ error: 'user not registered' });
  }

  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    allowCredentials: user.credentials.map(c => ({
      id: c.id,
      transports: c.transports,
    })),
    userVerification: 'preferred',
  });

  req.session.challenge = options.challenge;
  req.session.pendingUsername = username;
  res.json(options);
});

app.post('/login/finish', async (req, res) => {
  const username = req.session.pendingUsername;
  if (!username) return res.status(400).json({ error: 'session expired' });

  const user = users.get(username);
  if (!user) return res.status(400).json({ error: 'user not found' });

  const credential = user.credentials.find(c => c.id === req.body.id);
  if (!credential) return res.status(400).json({ error: 'credential not found' });

  try {
    const verification = await verifyAuthenticationResponse({
      response: req.body,
      expectedChallenge: req.session.challenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      credential: {
        id: credential.id,
        publicKey: credential.publicKey,
        counter: credential.counter,
        transports: credential.transports,
      },
    });

    if (!verification.verified) {
      return res.status(400).json({ error: 'verification failed' });
    }

    credential.counter = verification.authenticationInfo.newCounter;
    req.session.challenge = null;
    req.session.pendingUsername = null;
    req.session.loggedInAs = username;
    res.json({ verified: true, username });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// --- Session ---

app.get('/me', (req, res) => {
  res.json({ username: req.session.loggedInAs ?? null });
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.listen(PORT, () => {
  console.log(`Server: http://localhost:${PORT}`);
});
