import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
import test from 'node:test';

test('header accumulates fine scroll steps and protects an active header interaction', async () => {
  const source = await readFile(new URL('../src/components/HeaderMotion.tsx', import.meta.url), 'utf8');
  const body = source.match(/const scroll = \(\) => \{([\s\S]*?)\n    \};/)?.[1];
  assert.ok(body);
  const events: string[] = [];
  const context = createContext({ events, Math });
  runInContext(`let previous=0, travelled=0, direction=0, scrollY=0, protectedState=false; const show=()=>events.push('show'); const hide=()=>events.push('hide'); const protectedInteraction=()=>protectedState; const scroll=()=>{${body}};`, context);
  for (const y of [3, 6, 9, 12, 15, 18]) runInContext(`scrollY=${y};scroll();`, context);
  assert.ok(events.includes('hide'), 'Small pointer-wheel increments must eventually hide the header');
  events.length = 0;
  for (const y of [16, 14, 12, 10]) runInContext(`scrollY=${y};scroll();`, context);
  assert.ok(events.includes('show'));
  events.length = 0;
  runInContext('protectedState=true;', context);
  for (const y of [14, 18, 22, 26]) runInContext(`scrollY=${y};scroll();`, context);
  assert.ok(!events.includes('hide'));
});
