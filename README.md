# Offline Device Sync Script

A standalone Node.js script for syncing ZKTeco attendance devices with a remote API. This script runs on a local machine at the gym and automatically syncs user and attendance data to your Vercel API.

## Features

- **User Sync**: Fetches users from ZKTeco device and syncs to API
- **Attendance Sync**: Syncs attendance logs with intelligent processing rules
- **Incremental Sync**: Only syncs new data since last successful sync
- **Error Handling**: Retry logic with exponential backoff
- **Logging**: Console and file logging for monitoring
- **Flexible Modes**: Single-run or continuous sync mode

## Prerequisites

- Node.js (v14 or higher)
- Network access to ZKTeco device
- Network access to your API endpoint
- Valid API key and device configuration

## Getting Device Information

### How to Get Device ID

The `deviceId` in `config.json` is **NOT** the device serial number. It's the ID assigned to this device in your database/system.

**To find your deviceId:**

1. **Check your database** - Look for the device record in your devices table
2. **Check your admin panel** - View registered devices in your dashboard
3. **Check API documentation** - See how devices are registered in your system
4. **Register a new device** - If this is a new device, create it in your system first, then use that ID

**Get Device Information from ZKTeco Device:**

Run the device info tool to see device details:

```bash
npm run device-info
```

Or:

```bash
node get-device-info.js
```

Or double-click `get-device-info.bat` (Windows)

This will show:
- Device serial number
- Device model
- Firmware version
- Device time
- User count
- Attendance record count

**Note:** The serial number from the device is different from the `deviceId` used in API calls. The `deviceId` is your database/system ID.

## Installation

### Quick Setup (Windows)

1. **Run the setup script**:
   ```bash
   setup.bat
   ```
   This will check Node.js, create config.json, and install dependencies.

2. **Edit `config.json`** with your actual settings

3. **Test the connection**:
   ```bash
   npm test
   ```
   This will verify device connectivity and configuration.

4. **Test the sync**:
   ```bash
   npm run sync
   ```

### Manual Setup

1. **Clone or download this project**

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure the script**
   ```bash
   copy config.example.json config.json
   ```
   (On Windows, use `copy` instead of `cp`)
   
   Edit `config.json` with your settings:
   ```json
   {
     "device": {
       "ip": "192.168.1.100",
       "port": 4370
     },
     "api": {
       "baseUrl": "https://your-api.vercel.app",
       "apiKey": "your-api-key-here",
       "gymId": "your-gym-id",
       "deviceId": "your-device-id"
     },
     "sync": {
       "intervalMinutes": 60,
       "retryAttempts": 3,
       "retryDelayMs": 5000
     }
   }
   ```

4. **Optional: Configure environment variables**
   
   You can override config.json values using environment variables:
   - `API_KEY`: API key for authentication
   - `API_BASE_URL`: Base URL of your API
   - `DEVICE_IP`: Device IP address
   - `DEVICE_PORT`: Device port number
   
   Create a `.env` file (optional):
   ```bash
   API_KEY=your-api-key-here
   API_BASE_URL=https://your-api.vercel.app
   ```

## Testing Connection

Before running your first sync, test the device connection:

```bash
npm test
```

Or:

```bash
node test-connection.js
```

Or double-click `test-connection.bat` (Windows)

This will:
- ✓ Validate your configuration
- ✓ Test device connectivity
- ✓ Retrieve device information
- ✓ Test device communication (time, users, attendance)
- ✓ Test API connectivity

## Usage

### Single Run Mode

Run the sync once and exit:

```bash
npm run sync
```

or

```bash
node sync.js
```

### Full Sync Mode

Force a full sync (fetch all data, ignoring last sync time):

```bash
node sync.js --full-sync
```

or

```bash
node sync.js --force
```

or

```bash
node sync.js -f
```

This will:
- Clear the last sync timestamp
- Fetch all users from device
- Fetch all attendance logs from device (not just new ones)
- Useful when you want to re-sync everything

### Continuous Mode

Run sync continuously at configured intervals:

```bash
node sync.js --continuous
```

or

```bash
node sync.js -c
```

**Combine with full sync:**
```bash
node sync.js --continuous --full-sync
```

This will do a full sync first, then continue with incremental syncs.

The script will:
1. Run immediately
2. Then run every N minutes (as configured in `config.json`)

### Scheduled Execution (Recommended)

For production use, set up a cron job or Windows Task Scheduler to run the script periodically.

#### Linux/Mac (Cron)

```bash
# Edit crontab
crontab -e

# Run every hour
0 * * * * cd /path/to/offline-sync && /usr/bin/node sync.js

# Run every 30 minutes
*/30 * * * * cd /path/to/offline-sync && /usr/bin/node sync.js
```

#### Windows (Task Scheduler)

1. Open Task Scheduler
2. Create Basic Task
3. Set trigger (e.g., "Daily" or "When computer starts")
4. Set action: Start a program
5. Program: `node`
6. Arguments: `sync.js`
7. Start in: `D:\path\to\offline-sync`

## How It Works

### User Sync

1. Connects to ZKTeco device
2. Fetches all users from device
3. Sends users to API endpoint: `POST /api/device/:deviceId/sync-users-offline`
4. API creates/updates user mappings

### Attendance Sync

1. Reads last successful sync time from `last-sync.json`
2. Fetches only new attendance logs since last sync
3. Processes logs with rules:
   - **Multiple check-ins** → picks the first one
   - **Multiple check-outs** → picks the last one
   - **Missing checkout** → creates one 1 hour after check-in
   - **Missing check-in** → creates one 1 hour before checkout
4. Groups logs by user and date
5. Sends processed logs to API endpoint: `POST /api/device/:deviceId/sync-attendance-offline`
6. Updates `last-sync.json` after successful sync

### Error Handling

- **Retry Logic**: Failed operations retry with exponential backoff
- **Individual Failures**: If one record fails, others continue processing
- **Connection Failures**: Gracefully handles device connection issues
- **API Errors**: Logs detailed error messages for debugging

## API Endpoints Required

Your API must implement these endpoints:

### POST `/api/device/:deviceId/sync-users-offline`

**Request Body:**
```json
{
  "users": [
    {
      "uid": 1,
      "name": "John Doe",
      "privilege": 0,
      "password": "",
      "groupId": "",
      "card": 0
    }
  ],
  "apiKey": "your-api-key"
}
```

**Response:**
```json
{
  "mapped": 5,
  "users": [...]
}
```

### POST `/api/device/:deviceId/sync-attendance-offline`

**Request Body:**
```json
{
  "logs": [
    {
      "userId": 1,
      "date": "2024-01-15",
      "checkIn": "2024-01-15T08:00:00.000Z",
      "checkOut": "2024-01-15T18:00:00.000Z",
      "checkInTimestamp": 1705315200,
      "checkOutTimestamp": 1705344000
    }
  ],
  "lastSyncAt": "2024-01-14T12:00:00.000Z",
  "apiKey": "your-api-key"
}
```

**Response:**
```json
{
  "synced": 10,
  "errors": 0
}
```

## Configuration Options

### Device Configuration
- `ip`: IP address of ZKTeco device
- `port`: Port number (default: 4370)

### API Configuration
- `baseUrl`: Base URL of your API (e.g., `https://your-api.vercel.app`)
- `apiKey`: API key for authentication
- `gymId`: Your gym ID
- `deviceId`: Device identifier

### Sync Configuration
- `intervalMinutes`: Sync interval in minutes (default: 60)
- `retryAttempts`: Number of retry attempts (default: 3)
- `retryDelayMs`: Initial retry delay in milliseconds (default: 5000)

## Logging

The script logs to both console and file:

- **Console**: Real-time output for monitoring
- **File**: `sync.log` with timestamps for historical tracking

Log levels:
- `INFO`: Normal operations
- `ERROR`: Errors and exceptions

Example log entry:
```
[2024-01-15T10:30:00.000Z] [INFO] Connected to device at 192.168.1.100:4370
[2024-01-15T10:30:05.000Z] [INFO] Fetched 25 users from device
[2024-01-15T10:30:10.000Z] [INFO] Users synced successfully: 25 users mapped
```

## Files

- `sync.js` - Main sync script
- `config.json` - Configuration file (not in git)
- `config.example.json` - Configuration template
- `last-sync.json` - Last successful sync timestamp (auto-generated)
- `sync.log` - Log file (auto-generated)
- `package.json` - Node.js dependencies
- `.gitignore` - Git ignore rules

## Troubleshooting

### Connection Issues

**Problem**: Cannot connect to device
- Check device IP and port in `config.json`
- Verify device is powered on and on the network
- Check firewall settings
- Try pinging the device IP

### API Errors

**Problem**: API returns 401 Unauthorized
- Verify API key in `config.json`
- Check API key matches device configuration on server

**Problem**: API returns 404 Not Found
- Verify API base URL is correct
- Ensure endpoints are deployed on your API

### Sync Issues

**Problem**: No new logs syncing
- Check `last-sync.json` timestamp
- Verify device has new attendance logs
- Check device time is correct

**Problem**: Sync fails repeatedly
- Check `sync.log` for detailed error messages
- Verify network connectivity to API
- Check API endpoint status

## Security Considerations

- **API Key**: Keep `config.json` secure and never commit it to git
- **Network**: Ensure device and API communication is secure
- **Rate Limiting**: API should implement rate limiting on sync endpoints
- **Validation**: API should validate API key matches device configuration

## Deployment

For detailed deployment instructions on a gym laptop, see **[DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)**.

Quick start:
- Windows: Run `setup.bat` to set up the project
- Then run `start-sync.bat` for continuous mode
- Or set up Windows Task Scheduler for automatic hourly syncs

## Support

For issues or questions:
1. Check `sync.log` for error details
2. Verify configuration in `config.json`
3. Test device connectivity manually
4. Test API endpoints with curl/Postman
5. See `DEPLOYMENT_GUIDE.md` for troubleshooting

## License

ISC

