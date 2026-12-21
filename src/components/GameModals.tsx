import React, { useState } from 'react';
import { COCOS_DELIVERABLES } from '../cocos-export/cocosScripts';
import { STAGES } from '../game/stages';
import { HudSnapshot } from '../game/types';

interface GameModalsProps {
  hud: HudSnapshot;
  onStart: (stageIdx: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onTitle: () => void;
  onToggleJoystick: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  hud,
  onStart,
  onResume,
  onRestart,
  onNextStage,
  onTitle,
  onToggleJoystick,
}) => {
  const [selectedStage, setSelectedStage] = useState(0);
  const [showCocosModal, setShowCocosModal] = useState(false);
  const [activeTab, setActiveTab] = useState(0);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopy = (content: string, idx: number) => {
    navigator.clipboard?.writeText(content).catch(() => {});
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 1600);
  };

  if (showCocosModal) {
    const activeDoc = COCOS_DELIVERABLES[activeTab];
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cocos Creator 3.x TypeScript scripts"
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d100d]/88 p-4"
      >
        <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border-2 border-[#0e100e] bg-[#1c201c] shadow-[0_12px_40px_rgba(0,0,0,0.65)]">
          <div className="flex items-center justify-between gap-4 border-b border-[#343b34] px-5 py-3.5">
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-[#f5f3ec]">
                Cocos Creator 3.x Architecture & Scripts
              </h2>
              <p className="text-xs text-[#a8b0a3]">
                Ready-to-drop TypeScript components, A* pathfinder, raycasted vision cones, and scene setup
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCocosModal(false)}
              className="rounded-md border-2 border-[#0e100e] bg-[#2b312b] px-3.5 py-1.5 text-xs font-semibold text-[#f4f1ea] hover:bg-[#394139]"
            >
              Close
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#2c332c] bg-[#161916] px-4 py-2.5">
            {COCOS_DELIVERABLES.map((doc, idx) => (
              <button
                key={doc.filename}
                type="button"
                onClick={() => setActiveTab(idx)}
                className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === idx
                    ? 'bg-[#7d9c38] text-[#0e120a]'
                    : 'bg-[#232823] text-[#c3cabf] hover:bg-[#2f362f]'
                }`}
              >
                {doc.filename}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between border-b border-[#262c26] bg-[#181c18] px-5 py-2">
            <span className="text-xs text-[#aeb5a9]">{activeDoc.summary}</span>
            <button
              type="button"
              onClick={() => handleCopy(activeDoc.content, activeTab)}
              className="whitespace-nowrap rounded border border-[#4a5446] bg-[#262d26] px-3 py-1 text-xs font-semibold text-[#eef2e6] hover:bg-[#323b32]"
            >
              {copiedIdx === activeTab ? 'Copied!' : 'Copy File'}
            </button>
          </div>

          <pre className="font-mono-hud flex-1 overflow-auto bg-[#121512] p-4 text-xs leading-relaxed text-[#dce3d7]">
            <code>{activeDoc.content}</code>
          </pre>
        </div>
      </div>
    );
  }

  // 1. DIEGETIC TITLE SCREEN OVER LIVE PATROLLING ARENA
  if (hud.phase === 'title') {
    const activeStageIdx = Math.min(selectedStage, hud.highestUnlockedStage);
    const stageDef = STAGES[activeStageIdx];

    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-between bg-[#0e110e]/36 px-4 py-7 sm:py-10">
        {/* Top safe space */}
        <div className="h-2" />

        {/* Centerpiece Comic Emblem + Stage Selector + Start CTA */}
        <div className="pointer-events-auto flex w-full max-w-md flex-col items-center text-center">
          {/* Custom Inline SVG Comic-Book Title Lockup */}
          <svg
            viewBox="0 0 420 156"
            className="w-full max-w-[380px] drop-shadow-[0_10px_18px_rgba(0,0,0,0.72)]"
            role="img"
            aria-label="Infected Zone"
          >
            {/* Crossed combat blade + biohazard emblem behind header */}
            <g transform="translate(210, 34)">
              <circle cx="0" cy="0" r="24" fill="#21261f" stroke="#0d0f0d" strokeWidth="4" />
              <circle cx="0" cy="0" r="19" fill="#82d92c" stroke="#11190c" strokeWidth="2.5" />
              {/* Biohazard trefoil */}
              <g fill="none" stroke="#121610" strokeWidth="3.2">
                <circle cx="0" cy="-7" r="6" />
                <circle cx="6.2" cy="4" r="6" />
                <circle cx="-6.2" cy="4" r="6" />
              </g>
              <circle cx="0" cy="0" r="3.4" fill="#121610" />
            </g>

            {/* Angled Comic Plaque Backing */}
            <polygon
              points="26,56 394,50 406,122 14,128"
              fill="#1e231e"
              stroke="#0c0e0c"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            <polygon
              points="34,63 386,58 395,114 24,119"
              fill="#2a3029"
              stroke="#5b6656"
              strokeWidth="1.5"
            />

            {/* Main Display Title */}
            <text
              x="210"
              y="102"
              textAnchor="middle"
              fill="#f3e595"
              stroke="#0c0e0c"
              strokeWidth="8"
              paintOrder="stroke fill"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontSize="45"
              letterSpacing="3"
            >
              INFECTED ZONE
            </text>

            {/* Sub-ribbon with generous horizontal padding */}
            <polygon
              points="74,120 346,118 338,145 82,147"
              fill="#b91c1c"
              stroke="#0c0e0c"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <text
              x="210"
              y="137"
              textAnchor="middle"
              fill="#fff7ed"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontSize="13.5"
              letterSpacing="2.0"
            >
              AGEGE, LAGOS OPEN WORLD
            </text>
          </svg>

          {/* Compact Open-World Mode Selector */}
          <div className="mt-4 flex items-center gap-2">
            {STAGES.map((st, idx) => {
              const locked = idx > hud.highestUnlockedStage;
              const selected = idx === activeStageIdx;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={locked}
                  onClick={() => setSelectedStage(idx)}
                  className={`font-display whitespace-nowrap rounded border-2 px-3.5 py-1.5 text-xs font-bold tracking-wider transition-transform ${
                    selected
                      ? 'border-[#0e100e] bg-[#d9cb72] text-[#141712] shadow-[0_3px_0_#0b0d0b]'
                      : locked
                        ? 'cursor-not-allowed border-[#0e100e] bg-[#181c18]/92 text-[#8f988b]'
                        : 'border-[#0e100e] bg-[#242924]/95 text-[#e4e7de] hover:bg-[#303730]'
                  }`}
                >
                  {locked ? `${st.code} LOCKED` : st.code}
                </button>
              );
            })}
          </div>

          <p className="mt-2.5 text-sm font-medium text-[#e4e8de] hud-stroke">
            {stageDef.name} — {stageDef.districts.length} Districts · {stageDef.zombies.length} Zombies
          </p>

          {/* Primary Start CTA */}
          <div className="mt-5 flex w-full max-w-[280px] flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={() => onStart(activeStageIdx)}
              className="font-display w-full whitespace-nowrap rounded-md border-2 border-[#0e100e] bg-[#84cc16] px-6 py-3.5 text-lg font-bold tracking-wider text-[#10160a] shadow-[0_5px_0_#0e100e] transition-transform hover:bg-[#95dc26] active:translate-y-0.5"
            >
              EXPLORE {stageDef.name}
            </button>

            <button
              type="button"
              onClick={() => setShowCocosModal(true)}
              className="font-display w-full whitespace-nowrap rounded-md border-2 border-[#0e100e] bg-[#242a24]/95 px-5 py-2.5 text-sm font-bold tracking-wider text-[#dce2d6] shadow-[0_3px_0_#0e100e] transition-colors hover:bg-[#313931]"
            >
              COCOS 3.x SCRIPTS & SETUP
            </button>
          </div>
        </div>

        {/* Clean single-line borderless control hint in bottom safe margin */}
        <p className="text-center text-xs font-medium tracking-wide text-[#d4d9ce] hud-stroke">
          Tap Move · Tap Zombie / Right-Click / F Fire · 1-4 Guns · R Reload · Space Stealth
        </p>
      </div>
    );
  }

  // 2. PAUSED MODAL
  if (hud.phase === 'paused') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game paused"
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d100d]/78 p-4"
      >
        <div className="w-full max-w-sm rounded-lg border-2 border-[#0e100e] bg-[#1e231e] p-6 text-center shadow-[0_10px_0_#0b0d0b]">
          <h2 className="font-display text-2xl font-bold tracking-wider text-[#f3e595] hud-stroke">
            PAUSED
          </h2>
          <p className="mt-1 text-xs text-[#aeb6a9]">
            {hud.stageCode}: {hud.stageName} · Zombies {hud.zombiesKilled}/{hud.zombiesTotal}
          </p>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#84cc16] py-3 text-base font-bold tracking-wider text-[#10160a] shadow-[0_4px_0_#0e100e] hover:bg-[#95dc26]"
            >
              RESUME
            </button>
            <button
              type="button"
              onClick={onToggleJoystick}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#2a312a] py-2.5 text-sm font-bold tracking-wider text-[#e5e9e0] hover:bg-[#353e35]"
            >
              VIRTUAL JOYSTICK: {hud.joystickEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#2a312a] py-2.5 text-sm font-bold tracking-wider text-[#e5e9e0] hover:bg-[#353e35]"
            >
              RESTART STAGE
            </button>
            <button
              type="button"
              onClick={() => setShowCocosModal(true)}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#242a24] py-2.5 text-sm font-bold tracking-wider text-[#cfd6c9] hover:bg-[#303830]"
            >
              COCOS 3.x SCRIPTS
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#362222] py-2.5 text-sm font-bold tracking-wider text-[#fca5a5] hover:bg-[#472c2c]"
            >
              TITLE MENU
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. STAGE CLEAR VICTORY MODAL
  if (hud.phase === 'stage_clear') {
    const hasMoreStages = hud.stageIndex + 1 < hud.totalStages;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Stage cleared"
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d100d]/80 p-4"
      >
        <div className="w-full max-w-sm rounded-lg border-2 border-[#0e100e] bg-[#1e241e] p-6 text-center shadow-[0_10px_0_#0b0d0b]">
          <h2 className="font-display text-2xl font-bold tracking-wider text-[#a3e635] hud-stroke">
            ZONE CLEARED
          </h2>
          <p className="mt-1 text-xs font-medium text-[#c5cdc0]">
            {hud.stageCode}: {hud.stageName}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2">
            <div className="rounded border border-[#323a32] bg-[#161a16] px-2 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#929c8e]">XP</div>
              <div className="font-display font-mono-hud mt-0.5 text-lg font-bold text-[#ffd447]">
                {hud.xp}
              </div>
            </div>
            <div className="rounded border border-[#323a32] bg-[#161a16] px-2 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#929c8e]">GEMS</div>
              <div className="font-display font-mono-hud mt-0.5 text-lg font-bold text-[#fb7185]">
                +{hud.gems}
              </div>
            </div>
            <div className="rounded border border-[#323a32] bg-[#161a16] px-2 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#929c8e]">TIME</div>
              <div className="font-display font-mono-hud mt-0.5 text-lg font-bold text-[#e5e9e0]">
                {hud.clearTimeSeconds}s
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-[#aeb6a9]">
            Silent Kills: {hud.silentKills}/{hud.zombiesTotal} · Damage Taken: {hud.damageTaken}
          </p>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={hasMoreStages ? onNextStage : onRestart}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#84cc16] py-3 text-base font-bold tracking-wider text-[#10160a] shadow-[0_4px_0_#0e100e] hover:bg-[#95dc26]"
            >
              {hasMoreStages ? `NEXT: STAGE ${hud.stageNumber + 1}` : 'PLAY AGAIN'}
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#2a312a] py-2.5 text-sm font-bold tracking-wider text-[#e5e9e0] hover:bg-[#353e35]"
            >
              TITLE MENU
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. GAME OVER DEFEAT MODAL
  if (hud.phase === 'gameover') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mission failed"
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d100d]/82 p-4"
      >
        <div className="w-full max-w-sm rounded-lg border-2 border-[#0e100e] bg-[#231a1a] p-6 text-center shadow-[0_10px_0_#0b0d0b]">
          <h2 className="font-display text-2xl font-bold tracking-wider text-[#ef4444] hud-stroke">
            INFECTED
          </h2>
          <p className="mt-1 text-xs text-[#d1b9b9]">
            Overrun in {hud.stageCode}: {hud.stageName}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2">
            <div className="rounded border border-[#442b2b] bg-[#181212] px-2 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#b39494]">KILLS</div>
              <div className="font-display font-mono-hud mt-0.5 text-lg font-bold text-[#f8fafc]">
                {hud.zombiesKilled}/{hud.zombiesTotal}
              </div>
            </div>
            <div className="rounded border border-[#442b2b] bg-[#181212] px-2 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#b39494]">XP</div>
              <div className="font-display font-mono-hud mt-0.5 text-lg font-bold text-[#ffd447]">
                {hud.xp}
              </div>
            </div>
            <div className="rounded border border-[#442b2b] bg-[#181212] px-2 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#b39494]">BEST</div>
              <div className="font-display font-mono-hud mt-0.5 text-lg font-bold text-[#fb7185]">
                {hud.bestXp}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#ef4444] py-3 text-base font-bold tracking-wider text-white shadow-[0_4px_0_#0e100e] hover:bg-[#f85656]"
            >
              TRY AGAIN
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="font-display w-full rounded-md border-2 border-[#0e100e] bg-[#2f2424] py-2.5 text-sm font-bold tracking-wider text-[#f2dede] hover:bg-[#3d2f2f]"
            >
              TITLE MENU
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
