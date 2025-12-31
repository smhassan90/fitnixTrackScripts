#!/usr/bin/env node

/**
 * Offline Device Sync Script
 * Syncs ZKTeco attendance devices with remote API
 */

const ZKTeco = require('zkteco');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Configuration
let config = null;
const LAST_SYNC_FILE = path.join(__dirname, 'last-sync.json');
const LOG_FILE = path.join(__dirname, 'sync.log');

/**
 * Load configuration from config.json
 */
function loadConfig() {
  try {
    const configPath = path.join(__dirname, 'config.json');
    if (!fs.existsSync(configPath)) {
      throw new Error('config.json not found. Please copy config.example.json to config.json and fill in your settings.');
    }
    
    const configData = fs.readFileSync(configPath, 'utf8');
    config = JSON.parse(configData);
    
    // Override with environment variables if present
    if (process.env.API_KEY) config.api.apiKey = process.env.API_KEY;
    if (process.env.API_BASE_URL) config.api.baseUrl = process.env.API_BASE_URL;
    if (process.env.DEVICE_IP) config.device.ip = process.env.DEVICE_IP;
    if (process.env.DEVICE_PORT) config.device.port = parseInt(process.env.DEVICE_PORT);
    
    // Validate required fields
    if (!config.device.ip || !config.device.port) {
      throw new Error('Device IP and port are required');
    }
    if (!config.api.baseUrl || !config.api.apiKey || !config.api.gymId || !config.api.deviceId) {
      throw new Error('API configuration is incomplete. Check baseUrl, apiKey, gymId, and deviceId');
    }
    
    return config;
  } catch (error) {
    logError('Failed to load configuration', error);
    process.exit(1);
  }
}

/**
 * Log message to console and file
 */
function log(message, level = 'INFO') {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] [${level}] ${message}`;
  
  console.log(logMessage);
  
  try {
    fs.appendFileSync(LOG_FILE, logMessage + '\n');
  } catch (error) {
    console.error('Failed to write to log file:', error.message);
  }
}

/**
 * Log error
 */
function logError(message, error) {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : '';
  log(`${message}: ${errorMessage}`, 'ERROR');
  if (stack) {
    log(`Stack trace: ${stack}`, 'ERROR');
  }
}

/**
 * Get last sync time
 */
function getLastSyncTime(forceFullSync = false) {
  if (forceFullSync) {
    log('Full sync requested - ignoring last sync time');
    return null;
  }
  
  try {
    if (fs.existsSync(LAST_SYNC_FILE)) {
      const data = fs.readFileSync(LAST_SYNC_FILE, 'utf8');
      const lastSync = JSON.parse(data);
      return lastSync.lastSyncAt ? new Date(lastSync.lastSyncAt) : null;
    }
  } catch (error) {
    logError('Failed to read last sync time', error);
  }
  return null;
}

/**
 * Clear last sync time (force full sync on next run)
 */
function clearLastSyncTime() {
  try {
    if (fs.existsSync(LAST_SYNC_FILE)) {
      fs.unlinkSync(LAST_SYNC_FILE);
      log('Last sync time cleared - next sync will be full sync');
    }
  } catch (error) {
    logError('Failed to clear last sync time', error);
  }
}

/**
 * Update last sync time
 */
function updateLastSyncTime() {
  try {
    const syncData = {
      lastSyncAt: new Date().toISOString(),
      timestamp: Date.now()
    };
    fs.writeFileSync(LAST_SYNC_FILE, JSON.stringify(syncData, null, 2));
    log('Last sync time updated');
  } catch (error) {
    logError('Failed to update last sync time', error);
  }
}

/**
 * Connect to ZKTeco device
 */
async function connectToDevice() {
  try {
    // zkteco package expects array of devices with deviceIp and devicePort
    const device = new ZKTeco([{
      deviceIp: config.device.ip,
      devicePort: String(config.device.port) // Must be string
    }]);
    
    // Connect to all devices
    await device.connectAll();
    log(`Connected to device at ${config.device.ip}:${config.device.port}`);
    return device;
  } catch (error) {
    throw error;
  }
}

/**
 * Disconnect from device
 */
async function disconnectDevice(device) {
  try {
    if (device && typeof device.disconnect === 'function') {
      await device.disconnect(config.device.ip);
      log('Disconnected from device');
    }
  } catch (error) {
    logError('Error disconnecting device', error);
  }
}

/**
 * Fetch users from device
 */
async function fetchUsers(device) {
  try {
    // zkteco package methods are async and take deviceIp as parameter
    const users = await device.getUsers(config.device.ip);
    
    if (users === null || users === undefined) {
      log('Warning: getUsers returned null/undefined. Device may not be properly connected.');
      return [];
    }
    
    if (!Array.isArray(users)) {
      log(`Warning: getUsers returned non-array: ${typeof users}. Converting to array.`);
      return Array.isArray(users) ? users : [];
    }
    
    log(`Fetched ${users.length} users from device`);
    
    // Log first user as sample if available
    if (users.length > 0) {
      log(`Sample user: ${JSON.stringify(users[0])}`);
    }
    
    return users;
  } catch (error) {
    logError('Error fetching users from device', error);
    throw error;
  }
}

/**
 * Fetch attendance logs from device
 */
async function fetchAttendance(device, startTime = null) {
  try {
    // zkteco package methods are async and take deviceIp as parameter
    const logs = await device.getAttendances(config.device.ip);
    
    if (logs === null || logs === undefined) {
      log('Warning: getAttendances returned null/undefined.');
      log('This could mean:');
      log('  1. No attendance records on device');
      log('  2. Device connection issue');
      log('  3. Device needs to be reconnected');
      
      // Try to verify connection is still active
      try {
        const deviceTime = await device.getTime(config.device.ip);
        if (deviceTime) {
          log('Device connection is still active (time retrieved successfully)');
          log('Likely no attendance records on device');
        }
      } catch (error) {
        log('Warning: Could not verify device connection');
      }
      
      return [];
    }
    
    if (!Array.isArray(logs)) {
      log(`Warning: getAttendances returned non-array: ${typeof logs}. Converting to array.`);
      return Array.isArray(logs) ? logs : [];
    }
    
    let filteredLogs = logs;
    
    // Filter logs by startTime if provided
    if (startTime && logs && logs.length > 0) {
      filteredLogs = logs.filter(log => {
        // Handle different timestamp formats
        let timestamp = log.timestamp || log.time || log.date;
        if (!timestamp) {
          log('Warning: Attendance log missing timestamp field');
          return false;
        }
        
        if (typeof timestamp === 'string') {
          timestamp = new Date(timestamp).getTime() / 1000;
        }
        // If timestamp is a number, it's likely in seconds
        if (typeof timestamp === 'number') {
          const logTime = new Date(timestamp * 1000);
          return logTime >= startTime;
        }
        // If it's a Date object or ISO string
        const logTime = timestamp instanceof Date ? timestamp : new Date(timestamp);
        return logTime >= startTime;
      });
    }
    
    log(`Fetched ${filteredLogs.length} attendance logs from device (${logs.length} total)`);
    
    // Log first log as sample if available
    if (filteredLogs.length > 0) {
      log(`Sample attendance log: ${JSON.stringify(filteredLogs[0])}`);
    }
    
    return filteredLogs;
  } catch (error) {
    logError('Error fetching attendance from device', error);
    throw error;
  }
}

/**
 * Retry function with exponential backoff
 */
async function retryWithBackoff(fn, attempts = 3, delayMs = 5000) {
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === attempts - 1) {
        throw error;
      }
      const backoffDelay = delayMs * Math.pow(2, i);
      log(`Attempt ${i + 1} failed, retrying in ${backoffDelay}ms...`);
      await new Promise(resolve => setTimeout(resolve, backoffDelay));
    }
  }
}

/**
 * Sync users to API
 */
async function syncUsers(users) {
  const url = `${config.api.baseUrl}/api/device/${config.api.deviceId}/sync-users-offline`;
  
  try {
    log(`Syncing ${users.length} users to API...`);
    log(`API URL: ${url}`);
    
    const response = await retryWithBackoff(async () => {
      return await axios.post(url, {
        users: users,
        apiKey: config.api.apiKey
      }, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.api.apiKey}` // Also send in header (common for JWT)
        },
        timeout: 30000
      });
    }, config.sync.retryAttempts, config.sync.retryDelayMs);
    
    const mappedCount = response.data.mapped || 0;
    const totalUsers = response.data.users?.length || users.length;
    
    log(`Users synced successfully: ${totalUsers} users saved, ${mappedCount} linked to members`);
    
    if (mappedCount === 0 && totalUsers > 0) {
      log('Note: Users were saved but not linked to members. This is normal if:');
      log('  1. No matching members exist in your database yet');
      log('  2. Member names/card numbers don\'t match device user data');
      log('  3. You need to manually link users to members in your system');
    }
    
    return response.data;
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      const errorData = error.response.data;
      
      // Better error message extraction
      let errorMessage = error.response.statusText;
      let errorDetails = null;
      
      if (errorData) {
        if (typeof errorData === 'string') {
          errorMessage = errorData;
        } else if (errorData.error) {
          // Handle nested error object
          if (typeof errorData.error === 'string') {
            errorMessage = errorData.error;
          } else if (errorData.error.message) {
            errorMessage = errorData.error.message;
            errorDetails = errorData.error;
          } else {
            errorMessage = JSON.stringify(errorData.error);
          }
        } else if (errorData.message) {
          errorMessage = errorData.message;
        } else {
          errorMessage = JSON.stringify(errorData);
        }
      }
      
      logError(`API error syncing users: ${status} - ${errorMessage}`);
      logError(`Request URL: ${url}`);
      
      if (errorDetails && errorDetails.code) {
        logError(`Error code: ${errorDetails.code}`);
      }
      
      if (status === 401) {
        log('Troubleshooting:');
        log('1. Check if your API key (JWT token) is valid and not expired');
        log('2. Verify the API key matches the device configuration on the server');
        log('3. Check if the API expects the key in Authorization header or request body');
        log('4. Ensure the deviceId exists in your database');
      } else if (status === 404) {
        logError('Endpoint not found (404)');
        log('Troubleshooting:');
        log(`1. Verify the endpoint exists: ${url}`);
        log('2. Check if the API route is deployed: POST /api/device/:deviceId/sync-users-offline');
        log('3. Ensure deviceId is correct in config.json');
        log('4. Check your API base URL is correct');
        log('5. The endpoint may need to be created in your Vercel API');
      } else if (status === 500) {
        logError('Internal server error (500)');
        log('Troubleshooting:');
        log('1. Check your API endpoint implementation');
        log('2. The API should NOT try to connect to the device');
        log('3. The API should only receive data and save to database');
        log('4. Check API server logs for detailed error');
        if (errorMessage.includes('connect to device')) {
          log('');
          log('⚠ IMPORTANT: Your API is trying to connect to the device!');
          log('The API runs on Vercel (cloud) and cannot reach your local device.');
          log('The sync script (running locally) should connect to the device,');
          log('fetch the data, and send it to the API. The API should only save the data.');
        }
      } else {
        logError(`Unexpected error: ${status}`);
        if (errorData) {
          logError(`Response data: ${JSON.stringify(errorData, null, 2)}`);
        }
      }
    } else if (error.request) {
      logError('No response received from API');
      logError(`Request URL: ${url}`);
      logError('Check your internet connection and API URL');
    } else {
      logError('Failed to sync users to API', error);
    }
    throw error;
  }
}

/**
 * Process attendance logs with rules
 * Rules:
 * - Multiple check-ins → pick first
 * - Multiple check-outs → pick last
 * - If checkout missing → create 1 hour after check-in
 * - If check-in missing → create 1 hour before checkout
 */
function processAttendanceLogs(logs) {
  // Group logs by user and date
  const grouped = {};
  
  logs.forEach(log => {
    const userId = log.uid || log.userId || log.user_id;
    if (!userId) {
      log('Warning: Skipping log entry without user ID', 'WARN');
      return;
    }
    
    // Handle different timestamp formats
    let timestamp = log.timestamp;
    if (typeof timestamp === 'string') {
      timestamp = new Date(timestamp).getTime() / 1000;
    }
    const logDate = new Date(timestamp * 1000);
    const dateKey = logDate.toISOString().split('T')[0]; // YYYY-MM-DD
    const key = `${userId}_${dateKey}`;
    
    if (!grouped[key]) {
      grouped[key] = {
        userId: userId,
        date: dateKey,
        checkIns: [],
        checkOuts: []
      };
    }
    
    // Determine if it's check-in or check-out based on type or time
    // Type 0 = check-in, Type 1 = check-out (ZKTeco standard)
    const isCheckIn = log.type === 0 || log.type === '0' || log.type === undefined || log.type === null;
    const logTime = new Date(timestamp * 1000);
    
    if (isCheckIn) {
      grouped[key].checkIns.push(logTime);
    } else {
      grouped[key].checkOuts.push(logTime);
    }
  });
  
  // Process each group
  const processedLogs = [];
  
  Object.values(grouped).forEach(group => {
    // Sort check-ins and check-outs
    group.checkIns.sort((a, b) => a - b);
    group.checkOuts.sort((a, b) => a - b);
    
    // Apply rules
    let checkIn = group.checkIns.length > 0 ? group.checkIns[0] : null; // First check-in
    let checkOut = group.checkOuts.length > 0 ? group.checkOuts[group.checkOuts.length - 1] : null; // Last check-out
    
    // If checkout missing → create 1 hour after check-in
    if (checkIn && !checkOut) {
      checkOut = new Date(checkIn.getTime() + 60 * 60 * 1000); // Add 1 hour
    }
    
    // If check-in missing → create 1 hour before checkout
    if (checkOut && !checkIn) {
      checkIn = new Date(checkOut.getTime() - 60 * 60 * 1000); // Subtract 1 hour
    }
    
    // Create attendance record
    if (checkIn && checkOut) {
      processedLogs.push({
        userId: group.userId,
        date: group.date,
        checkIn: checkIn.toISOString(),
        checkOut: checkOut.toISOString(),
        checkInTimestamp: Math.floor(checkIn.getTime() / 1000),
        checkOutTimestamp: Math.floor(checkOut.getTime() / 1000)
      });
    }
  });
  
  log(`Processed ${processedLogs.length} attendance records from ${logs.length} raw logs`);
  return processedLogs;
}

/**
 * Sync attendance to API
 */
async function syncAttendance(logs, lastSyncAt) {
  const url = `${config.api.baseUrl}/api/device/${config.api.deviceId}/sync-attendance-offline`;
  
  try {
    log(`Syncing ${logs.length} attendance records to API...`);
    log(`API URL: ${url}`);
    
    const response = await retryWithBackoff(async () => {
      return await axios.post(url, {
        logs: logs,
        lastSyncAt: lastSyncAt ? lastSyncAt.toISOString() : null,
        apiKey: config.api.apiKey
      }, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.api.apiKey}` // Also send in header (common for JWT)
        },
        timeout: 60000
      });
    }, config.sync.retryAttempts, config.sync.retryDelayMs);
    
    const synced = response.data.synced || 0;
    const errors = response.data.errors || 0;
    log(`Attendance synced successfully: ${synced} records synced, ${errors} errors`);
    return response.data;
  } catch (error) {
    if (error.response) {
      const status = error.response.status;
      const errorData = error.response.data;
      
      // Better error message extraction
      let errorMessage = error.response.statusText;
      let errorDetails = null;
      
      if (errorData) {
        if (typeof errorData === 'string') {
          errorMessage = errorData;
        } else if (errorData.error) {
          // Handle nested error object
          if (typeof errorData.error === 'string') {
            errorMessage = errorData.error;
          } else if (errorData.error.message) {
            errorMessage = errorData.error.message;
            errorDetails = errorData.error;
          } else {
            errorMessage = JSON.stringify(errorData.error);
          }
        } else if (errorData.message) {
          errorMessage = errorData.message;
        } else {
          errorMessage = JSON.stringify(errorData);
        }
      }
      
      logError(`API error syncing attendance: ${status} - ${errorMessage}`);
      logError(`Request URL: ${url}`);
      
      if (errorDetails && errorDetails.code) {
        logError(`Error code: ${errorDetails.code}`);
      }
      
      if (status === 401) {
        log('Troubleshooting:');
        log('1. Check if your API key (JWT token) is valid and not expired');
        log('2. Verify the API key matches the device configuration on the server');
        log('3. Check if the API expects the key in Authorization header or request body');
        log('4. Ensure the deviceId exists in your database');
      } else if (status === 404) {
        logError('Endpoint not found (404)');
        log('Troubleshooting:');
        log(`1. Verify the endpoint exists: ${url}`);
        log('2. Check if the API route is deployed: POST /api/device/:deviceId/sync-attendance-offline');
        log('3. Ensure deviceId is correct in config.json');
        log('4. Check your API base URL is correct');
        log('5. The endpoint may need to be created in your Vercel API');
      } else if (status === 500) {
        logError('Internal server error (500)');
        log('Troubleshooting:');
        log('1. Check your API endpoint implementation');
        log('2. The API should NOT try to connect to the device');
        log('3. The API should only receive data and save to database');
        log('4. Check API server logs for detailed error');
        if (errorMessage.includes('connect to device')) {
          log('');
          log('⚠ IMPORTANT: Your API is trying to connect to the device!');
          log('The API runs on Vercel (cloud) and cannot reach your local device.');
          log('The sync script (running locally) should connect to the device,');
          log('fetch the data, and send it to the API. The API should only save the data.');
        }
      } else {
        logError(`Unexpected error: ${status}`);
        if (errorData) {
          logError(`Response data: ${JSON.stringify(errorData, null, 2)}`);
        }
      }
    } else if (error.request) {
      logError('No response received from API');
      logError(`Request URL: ${url}`);
      logError('Check your internet connection and API URL');
    } else {
      logError('Failed to sync attendance to API', error);
    }
    throw error;
  }
}

/**
 * Main sync function
 */
async function performSync(forceFullSync = false) {
  log('=== Starting sync ===');
  if (forceFullSync) {
    log('Full sync mode: Will fetch all data from device');
  }
  const syncStartTime = Date.now();
  let device = null;
  
  try {
    // Load configuration
    loadConfig();
    
    // Connect to device
    device = await retryWithBackoff(
      () => connectToDevice(),
      config.sync.retryAttempts,
      config.sync.retryDelayMs
    );
    
    // Sync users
    try {
      const users = await fetchUsers(device);
      if (users.length > 0) {
        await syncUsers(users);
      } else {
        log('No users found on device');
      }
    } catch (error) {
      logError('Failed to sync users', error);
      // Continue with attendance sync even if user sync fails
    }
    
    // Sync attendance
    try {
      const lastSyncTime = getLastSyncTime(forceFullSync);
      if (lastSyncTime) {
        log(`Fetching attendance logs since ${lastSyncTime.toISOString()}`);
      } else {
        log('No previous sync found, fetching all attendance logs');
      }
      
      const rawLogs = await fetchAttendance(device, lastSyncTime);
      
      if (rawLogs.length > 0) {
        const processedLogs = processAttendanceLogs(rawLogs);
        if (processedLogs.length > 0) {
          await syncAttendance(processedLogs, lastSyncTime);
          updateLastSyncTime();
        } else {
          log('No attendance records to sync after processing');
        }
      } else {
        log('No new attendance logs to sync');
        // Still update sync time if we successfully checked
        updateLastSyncTime();
      }
    } catch (error) {
      logError('Failed to sync attendance', error);
      throw error;
    }
    
    const syncDuration = ((Date.now() - syncStartTime) / 1000).toFixed(2);
    log(`=== Sync completed successfully in ${syncDuration}s ===`);
    
  } catch (error) {
    logError('Sync failed', error);
    throw error;
  } finally {
    // Always disconnect
    if (device) {
      await disconnectDevice(device);
    }
  }
}

/**
 * Main entry point
 */
async function main() {
  const args = process.argv.slice(2);
  const continuousMode = args.includes('--continuous') || args.includes('-c');
  const fullSyncMode = args.includes('--full-sync') || args.includes('--force') || args.includes('-f');
  
  // If full sync requested, clear last sync time
  if (fullSyncMode) {
    clearLastSyncTime();
  }
  
  if (continuousMode) {
    log('Starting in continuous mode');
    if (fullSyncMode) {
      log('Full sync mode enabled - first sync will fetch all data');
    }
    const intervalMs = (config?.sync?.intervalMinutes || 60) * 60 * 1000;
    
    // Run immediately with full sync if requested
    await performSync(fullSyncMode).catch(() => {
      // Error already logged
    });
    
    // Then run on interval (normal incremental sync)
    setInterval(async () => {
      await performSync(false).catch(() => {
        // Error already logged
      });
    }, intervalMs);
    
    log(`Sync will run every ${config?.sync?.intervalMinutes || 60} minutes`);
  } else {
    // Single run mode
    try {
      await performSync(fullSyncMode);
      process.exit(0);
    } catch (error) {
      process.exit(1);
    }
  }
}

// Run if executed directly
if (require.main === module) {
  main().catch(error => {
    logError('Fatal error', error);
    process.exit(1);
  });
}

module.exports = { performSync, loadConfig };

