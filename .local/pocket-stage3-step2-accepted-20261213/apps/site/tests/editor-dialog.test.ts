import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../../admin/src/EditorDialog.tsx', import.meta.url), 'utf8').replaceAll('\r\n', '\n');

test('editor dialog rejects accidental dirty dismissal and blocks closing during save', () => {
  const handler = source.slice(source.indexOf('function close()'), source.indexOf('return <dialog'));
  let approved = false, prompts = 0, closes = 0;
  const create = new Function('saving', 'submitting', 'dirty', 'window', 'onClose', handler + '\nreturn close;');
  const window = { confirm: () => { prompts++; return approved; } };
  const close = create(false, { current: false }, true, window, () => closes++);
  close(); assert.equal(closes, 0); assert.equal(prompts, 1);
  approved = true; close(); assert.equal(closes, 1);
  create(true, { current: false }, true, window, () => closes++)();
  create(false, { current: true }, true, window, () => closes++)();
  assert.equal(closes, 1); assert.equal(prompts, 2);
});

test('editor dialog keeps failed submissions open and suppresses double submission', async () => {
  const start = source.indexOf('onSubmit={') + 'onSubmit={'.length;
  const end = source.indexOf('}}>\n      <header', start) + 1;
  const handler = source.slice(start, end);
  let failure = '', saves = 0;
  const submitting = { current: false };
  const create = new Function('saving', 'submitting', 'setFailure', 'onSave', 'return (' + handler + ');');
  const submit = create(false, submitting, (value: string) => { failure = value; }, async () => { saves++; throw new Error('写入失败'); });
  const event = { preventDefault() {} };
  submit(event); submit(event);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saves, 1); assert.equal(failure, '写入失败'); assert.equal(submitting.current, false);
  // Closing is deliberately a parent action, never an implicit consequence of save.
  assert.equal(handler.includes('onClose('), false);
});
