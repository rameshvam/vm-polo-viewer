// Records one vote from a GitHub issue into data/votes.json.
// Runs inside the "Record vote" workflow. The issue text is UNTRUSTED: it is only
// parsed as data here (never executed, never passed to a shell).
'use strict';
const fs = require('fs');

const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
const MARKER = 'VM-POLO-VOTE v1';
const FILE = 'data/votes.json';

function finish(ok, message) {
  fs.writeFileSync('vote-result.txt', message + '\n');
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `ok=${ok ? 'true' : 'false'}\n`);
  console.log((ok ? 'OK: ' : 'REJECTED: ') + message);
  process.exit(0);
}

const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const issue = event.issue || {};
const login = String((issue.user && issue.user.login) || '').toLowerCase();
const body = String(issue.body || '');

if (!login) finish(false, 'Could not read the GitHub account that opened this issue.');
if (!body.includes(MARKER)) finish(false, 'This does not look like a vote created by the viewer page.');

const m = body.match(/\{[^{}]*\}/);
if (!m) finish(false, 'No vote details found in the issue.');
let data;
try { data = JSON.parse(m[0]); } catch (e) { finish(false, 'Vote details are not valid JSON.'); }

// valid style names are read from the viewer page itself
const html = fs.readFileSync('index.html', 'utf8');
const styles = new Set([...html.matchAll(/"name": "([^"]{1,60})"/g)].map((x) => x[1]));

const style = typeof data.style === 'string' ? data.style : '';
const size = typeof data.size === 'string' ? data.size.toUpperCase() : '';
// keep the name plain: strip control characters, collapse spaces, cap the length
const name = (typeof data.name === 'string' ? data.name : '')
  .replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);

if (!styles.has(style)) finish(false, `Unknown style "${style.slice(0, 40)}".`);
if (!SIZES.includes(size)) finish(false, `Size must be one of ${SIZES.join(', ')}.`);
if (!name) finish(false, 'A name is required.');

const store = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const before = store.votes.length;
// one vote per GitHub account: a new vote replaces that person's earlier one
store.votes = store.votes.filter((v) => v.login !== login);
const replaced = before !== store.votes.length;
store.votes.push({ style, name, size, login, at: issue.created_at || new Date().toISOString(), issue: issue.number });
store.votes.sort((a, b) => String(a.at).localeCompare(String(b.at)));
store.updated = new Date().toISOString();
fs.writeFileSync(FILE, JSON.stringify(store, null, 2) + '\n');

finish(true, `Thanks! Your vote for **${style}** (size ${size}) was ${replaced ? 'updated' : 'recorded'}. It will show on the viewer page within a minute or two.`);
