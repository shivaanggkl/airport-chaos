// Standalone scheduled Lambda. No public handler URL, admin secret or backup access.
import { setTimeout as wait } from 'node:timers/promises';
import { notifications, probe } from './check-service.mjs';

export async function runCheck(config, { read, write, publish, request = fetch, pause = wait }, now = Date.now()) {
  const { MONITOR_ENV: environment, MONITOR_TOKEN: token, ALERT_TOPIC: topic, WATCHDOG_ID: watchdog } = config;
  if (!['staging', 'production'].includes(environment) || !/^[a-f0-9]{64}$/.test(token) ||
      !/^arn:aws:sns:us-west-2:\d{12}:airport-chaos-monitor-(production|staging)$/.test(topic) ||
      !topic.endsWith('-' + environment) || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(watchdog) ||
      config.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error('Invalid monitor settings');

  const TableName = 'airport-chaos-monitor-' + environment;
  const Key = { environment: { S: environment } };
  const { Item } = await read({ TableName, Key, ConsistentRead: true });
  const state = Item ? JSON.parse(Item.body.S) : {};
  if (now - state.lastPoll < 30_000) return;
  state.lastPoll = now;
  let revision = Item ? Number(Item.revision.N) : 0;
  async function save() {
    // Only the winner of a concurrent invocation may notify. Keep failed
    // submissions durable across container replacement and retry next minute.
    await write({
      TableName, Item: { ...Key, body: { S: JSON.stringify(state) }, revision: { N: String(revision + 1) } },
      ConditionExpression: revision ? '#rev = :previous' : 'attribute_not_exists(#rev)',
      ExpressionAttributeNames: { '#rev': 'revision' },
      ...(revision && { ExpressionAttributeValues: { ':previous': { N: String(revision) } } }),
    });
    revision++;
  }

  const alerts = await probe(state, token, request, pause, now, environment, true);
  let pendingSave;
  const due = notifications(state, alerts, now, () => { pendingSave = save(); });
  await (pendingSave ?? save());
  if (due.length) {
    const result = await publish({
      TopicArn: topic, Subject: 'Airport Chaos ' + environment + ' monitor', Message: due.join('\n'),
    });
    if (!result.MessageId) throw new Error('No queue acknowledgment');
    delete state.pending;
    await save();
  }

  // Send only an empty heartbeat. Service incidents are handled by the checker.
  // Scheduler, handler, persistent state and mail submission failures miss the ping.
  const ping = await request('https://hc-ping.com/' + watchdog, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5_000),
  });
  if (ping.status !== 200 || (await ping.text()).trim() !== 'OK') throw new Error('Watchdog unavailable');
}

export async function handler() {
  try {
    // SDK v3 is bundled in the Lambda Node.js runtime. Use its short-lived role.
    const { DynamoDBClient, GetItemCommand, PutItemCommand } = await import('@aws-sdk/client-dynamodb');
    const { SNSClient, PublishCommand } = await import('@aws-sdk/client-sns');
    const db = new DynamoDBClient({ maxAttempts: 2 });
    const sns = new SNSClient({ maxAttempts: 1 });
    await runCheck(process.env, {
      read: params => db.send(new GetItemCommand(params)),
      write: params => db.send(new PutItemCommand(params)),
      publish: params => sns.send(new PublishCommand(params)),
    });
  } catch {
    throw new Error('Airport Chaos monitor incomplete');
  }
}
