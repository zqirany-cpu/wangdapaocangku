import assert from 'node:assert/strict';
import test from 'node:test';
import { nextIntroPhase, shouldShowIntro } from '../src/lib/home-intro-state.ts';

test('intro state machine permits two-stage selection, one transition and no re-entry', () => {
  let phase = nextIntroPhase('intro', 'select');
  assert.equal(phase, 'selecting');
  assert.equal(nextIntroPhase(phase, 'select'), 'selecting');
  phase = nextIntroPhase(phase, 'enter');
  assert.equal(phase, 'transitioning');
  assert.equal(nextIntroPhase(phase, 'select'), 'transitioning');
  assert.equal(nextIntroPhase(phase, 'enter'), 'transitioning');
  phase = nextIntroPhase(phase, 'complete');
  assert.equal(phase, 'entered');
  assert.equal(nextIntroPhase(phase, 'enter'), 'entered');
});
test('session, always, never and reduced motion never require music or trap a visitor', () => {
  assert.equal(shouldShowIntro(true, 'session', false, false), true);
  assert.equal(shouldShowIntro(true, 'session', true, false), false);
  assert.equal(shouldShowIntro(true, 'always', true, false), true);
  assert.equal(shouldShowIntro(true, 'never', false, false), false);
  assert.equal(shouldShowIntro(true, 'always', false, true), false);
  assert.equal(shouldShowIntro(false, 'always', false, false), false);
});
