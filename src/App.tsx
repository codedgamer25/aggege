import React, { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { STAGES } from './game/stages';
import { StealthGameEngine } from './game/stealthEngine';
import { HudSnapshot } from './game/types';
import { WEAPONS } from './game/weapons';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  stageIndex: 0,
  stageNumber: STAGES[0].id,
  stageCode: STAGES[0].code,
  stageName: STAGES[0].name,
  currentDistrict: STAGES[0].districts[0].name,
  districtsCleared: 0,
  districtsTotal: STAGES[0].districts.length,
  totalStages: STAGES.length,
  highestUnlockedStage: 0,
  zombiesKilled: 0,
  zombiesTotal: STAGES[0].zombies.length,
  gems: 0,
  totalGemsBank: 0,
  xp: 0,
  bestXp: 0,
  hp: 5,
  maxHp: 5,
  stealthActive: false,
  stealthEnergy: 100,
  dashReady: true,
  joystickEnabled: true,
  muted: false,
  clearTimeSeconds: 0,
  silentKills: 0,
  gunKills: 0,
  damageTaken: 0,
  alertedCount: 0,
  weaponId: 'pistol',
  weaponName: WEAPONS.pistol.name,
  ammoMag: WEAPONS.pistol.magSize,
  ammoMagMax: WEAPONS.pistol.magSize,
  ammoReserve: 999,
  ammoInfinite: true,
  isReloading: false,
  reloadProgress: 0,
  shotgunAmmo: WEAPONS.shotgun.magSize + 32,
  rifleAmmo: WEAPONS.rifle.magSize + 120,
};

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<StealthGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new StealthGameEngine(
      canvas,
      (snapshot) => {
        setHud(snapshot);
      },
      autostart
    );
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#181b19] select-none">
      {/* Isolated Canvas Mount — never re-created when HUD state updates */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="Infected Zone Agege Lagos open-world zombie action arena"
        className="block h-full w-full touch-none cursor-crosshair"
      />

      {/* Minimal Mobile HUD Overlay with Weapon Arsenal & Fire Controls */}
      <GameHud
        hud={hud}
        onPause={() => engineRef.current?.togglePause()}
        onMute={() => engineRef.current?.toggleMute()}
        onToggleStealth={() => engineRef.current?.toggleStealth()}
        onStrikeOrDash={() => engineRef.current?.triggerStrikeOrDash()}
        onFireHeldChange={(held) => engineRef.current?.setFireHeld(held)}
        onSelectWeapon={(id) => engineRef.current?.selectWeapon(id)}
        onReload={() => engineRef.current?.reloadWeapon()}
        onJoystickMove={(dx, dy) => engineRef.current?.setJoystickVector(dx, dy)}
      />

      {/* Title Screen, Pause, Victory, Game Over & Cocos Creator 3.x Scripts Modals */}
      <GameModals
        hud={hud}
        onStart={(stageIdx) => engineRef.current?.startGame(stageIdx)}
        onResume={() => engineRef.current?.togglePause()}
        onRestart={() => engineRef.current?.restartStage()}
        onNextStage={() => engineRef.current?.nextStage()}
        onTitle={() => engineRef.current?.returnToTitle()}
        onToggleJoystick={() => engineRef.current?.toggleJoystick()}
      />
    </main>
  );
}

export default App;
