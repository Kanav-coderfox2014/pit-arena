import React, { useEffect, useRef } from 'react';
import { drawArticulatedFighter } from '../game/fighterRenderer';
import type {
  ArmorId,
  CustomSkinDesign,
  FighterAppearance,
  FighterGender,
  PremadeSkinId,
} from '../game/types';

interface FighterAvatarProps {
  handle: string;
  gender?: FighterGender;
  armorId?: ArmorId;
  appearance?: FighterAppearance;
  premadeSkin?: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped?: boolean;
  cyberTier?: 0 | 1 | 2 | 3;
  scarsCount?: number;
  isOnline?: boolean;
  size?: number;
  className?: string;
}

export const FighterAvatar: React.FC<FighterAvatarProps> = ({
  handle,
  gender = 'boy',
  armorId = 'none',
  appearance,
  premadeSkin = 'none',
  customSkin,
  customSkinEquipped = false,
  cyberTier = 0,
  scarsCount = 0,
  isOnline,
  size = 46,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const accentHex = appearance?.accentColor || '#F59E0B';
  const chassisColor = appearance?.chassisColor || '#E2E8F0';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = size * dpr;
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // Subtle circular radial backdrop matching fighter's energy accent
    const bgGrad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.35,
      2,
      size * 0.5,
      size * 0.5,
      size * 0.65
    );
    bgGrad.addColorStop(0, `${accentHex}33`);
    bgGrad.addColorStop(1, '#090C12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Center & zoom onto upper body (torso, shoulders, neck, head, hair, headgear)
    // In fighter coordinates, head center is ~ -81, shoulders ~ -66, hips ~ -36.
    // Centering y around -64 shows full upper body cleanly inside the circle.
    ctx.save();
    const zoom = size / 64;
    ctx.translate(size * 0.5, size * 0.5 + 66 * zoom);
    ctx.scale(zoom, zoom);

    drawArticulatedFighter(
      ctx,
      {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        facing: 1,
        grounded: true,
        action: 'idle',
        actionProgress: 0,
        hitFlash: false,
        scaleX: 1,
        scaleY: 1,
        walkCycle: 0,
        chassisColor,
        accentHex,
        headgear: appearance?.headgear ?? 'none',
        backGear: appearance?.backGear ?? 'none',
        aura: 'none',
        armorId,
        armorBroken: false,
        armorSkin: appearance?.armorSkin ?? 'none',
        hairStyle: appearance?.hairStyle ?? 'none',
        faceGear: appearance?.faceGear ?? 'none',
        pet: 'none',
        weaponFx: 'none',
        gender,
        premadeSkin,
        customSkin,
        customSkinEquipped,
        viewFacing: 'front',
        cyberTier,
        scarsCount,
        isBoss: false,
        isOverlord: false,
        handle,
      },
      { showShadow: false, showTag: false, timeSec: 0.4 }
    );
    ctx.restore();
  }, [
    size,
    handle,
    gender,
    armorId,
    chassisColor,
    accentHex,
    appearance?.headgear,
    appearance?.backGear,
    appearance?.armorSkin,
    appearance?.hairStyle,
    appearance?.faceGear,
    premadeSkin,
    customSkin,
    customSkinEquipped,
    cyberTier,
    scarsCount,
  ]);

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden border-2 bg-[#090C12] ${className}`}
      style={{
        width: size,
        height: size,
        borderColor: isOnline === true ? '#34D399' : `${accentHex}88`,
      }}
      title={`${handle} (${gender === 'girl' ? 'Girl' : 'Boy'} Frame)`}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block"
        aria-label={`${handle} upper-body portrait`}
      />
    </div>
  );
};
