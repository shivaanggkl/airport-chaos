import { PushStore } from './push-store.js';
import { serverConfiguration } from './release-config.js';

// Requires shell access to the server's private database. No HTTP announcement endpoint.
// Approved release JSON uses a unique id and UTC epoch milliseconds for starts and expires.
// N07 requires city (registry key) and screen "cities". N08 requires message and an
// internal screen from shared/push.mjs. Neither command changes the deployment enable flag.
const [operation,argument,state] = process.argv.slice(2);
if (!process.env.AIRPORT_CHAOS_PROFILE_DB) throw new Error('Set AIRPORT_CHAOS_PROFILE_DB explicitly');
const store = new PushStore(serverConfiguration().database);
try {
  if (operation === 'control' && ['on','off'].includes(state)) store.control(argument,state === 'on');
  else if (operation === 'announce' && state === '--approved') store.announce(JSON.parse(argument));
  else throw new Error('Use control <all|N01…N08> <on|off> or announce <release JSON> --approved');
} finally { store.db.close(); }
