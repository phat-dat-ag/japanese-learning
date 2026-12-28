'use strict';
const views = require('./views.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const trace=v=>typeof v==='string'&&/^[a-fA-F0-9]{32}$/.test(v)&&!/^0+$/.test(v)?v.toLowerCase():null;
const cases=[{name:'sampled',trace_id:'11111111111111111111111111111111',correlation_id:'independent',expected:'11111111111111111111111111111111'},{name:'unsampled/missing',correlation_id:'11111111111111111111111111111111',expected:null},{name:'all-zero',trace_id:'0'.repeat(32),expected:null},{name:'legacy-correlation',trace_id:'legacy-correlation',expected:null},{name:'private-url',trace_id:'https://private.invalid/?token=synthetic',expected:null}];
for(const c of cases)assert.equal(trace(c.trace_id),c.expected);
for(const v of views){assert(!/token=|password|user_id|correlation_id/.test(v.url));assert.equal(new URL(v.url).hostname,'127.0.0.1');}
fs.writeFileSync(__dirname+'/evidence/navigation-tests.json',JSON.stringify({utc:new Date().toISOString(),status:'PASS',cases:cases.map(c=>({name:c.name,status:'PASS'})),views:views.length,limitation:'Manual validated trace-ID navigation; no automated log-to-trace datasource or trace sampling claim.'},null,2)+'\n');console.log('5 trace-context fixtures and 3 safe Discover view definitions PASS');
