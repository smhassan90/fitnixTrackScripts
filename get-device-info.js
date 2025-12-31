#!/usr/bin/env node

/**
 * Get Device Information Script
 * Connects to ZKTeco device and retrieves device information
 */

const ZKTeco = require('zkteco');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

// Load configuration
function loadConfig() {
  try {
    const configPath = path.join(__dirname, 'config.json');
    if (!fs.existsSync(configPath)) {
      throw new Error('config.json not found. Please create it first.');
    }
    
    const configData = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(configData);
  } catch (error) {
    console.error('Failed to load configuration:', error.message);
    process.exit(1);
  }
}

async function getDeviceInfo() {
  const config = loadConfig();
  
  console.log('========================================');
  console.log('ZKTeco Device Information');
  console.log('========================================');
  console.log(`Connecting to device at ${config.device.ip}:${config.device.port}...`);
  console.log('');
  
  let device = null;
  
  try {
    // Connect to device
    device = new ZKTeco([{
      deviceIp: config.device.ip,
      devicePort: String(config.device.port) // Must be string
    }]);
    
    await device.connectAll();
    console.log('✓ Connected successfully!');
    console.log('');
    
    // Get device info
    console.log('Fetching device information...');
    const deviceInfo = await device.getInfo(config.device.ip);
    
    console.log('');
    console.log('========================================');
    console.log('Device Information:');
    console.log('========================================');
    
    if (deviceInfo) {
      // Display all available info
      console.log(JSON.stringify(deviceInfo, null, 2));
      console.log('');
      
      // Extract common fields
      if (deviceInfo.serialNumber) {
        console.log(`Serial Number: ${deviceInfo.serialNumber}`);
      }
      if (deviceInfo.model) {
        console.log(`Model: ${deviceInfo.model}`);
      }
      if (deviceInfo.firmwareVersion) {
        console.log(`Firmware Version: ${deviceInfo.firmwareVersion}`);
      }
      if (deviceInfo.deviceName) {
        console.log(`Device Name: ${deviceInfo.deviceName}`);
      }
    } else {
      console.log('Device info structure:');
      console.log('(Info format may vary by device model)');
    }
    
    // Get device time
    try {
      const deviceTime = await device.getTime(config.device.ip);
      console.log('');
      console.log('Device Time:', deviceTime);
    } catch (error) {
      console.log('');
      console.log('Could not retrieve device time');
    }
    
    // Get user count
    try {
      const users = await device.getUsers(config.device.ip);
      console.log('');
      console.log(`Total Users on Device: ${users ? users.length : 0}`);
    } catch (error) {
      console.log('');
      console.log('Could not retrieve user count');
    }
    
    // Get attendance count
    try {
      const attendances = await device.getAttendances(config.device.ip);
      console.log(`Total Attendance Records: ${attendances ? attendances.length : 0}`);
    } catch (error) {
      console.log('');
      console.log('Could not retrieve attendance count');
    }
    
    console.log('');
    console.log('========================================');
    console.log('Device ID Information:');
    console.log('========================================');
    console.log('');
    console.log('IMPORTANT: The "deviceId" in config.json is NOT the device serial number.');
    console.log('It is the ID assigned to this device in your database/system.');
    console.log('');
    console.log('To find your deviceId:');
    console.log('1. Check your database for the device record');
    console.log('2. Look in your admin panel/dashboard');
    console.log('3. Check the device registration in your API');
    console.log('');
    console.log('The deviceId is used in API endpoints like:');
    console.log(`  POST /api/device/{deviceId}/sync-users-offline`);
    console.log(`  POST /api/device/{deviceId}/sync-attendance-offline`);
    console.log('');
    console.log('If you need to register a new device, create it in your system first,');
    console.log('then use that ID in config.json');
    console.log('');
    
  } catch (error) {
    console.error('');
    console.error('Error:', error.message);
    if (error.stack) {
      console.error('Stack:', error.stack);
    }
    process.exit(1);
  } finally {
    if (device) {
      try {
        await device.disconnect(config.device.ip);
        console.log('Disconnected from device');
      } catch (error) {
        // Ignore disconnect errors
      }
    }
  }
}

// Run
getDeviceInfo().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

