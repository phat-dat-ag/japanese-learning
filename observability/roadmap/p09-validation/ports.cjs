'use strict';

// Only numeric loopback ports may reach tracked dashboard links.
const fs = require('node:fs');
const local = fs.existsSync('.env') ? require('node:util').parseEnv(fs.readFileSync('.env', 'utf8')) : {};
function port(name, fallback) {
  const value = process.env[name] || local[name] || fallback;
  if (!/^[1-9][0-9]{0,4}$/.test(value) || Number(value) > 65535) {
    throw new Error('Invalid port for ' + name);
  }
  return value;
}

module.exports = {
  logs: port('LOGS_UI_PORT', '8906'),
  metrics: port('MONITORING_PROMETHEUS_HOST_PORT', '8905'),
};
