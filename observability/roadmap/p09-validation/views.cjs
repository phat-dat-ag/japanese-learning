'use strict';
const {logs} = require('./ports.cjs');
const definitions = [
  [
    "all-services",
    "All Japanese service logs",
    "service_name:(\"user-api\" OR \"vocabulary-api\" OR \"jwks-api\")"
  ],
  [
    "errors",
    "Japanese warnings and errors",
    "service_name:(\"user-api\" OR \"vocabulary-api\" OR \"jwks-api\") AND level:(\"WARN\" OR \"ERROR\")"
  ],
  [
    "trace-candidates",
    "Logs with potential trace context",
    "service_name:(\"user-api\" OR \"vocabulary-api\" OR \"jwks-api\") AND trace_id:*"
  ]
];

module.exports = definitions.map(([id, title, query]) => ({
  id, title, indexPattern: 'application-logs', timeField: '@timestamp', query,
  columns: ['service_name', 'environment', 'level', 'event_name', 'http_status', 'duration_ms', 'trace_id'],
  url: 'http://127.0.0.1:' + logs + '/app/discover#/?_g=' +
    encodeURIComponent('(time:(from:now-1h,to:now))') + '&_a=' +
    encodeURIComponent("(index:application-logs,query:(language:kuery,query:'" + query + "'))"),
}));
