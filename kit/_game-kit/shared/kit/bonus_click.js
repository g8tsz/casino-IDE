/* Stake kit: click / Space during a bonus (KR-19).
   Stake: "Clicking anywhere on the screen during a Bonus Round skips the entire round. Please prevent this so
   players can follow all spins and see their outcomes clearly."
   Outside a bonus a press may speed up the rest of the round (the game's normal "speed up").
   Inside a bonus a press only speeds up / completes the CURRENT step (one free spin, one pick, one grab); the next
   step plays at normal speed again. Never jump to the summary.
   Usage:
     const skip = StakeKit.createStepSkip();
     round start:                skip.reset()
     spin()/click while playing: if (skip.press(inBonus) === 'step') speed = skip.fast; else { userFast = true; speed = 4; }
     at each free spin / grab:   if (skip.stepBoundary()) speed = normalSpeed;   // true when a step-fast just ended
     where the speed is read:    speed = skip.speed(normalSpeed) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function createStepSkip(opts = {}) {
    const fast = opts.fast || 4;
    let stepFast = false, roundFast = false, presses = 0;
    return {
      fast,
      /** A click / Space while a round plays. Returns 'step' (bonus: this step only) or 'round'. */
      press(inBonus) {
        presses++;
        if (inBonus) { stepFast = true; return 'step'; }
        roundFast = true; return 'round';
      },
      /** Call when a new bonus step starts. Returns true if the previous step had been sped up. */
      stepBoundary() { const was = stepFast; stepFast = false; return was; },
      /** The speed to use now, given the normal speed for this moment. */
      speed(normal) { return stepFast || roundFast ? Math.max(normal, fast) : normal; },
      isStepFast() { return stepFast; },
      isRoundFast() { return roundFast; },
      presses() { return presses; },
      reset() { stepFast = false; roundFast = false; presses = 0; },
    };
  }
  return { createStepSkip };
});
