import React from 'react';
import { TUTORIAL_STEPS } from '../game/constants';
import type { TutorialActionKey } from '../game/types';

interface TutorialOverlayProps {
  stepIndex: number;
  completedActions: Set<TutorialActionKey>;
  touchControlsActive?: boolean;
  onSelectStep: (idx: number) => void;
  onCompleteTutorial: () => void;
  onSkipTutorial: () => void;
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  stepIndex,
  completedActions,
  touchControlsActive = false,
  onSelectStep,
  onCompleteTutorial,
  onSkipTutorial,
}) => {
  const clampedIdx = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, stepIndex));
  const step = TUTORIAL_STEPS[clampedIdx];
  const isLastStep = clampedIdx === TUTORIAL_STEPS.length - 1;
  const currentStepDone =
    completedActions.has(step.actionKey) ||
    (step.actionKey === 'strike' && completedActions.has('kick')) ||
    (step.actionKey === 'jump' && completedActions.has('drop'));

  return (
    <div
      data-testid="tutorial-overlay"
      className={`fixed left-1/2 -translate-x-1/2 z-30 pointer-events-none w-[min(94vw,640px)] ${
        touchControlsActive ? 'top-20 sm:top-24' : 'top-24 md:top-28'
      }`}
    >
      <div key={step.id} className="pointer-events-auto bg-[#0D1119]/95 border border-sky-400/55 rounded-md shadow-2xl px-4 py-3 space-y-2 animate-spire-panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded-xs bg-sky-500/20 border border-sky-400/50 text-[10px] font-mono-tabular font-bold text-sky-300 uppercase">
              AI Coach · @TRAINER_AI
            </span>
            <span className="font-display font-bold text-lg text-slate-100 truncate">
              {step.title}
            </span>
          </div>

          <button
            type="button"
            data-testid="skip-tutorial-btn"
            onClick={onSkipTutorial}
            className="px-3 py-1 bg-[#1C222E] hover:bg-[#273042] border border-white/15 text-xs font-mono-tabular font-semibold text-slate-200 rounded cursor-pointer whitespace-nowrap"
          >
            Skip Tutorial →
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-200 leading-snug">
          {step.aiLine}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10 text-[11px] font-mono-tabular">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${
                currentStepDone ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className={currentStepDone ? 'text-emerald-300 font-bold' : 'text-amber-300'}>
              {currentStepDone ? `✓ ${step.objective} — Done!` : step.objective}
            </span>
            <span className="text-slate-400 hidden sm:inline">· {step.controlsHint}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {clampedIdx > 0 && (
              <button
                type="button"
                onClick={() => onSelectStep(clampedIdx - 1)}
                className="px-2.5 py-1 bg-[#161B25] hover:bg-[#1E2533] border border-white/15 text-slate-300 rounded cursor-pointer"
              >
                Prev
              </button>
            )}
            {!isLastStep ? (
              <button
                type="button"
                data-testid="tutorial-next-btn"
                onClick={() => onSelectStep(clampedIdx + 1)}
                className={`px-3 py-1 font-bold rounded cursor-pointer ${
                  currentStepDone
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-[#0B0D11]'
                    : 'bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200'
                }`}
              >
                Next Lesson →
              </button>
            ) : (
              <button
                type="button"
                data-testid="finish-tutorial-btn"
                onClick={onCompleteTutorial}
                className="px-3.5 py-1 bg-amber-500 hover:bg-amber-400 text-[#0B0D11] font-bold rounded cursor-pointer"
              >
                Finish Tutorial (+100 Creds)
              </button>
            )}
          </div>
        </div>

        {/* Step Progress Dots */}
        <div className="flex items-center gap-1.5">
          {TUTORIAL_STEPS.map((s, idx) => {
            const done = completedActions.has(s.actionKey);
            const active = idx === clampedIdx;
            return (
              <button
                key={s.id}
                type="button"
                aria-label={`Jump to lesson ${idx + 1}: ${s.title}`}
                onClick={() => onSelectStep(idx)}
                className={`h-1.5 flex-1 rounded-xs cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-400'
                    : done
                    ? 'bg-emerald-400'
                    : 'bg-white/15 hover:bg-white/30'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
