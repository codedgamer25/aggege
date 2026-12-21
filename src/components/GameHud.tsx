import React, { useRef, useState } from 'react';
import { HudSnapshot, WeaponId } from '../game/types';
import { WEAPON_ORDER, WEAPONS } from '../game/weapons';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onMute: () => void;
  onToggleStealth: () => void;
  onStrikeOrDash: () => void;
  onFireHeldChange: (held: boolean) => void;
  onSelectWeapon: (id: WeaponId) => void;
  onReload: () => void;
  onJoystickMove: (dx: number, dy: number) => void;
}

function WeaponIcon({ id }: { id: WeaponId }) {
  if (id === 'knife') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path
          d="M19.5 4.5L10.5 13.5L8.2 11.2L15.8 3.6C17 2.4 18.8 2.8 19.5 4.5Z"
          fill="currentColor"
          stroke="#0e100e"
          strokeWidth="1.3"
        />
        <path d="M10.5 13.5L6 18L4.5 19.5L6.5 15.2L8.2 11.2Z" fill="#c29558" stroke="#0e100e" strokeWidth="1.3" />
      </svg>
    );
  }
  if (id === 'pistol') {
    return (
      <svg viewBox="0 0 28 18" className="h-4 w-5 shrink-0" aria-hidden="true">
        <path
          d="M3 5H17V9H10L8.5 15H4.5L6 9H3V5ZM17 5.8H25V8.4H17V5.8Z"
          fill="currentColor"
          stroke="#0e100e"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (id === 'shotgun') {
    return (
      <svg viewBox="0 0 32 18" className="h-4 w-6 shrink-0" aria-hidden="true">
        <path
          d="M2 12L7 7H29V10H15L12 11H8L5 14H2V12Z"
          fill="currentColor"
          stroke="#0e100e"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="16" y="9.5" width="7" height="2.6" fill="#c2834b" stroke="#0e100e" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 34 18" className="h-4 w-6 shrink-0" aria-hidden="true">
      <path
        d="M2 11L6.5 6.5H23V7.5H31V9.8H23V10.5H18L19.5 15.5H16L14.5 10.5H10L8.5 14H6L7 10.5H4L2 12.5V11Z"
        fill="currentColor"
        stroke="#0e100e"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onPause,
  onMute,
  onToggleStealth,
  onStrikeOrDash,
  onFireHeldChange,
  onSelectWeapon,
  onReload,
  onJoystickMove,
}) => {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  if (hud.phase !== 'playing') return null;

  const isGunEquipped = WEAPONS[hud.weaponId].isGun;

  const updateStick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const nx = dist > 0.001 ? (dx / dist) * (clamped / maxR) : 0;
    const ny = dist > 0.001 ? (dy / dist) * (clamped / maxR) : 0;
    setKnobOffset({ x: nx * maxR, y: ny * maxR });
    onJoystickMove(nx, ny);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  };

  const ringR = 26;
  const ringCirc = 2 * Math.PI * ringR;
  const stealthDashOffset = ringCirc * (1 - hud.stealthEnergy / 100);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP BAR: Pause (Left) | Angled Agege District & Horde Counter (Center) | Gem Counter & Audio (Right) */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause game"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-md border-2 border-[#0e100e] bg-[#202420]/95 text-[#f4f1ea] shadow-[0_3px_0_#0b0d0b] transition-transform hover:bg-[#2c322c] active:translate-y-0.5"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
            <rect x="6" y="4.5" width="4.2" height="15" rx="1.2" />
            <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" />
          </svg>
        </button>

        {/* Top-Center Angled Agege District & Zombie Horde Banner */}
        <div
          className="relative mx-auto flex min-w-[208px] max-w-[390px] flex-col items-center border-2 border-[#0e100e] bg-[#1e221e]/95 px-5 py-1.5 shadow-[0_4px_0_#0b0d0b] sm:px-6"
          style={{
            clipPath: 'polygon(0 0, 100% 0, calc(100% - 14px) 100%, 14px 100%)',
          }}
        >
          <div
            data-testid="hud-district"
            className="font-display whitespace-nowrap text-xs font-bold tracking-wider text-[#f5f3ec] sm:text-base hud-stroke"
          >
            AGEGE · {hud.currentDistrict}
          </div>
          <div className="mt-0.5 flex items-center gap-2.5 sm:gap-3">
            <span
              data-testid="hud-zombies"
              className="font-display font-mono-hud whitespace-nowrap text-xs font-bold tracking-wider text-[#ef4444] sm:text-sm"
            >
              ZOMBIES: {hud.zombiesKilled}/{hud.zombiesTotal}
            </span>
            <div className="flex items-center gap-0.5 sm:gap-1" aria-label={`Health ${hud.hp} of ${hud.maxHp}`}>
              {Array.from({ length: hud.maxHp }).map((_, idx) => {
                const full = idx < hud.hp;
                return (
                  <svg key={idx} viewBox="0 0 18 18" className="h-3.5 w-3.5" aria-hidden="true">
                    <path
                      d="M9 15.8L2.8 9.6C1.4 8.2 1.4 5.8 2.8 4.4C4.2 3 6.5 3 7.9 4.4L9 5.5L10.1 4.4C11.5 3 13.8 3 15.2 4.4C16.6 5.8 16.6 8.2 15.2 9.6L9 15.8Z"
                      fill={full ? '#ef4444' : '#2a2e2a'}
                      stroke="#0e100e"
                      strokeWidth="1.8"
                    />
                    {full && <circle cx="6.2" cy="6.6" r="1.1" fill="#fca5a5" />}
                  </svg>
                );
              })}
            </div>
          </div>
        </div>

        {/* Top-Right Gem Counter & Mute */}
        <div className="flex shrink-0 items-center gap-1.5">
          <div
            data-testid="hud-gems"
            aria-label={`Gems collected: ${hud.gems}`}
            className="flex h-11 items-center gap-1.5 rounded-md border-2 border-[#0e100e] bg-[#1e221e]/95 px-2.5 shadow-[0_3px_0_#0b0d0b]"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
              <polygon
                points="12,2 20,8 18.5,17 12,22 5.5,17 4,8"
                fill="#e51937"
                stroke="#0e100e"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <polygon points="12,2 19,8 12,11.5 5,8" fill="#ff748b" />
              <circle cx="9.2" cy="7.5" r="1.4" fill="#ffffff" />
            </svg>
            <span className="font-display font-mono-hud min-w-[18px] text-right text-base font-bold text-[#f5f3ec]">
              {hud.gems}
            </span>
          </div>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onMute();
            }}
            className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-md border-2 border-[#0e100e] bg-[#202420]/95 text-[#d7dad2] shadow-[0_3px_0_#0b0d0b] transition-transform hover:bg-[#2c322c] active:translate-y-0.5"
          >
            {hud.muted ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2.2" aria-hidden="true">
                <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" strokeLinejoin="round" />
                <line x1="22" y1="9" x2="16" y2="15" strokeLinecap="round" />
                <line x1="16" y1="9" x2="22" y2="15" strokeLinecap="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2.2" aria-hidden="true">
                <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" strokeLinejoin="round" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
                <path d="M18.8 5.5a9 9 0 0 1 0 13" strokeLinecap="round" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* BOTTOM CONTROLS: Weapon Selector Strip + Joystick / Stealth / Reload + Fire */}
      <div className="flex flex-col gap-2">
        {/* Compact 4-Slot Comic Weapon Arsenal Selector */}
        <div className="flex justify-center">
          <div className="pointer-events-auto flex items-center gap-1 rounded-md border-2 border-[#0e100e] bg-[#161a16]/92 p-1 shadow-[0_4px_0_#0b0d0b]">
            {WEAPON_ORDER.map((id, idx) => {
              const spec = WEAPONS[id];
              const active = hud.weaponId === id;
              const ammoBadge =
                id === 'knife'
                  ? 'SILENT'
                  : id === 'pistol'
                    ? active
                      ? `${hud.ammoMag}/∞`
                      : '∞'
                    : id === 'shotgun'
                      ? active
                        ? `${hud.ammoMag}/${hud.ammoReserve}`
                        : String(hud.shotgunAmmo)
                      : active
                        ? `${hud.ammoMag}/${hud.ammoReserve}`
                        : String(hud.rifleAmmo);

              return (
                <button
                  key={id}
                  type="button"
                  tabIndex={-1}
                  data-testid={`weapon-${id}`}
                  aria-pressed={active}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.currentTarget.blur();
                    onSelectWeapon(id);
                  }}
                  className={`flex items-center gap-1.5 rounded border px-2 py-1 text-left transition-colors sm:px-2.5 ${
                    active
                      ? 'border-[#facc15] bg-[#363d24] text-[#fef08a]'
                      : 'border-transparent bg-[#222722] text-[#c4cbc0] hover:bg-[#2c332c]'
                  }`}
                >
                  <span className="font-mono-hud hidden text-[10px] font-bold opacity-65 sm:inline">{idx + 1}</span>
                  <WeaponIcon id={id} />
                  <div className="flex flex-col leading-none">
                    <span className="font-display text-[10px] font-bold tracking-wider sm:text-[11px]">
                      {spec.shortLabel}
                    </span>
                    <span className="font-mono-hud mt-0.5 text-[9px] font-semibold opacity-85">
                      {active && hud.isReloading ? 'RELOAD' : ammoBadge}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Lower Thumb Row: Joystick (Left) | Stealth Cloak (Center) | Reload + Fire/Strike (Right) */}
        <div className="flex items-end justify-between px-0.5 pb-0.5 sm:px-4 sm:pb-1">
          {/* Bottom-Left Virtual Joystick */}
          <div className="w-24 sm:w-28">
            {hud.joystickEnabled && (
              <div
                ref={joyRef}
                role="application"
                aria-label="Virtual movement joystick"
                onPointerDown={handleStickDown}
                onPointerMove={handleStickMove}
                onPointerUp={handleStickUp}
                onPointerCancel={handleStickUp}
                className="pointer-events-auto relative flex h-[74px] w-[74px] touch-none items-center justify-center rounded-full border-2 border-[#e5e7df]/35 bg-[#121512]/45 shadow-[0_3px_12px_rgba(0,0,0,0.45)] sm:h-20 sm:w-20"
              >
                <div
                  className="h-8 w-8 rounded-full border-2 border-[#141614] bg-[#e8eadf]/75 shadow-inner transition-transform duration-75 sm:h-9 sm:w-9"
                  style={{
                    transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
                  }}
                />
              </div>
            )}
          </div>

          {/* Bottom-Center Stealth Mode Toggle */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.stealthActive ? 'Disable stealth crouch' : 'Enable stealth crouch'}
            aria-pressed={hud.stealthActive}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.currentTarget.blur();
              onToggleStealth();
            }}
            className={`pointer-events-auto relative flex h-14 w-14 items-center justify-center rounded-full border-2 transition-transform active:scale-95 sm:h-16 sm:w-16 ${
              hud.stealthActive
                ? 'border-[#bef264] bg-[#26361c]/95 text-[#d9f99d] shadow-[0_0_0_3px_#0e100e]'
                : 'border-[#d6d8ce]/65 bg-[#181b18]/80 text-[#f3f4ee] shadow-[0_4px_0_#0b0d0b]'
            }`}
          >
            <svg viewBox="0 0 60 60" className="pointer-events-none absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="30" cy="30" r={ringR} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="3.2" />
              <circle
                cx="30"
                cy="30"
                r={ringR}
                fill="none"
                stroke={hud.stealthActive ? '#a3e635' : '#e5e7dc'}
                strokeWidth="3.2"
                strokeDasharray={ringCirc}
                strokeDashoffset={stealthDashOffset}
                strokeLinecap="round"
              />
            </svg>
            <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current sm:h-7 sm:w-7" strokeWidth="2.1" aria-hidden="true">
              <path d="M2 12s3.8-6.5 10-6.5c2.2 0 4.2.8 5.8 1.9" strokeLinecap="round" />
              <path d="M22 12s-3.8 6.5-10 6.5c-2.2 0-4.2-.8-5.8-1.9" strokeLinecap="round" />
              <circle cx="12" cy="12" r="2.8" />
              <line x1="4" y1="20" x2="20" y2="4" strokeLinecap="round" strokeWidth="2.4" />
            </svg>
          </button>

          {/* Bottom-Right Reload + Primary Fire / Knife Strike Action */}
          <div className="flex w-28 items-end justify-end gap-2 sm:w-32">
            {isGunEquipped && (
              <button
                type="button"
                tabIndex={-1}
                aria-label="Reload gun"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.blur();
                  onReload();
                }}
                className={`pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-[0_3px_0_#0b0d0b] transition-transform active:scale-95 ${
                  hud.isReloading
                    ? 'border-[#facc15] bg-[#363218]/95 text-[#fde047]'
                    : 'border-[#d6d8ce]/60 bg-[#1c201c]/88 text-[#e5e7df] hover:bg-[#2c332c]'
                }`}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="2.2" aria-hidden="true">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" strokeLinecap="round" />
                  <polyline points="21 3 21 9 15 9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-fire-btn"
              aria-label={isGunEquipped ? 'Fire gun' : 'Knife strike or shadow dash'}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                onFireHeldChange(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onFireHeldChange(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                onFireHeldChange(false);
              }}
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                if (!isGunEquipped) onStrikeOrDash();
              }}
              className={`pointer-events-auto flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border-2 transition-transform active:scale-95 sm:h-[68px] sm:w-[68px] ${
                isGunEquipped
                  ? 'border-[#fca5a5] bg-[#b91c1c]/95 text-white shadow-[0_4px_0_#0b0d0b] hover:bg-[#dc2626]'
                  : hud.dashReady
                    ? 'border-[#e5e7df]/65 bg-[#1c201c]/85 text-[#f4f1ea] shadow-[0_4px_0_#0b0d0b] hover:bg-[#2a302a]'
                    : 'border-[#7c8077]/35 bg-[#141714]/65 text-[#8a8f85]'
              }`}
            >
              {isGunEquipped ? (
                <>
                  <svg viewBox="0 0 24 24" className="h-7 w-7 fill-none stroke-current" strokeWidth="2.3" aria-hidden="true">
                    <circle cx="12" cy="12" r="7" />
                    <line x1="12" y1="2" x2="12" y2="6" strokeLinecap="round" />
                    <line x1="12" y1="18" x2="12" y2="22" strokeLinecap="round" />
                    <line x1="2" y1="12" x2="6" y2="12" strokeLinecap="round" />
                    <line x1="18" y1="12" x2="22" y2="12" strokeLinecap="round" />
                    <circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none" />
                  </svg>
                  <span className="font-display text-[9px] font-bold tracking-widest">FIRE</span>
                </>
              ) : (
                <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
                  <path
                    d="M19.5 4.5L10.5 13.5L8.2 11.2L15.8 3.6C17 2.4 18.8 2.8 19.5 4.5Z"
                    fill="currentColor"
                    stroke="#0e100e"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M10.5 13.5L6.5 17.5L4.5 19.5L6.5 15.2L8.2 11.2Z"
                    fill="#c29558"
                    stroke="#0e100e"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
