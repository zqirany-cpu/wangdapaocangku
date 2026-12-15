export type IntroPhase = 'intro' | 'selecting' | 'transitioning' | 'entered';
export type IntroAction = 'select' | 'enter' | 'complete';
export function nextIntroPhase(phase: IntroPhase, action: IntroAction): IntroPhase {
  if (phase === 'entered') return phase;
  if (action === 'complete') return phase === 'transitioning' ? 'entered' : phase;
  if (phase === 'transitioning') return phase;
  return action === 'select' ? 'selecting' : 'transitioning';
}
export function shouldShowIntro(enabled: boolean, replay: 'session' | 'always' | 'never', seen: boolean, reduced: boolean): boolean {
  return enabled && replay !== 'never' && !reduced && (replay === 'always' || !seen);
}

