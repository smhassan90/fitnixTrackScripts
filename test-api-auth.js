#!/usr/bin/env node

/**
 * Test API Authentication
 * Tests if the API key works with the API endpoints
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSuccess(message) {
  log(`✓ ${message}`, 'green');
}

function logError(message) {
  log(`✗ ${message}`, 'red');
}

function logInfo(message) {
  log(`ℹ ${message}`, 'cyan');
}

function logWarning(message) {
  log(`⚠ ${message}`, 'yellow');
}

// Load configuration
function loadConfig() {
  try {
    const configPath = path.join(__dirname, 'config.json');
    if (!fs.existsSync(configPath)) {
      logError('config.json not found!');
      process.exit(1);
    }
    
    const configData = fs.readFileSync(configPath, 'utf8');
    const config = JSON.parse(configData);
    
    // Override with environment variables if present
    if (process.env.API_KEY) config.api.apiKey = process.env.API_KEY;
    if (process.env.API_BASE_URL) config.api.baseUrl = process.env.API_BASE_URL;
    
    return config;
  } catch (error) {
    logError(`Failed to load configuration: ${error.message}`);
    process.exit(1);
  }
}

// Decode JWT to check expiration
function decodeJWT(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }
    
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
    return payload;
  } catch (error) {
    return null;
  }
}

async function testAPIAuth() {
  console.log('');
  log('========================================', 'blue');
  log('API Authentication Test', 'blue');
  log('========================================', 'blue');
  console.log('');
  
  const config = loadConfig();
  
  // Test 1: Check JWT Token
  log('Step 1: Checking API Key (JWT Token)...', 'cyan');
  console.log('');
  
  if (!config.api.apiKey) {
    logError('API key is missing in config.json');
    process.exit(1);
  }
  
  logSuccess('API key found in config');
  
  // Decode JWT to check expiration
  const jwtPayload = decodeJWT(config.api.apiKey);
  if (jwtPayload) {
    logInfo(`JWT Token Details:`);
    logInfo(`  - User ID: ${jwtPayload.id || 'N/A'}`);
    logInfo(`  - Email: ${jwtPayload.email || 'N/A'}`);
    logInfo(`  - Gym ID: ${jwtPayload.gymId || 'N/A'}`);
    
    if (jwtPayload.exp) {
      const expirationDate = new Date(jwtPayload.exp * 1000);
      const now = new Date();
      const isExpired = expirationDate < now;
      
      if (isExpired) {
        logError(`Token is EXPIRED! Expired on: ${expirationDate.toISOString()}`);
        logWarning('You need to generate a new API key/token');
      } else {
        logSuccess(`Token is valid until: ${expirationDate.toISOString()}`);
        const daysUntilExpiry = Math.floor((expirationDate - now) / (1000 * 60 * 60 * 24));
        logInfo(`  (${daysUntilExpiry} days remaining)`);
      }
    } else {
      logWarning('Token expiration not found in JWT payload');
    }
  } else {
    logWarning('Could not decode JWT token (may not be a JWT)');
  }
  
  console.log('');
  
  // Test 2: Test API Endpoint with Body Auth
  log('Step 2: Testing API with API key in request body...', 'cyan');
  console.log('');
  
  const url = `${config.api.baseUrl}/api/device/${config.api.deviceId}/sync-users-offline`;
  logInfo(`Testing endpoint: ${url}`);
  console.log('');
  
  try {
    const response = await axios.post(url, {
      users: [],
      apiKey: config.api.apiKey
    }, {
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 10000,
      validateStatus: () => true // Don't throw on any status
    });
    
    if (response.status === 200 || response.status === 201) {
      logSuccess('API key in body: SUCCESS');
    } else if (response.status === 401) {
      logError('API key in body: FAILED (401 Unauthorized)');
      logInfo(`Response: ${JSON.stringify(response.data)}`);
    } else {
      logWarning(`API key in body: Status ${response.status}`);
      logInfo(`Response: ${JSON.stringify(response.data)}`);
    }
  } catch (error) {
    if (error.response) {
      logError(`API key in body: FAILED (${error.response.status})`);
      logInfo(`Response: ${JSON.stringify(error.response.data)}`);
    } else {
      logError(`API key in body: FAILED (Network error)`);
      logInfo(`Error: ${error.message}`);
    }
  }
  
  console.log('');
  
  // Test 3: Test API Endpoint with Header Auth
  log('Step 3: Testing API with API key in Authorization header...', 'cyan');
  console.log('');
  
  try {
    const response = await axios.post(url, {
      users: [],
      apiKey: config.api.apiKey
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.api.apiKey}`
      },
      timeout: 10000,
      validateStatus: () => true
    });
    
    if (response.status === 200 || response.status === 201) {
      logSuccess('API key in header: SUCCESS');
    } else if (response.status === 401) {
      logError('API key in header: FAILED (401 Unauthorized)');
      logInfo(`Response: ${JSON.stringify(response.data)}`);
    } else {
      logWarning(`API key in header: Status ${response.status}`);
      logInfo(`Response: ${JSON.stringify(response.data)}`);
    }
  } catch (error) {
    if (error.response) {
      logError(`API key in header: FAILED (${error.response.status})`);
      logInfo(`Response: ${JSON.stringify(error.response.data)}`);
    } else {
      logError(`API key in header: FAILED (Network error)`);
      logInfo(`Error: ${error.message}`);
    }
  }
  
  console.log('');
  log('========================================', 'blue');
  log('Test Summary', 'blue');
  log('========================================', 'blue');
  console.log('');
  logInfo('If both methods failed with 401:');
  logInfo('1. Your API key may be expired - generate a new one');
  logInfo('2. The deviceId may not exist in your database');
  logInfo('3. The API endpoint may require different authentication');
  logInfo('4. Check your API endpoint implementation');
  console.log('');
}

// Run test
testAPIAuth().catch(error => {
  logError(`Fatal error: ${error.message}`);
  if (error.stack) {
    console.error(error.stack);
  }
  process.exit(1);
});

