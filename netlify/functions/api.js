const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const serverless = require("serverless-http");
const PORT = process.env.PORT || 3000;
const PORTAL_URL = process.env.PORTAL_URL || 'https://portal.syncsimple.vip';

// Static API token - store this securely in production (e.g., environment variable)
const STATIC_API_TOKEN = process.env.STATIC_API_TOKEN || 'sync-simple-static-token-12345';

// Middleware
app.use(cors());
app.use(express.json());


// Middleware to validate static token
const validateStaticToken = (req, res, next) => {
  const token = req.headers['x-api-token'] || req.query.token;
  
  if (token && token === STATIC_API_TOKEN) {
    req.staticTokenValid = true;
    return next();
  }
  
  next();
};

app.use(validateStaticToken);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Login endpoint - proxies to main portal
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    // Call the main portal's login endpoint
    const response = await fetch(`${PORTAL_URL}/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    // Return success with user data and redirect URL
    res.json({
      success: true,
      user: data.user,
      redirectUrl: `${PORTAL_URL}/dashboard`,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// New endpoint: Get static token info (for authenticated users only)
app.get('/api/static-token', (req, res) => {
  if (req.staticTokenValid) {
    res.json({
      success: true,
      message: 'Static token is valid',
      token: STATIC_API_TOKEN,
      usage: 'Include "x-api-token" header or "token" query parameter in your requests',
    });
  } else {
    res.status(401).json({ error: 'Unauthorized. Valid static token required.' });
  }
});

// Example protected endpoint using static token
app.get('/api/protected', (req, res) => {
  if (req.staticTokenValid) {
    res.json({
      success: true,
      message: 'You have access to this protected endpoint',
      data: { timestamp: new Date().toISOString() },
    });
  } else {
    res.status(401).json({ error: 'Unauthorized. Valid static token required.' });
  }
});

// Proxy endpoint for portal API calls with static token
app.post('/api/proxy', async (req, res) => {
  if (!req.staticTokenValid) {
    return res.status(401).json({ error: 'Unauthorized. Valid static token required.' });
  }

  try {
    const { endpoint, method = 'GET', body: requestBody, headers: customHeaders } = req.body;

    if (!endpoint) {
      return res.status(400).json({ error: 'Endpoint parameter required' });
    }

    const url = `${PORTAL_URL}${endpoint}`;
    const fetchOptions = {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...customHeaders,
      },
    };

    if (requestBody && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
      fetchOptions.body = JSON.stringify(requestBody);
    }

    const response = await fetch(url, fetchOptions);
    const data = await response.json();

    res.status(response.status).json(data);
  } catch (error) {
    console.error('Proxy error:', error);
    res.status(500).json({ error: 'Proxy request failed. Please try again.' });
  }
});



module.exports.handler = serverless(app);
