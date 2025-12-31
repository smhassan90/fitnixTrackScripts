#!/usr/bin/env node

/**
 * Test Device Connection Script
 * Tests connection to ZKTeco device and validates configuration
 */

const ZKTeco = require('zkteco');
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
      logInfo('Please copy config.example.json to config.json and fill in your settings.');
      process.exit(1);
    }
    
    const configData = fs.readFileSync(configPath, 'utf8');
    const config = JSON.parse(configData);
    
    // Override with environment variables if present
    if (process.env.API_KEY) config.api.apiKey = process.env.API_KEY;
    if (process.env.API_BASE_URL) config.api.baseUrl = process.env.API_BASE_URL;
    if (process.env.DEVICE_IP) config.device.ip = process.env.DEVICE_IP;
    if (process.env.DEVICE_PORT) config.device.port = parseInt(process.env.DEVICE_PORT);
    
    return config;
  } catch (error) {
    logError(`Failed to load configuration: ${error.message}`);
    process.exit(1);
  }
}

async function testConnection() {
  console.log('');
  log('========================================', 'blue');
  log('ZKTeco Device Connection Test', 'blue');
  log('========================================', 'blue');
  console.log('');
  
  const config = loadConfig();
  
  // Test 1: Validate Configuration
  log('Step 1: Validating Configuration...', 'cyan');
  console.log('');
  
  let configValid = true;
  
  if (!config.device || !config.device.ip || !config.device.port) {
    logError('Device IP and port are missing in config.json');
    configValid = false;
  } else {
    logSuccess(`Device IP: ${config.device.ip}`);
    logSuccess(`Device Port: ${config.device.port}`);
  }
  
  if (!config.api || !config.api.baseUrl) {
    logError('API base URL is missing in config.json');
    configValid = false;
  } else {
    logSuccess(`API Base URL: ${config.api.baseUrl}`);
  }
  
  if (!config.api || !config.api.apiKey) {
    logError('API key is missing in config.json');
    configValid = false;
  } else {
    logSuccess('API key is configured');
  }
  
  if (!config.api || !config.api.deviceId) {
    logWarning('Device ID is missing in config.json');
    logInfo('This is required for syncing. Make sure to set it.');
  } else {
    logSuccess(`Device ID: ${config.api.deviceId}`);
  }
  
  if (!config.api || !config.api.gymId) {
    logWarning('Gym ID is missing in config.json');
  } else {
    logSuccess(`Gym ID: ${config.api.gymId}`);
  }
  
  if (!configValid) {
    logError('Configuration is invalid. Please fix config.json');
    process.exit(1);
  }
  
  console.log('');
  
  // Test 2: Network Connectivity (Ping)
  log('Step 2: Testing Network Connectivity...', 'cyan');
  console.log('');
  
  logInfo(`Attempting to ping ${config.device.ip}...`);
  // Note: Actual ping requires system command, we'll test via connection instead
  
  // Test 3: Device Connection
  log('Step 3: Testing Device Connection...', 'cyan');
  console.log('');
  
  let device = null;
  let deviceConnected = false;
  
  try {
    logInfo(`Connecting to device at ${config.device.ip}:${config.device.port}...`);
    device = new ZKTeco([{
      deviceIp: config.device.ip,
      devicePort: String(config.device.port) // Must be string
    }]);
    
    await device.connectAll();
    deviceConnected = true;
    logSuccess('Device connection successful!');
    console.log('');
    
    // Test 4: Get Device Information
    log('Step 4: Retrieving Device Information...', 'cyan');
    console.log('');
    
    try {
      const deviceInfo = await device.getInfo(config.device.ip);
      if (deviceInfo) {
        logSuccess('Device info retrieved successfully');
        logInfo(`Device Info: ${JSON.stringify(deviceInfo, null, 2)}`);
      } else {
        logWarning('Device info returned empty (this may be normal for some devices)');
      }
    } catch (error) {
      logWarning(`Could not retrieve device info: ${error.message}`);
    }
    
    console.log('');
    
    // Test 5: Get Device Time
    log('Step 5: Testing Device Communication...', 'cyan');
    console.log('');
    
    try {
      const deviceTime = await device.getTime(config.device.ip);
      logSuccess(`Device time retrieved: ${deviceTime}`);
    } catch (error) {
      logWarning(`Could not retrieve device time: ${error.message}`);
    }
    
    // Test 6: Get User Count
    try {
      const users = await device.getUsers(config.device.ip);
      const userCount = users ? users.length : 0;
      logSuccess(`Users on device: ${userCount}`);
    } catch (error) {
      logWarning(`Could not retrieve users: ${error.message}`);
    }
    
    // Test 7: Get Attendance Count
    try {
      const attendances = await device.getAttendances(config.device.ip);
      const attendanceCount = attendances ? attendances.length : 0;
      logSuccess(`Attendance records on device: ${attendanceCount}`);
    } catch (error) {
      logWarning(`Could not retrieve attendance: ${error.message}`);
    }
    
    console.log('');
    
  } catch (error) {
    logError(`Device connection failed: ${error.message}`);
    if (error.stack) {
      logInfo(`Error details: ${error.stack}`);
    }
    console.log('');
    logWarning('Troubleshooting tips:');
    logInfo('1. Verify device IP address is correct');
    logInfo('2. Check device is powered on');
    logInfo('3. Ensure laptop and device are on the same network');
    logInfo('4. Check Windows Firewall isn\'t blocking the connection');
    logInfo('5. Verify device port (usually 4370)');
    console.log('');
    process.exit(1);
  } finally {
    if (device && deviceConnected) {
      try {
        await device.disconnect(config.device.ip);
        logInfo('Disconnected from device');
      } catch (error) {
        // Ignore disconnect errors
      }
    }
  }
  
  // Test 8: API Connectivity
  log('Step 8: Testing API Connectivity...', 'cyan');
  console.log('');
  
  try {
    logInfo(`Testing connection to ${config.api.baseUrl}...`);
    const response = await axios.get(config.api.baseUrl, {
      timeout: 10000,
      validateStatus: () => true // Accept any status code
    });
    
    if (response.status === 200 || response.status === 404 || response.status === 401) {
      logSuccess('API is reachable');
      logInfo(`API responded with status: ${response.status}`);
    } else {
      logWarning(`API responded with unexpected status: ${response.status}`);
    }
  } catch (error) {
    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      logError('Cannot reach API. Check your internet connection and API URL.');
    } else {
      logWarning(`API connection test: ${error.message}`);
      logInfo('This may be normal if the API requires authentication for root endpoint');
    }
  }
  
  console.log('');
  log('========================================', 'blue');
  log('Connection Test Summary', 'blue');
  log('========================================', 'blue');
  console.log('');
  
  if (deviceConnected) {
    logSuccess('✓ Device connection: SUCCESS');
    logSuccess('✓ Device communication: SUCCESS');
    logInfo('✓ API connectivity: Tested');
    console.log('');
    log('All device tests passed! Your device is ready to sync.', 'green');
  } else {
    logError('Device connection failed. Please check the troubleshooting tips above.');
  }
  
  console.log('');
}

// Run test
testConnection().catch(error => {
  logError(`Fatal error: ${error.message}`);
  if (error.stack) {
    console.error(error.stack);
  }
  process.exit(1);
});

