import { ARMOR_DEFINITIONS } from './constants';
import type {
  ArmorId,
  AuraId,
  BackAccessoryId,
  HeadAccessoryId,
} from './types';

export type FighterActionKind =
  | 'idle'
  | 'strike'
  | 'kick'
  | 'dash'
  | 'parry'
  | 'stunned'
  | 'ko';

export interface RenderableFighterPose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  action: FighterActionKind;
  actionProgress: number;
  hitFlash: boolean;
  scaleX: number;
  scaleY: number;
  walkCycle: number;
  chassisColor: string;
  accentHex: string;
  headgear: HeadAccessoryId;
  backGear: BackAccessoryId;
  aura: AuraId;
  armorId?: ArmorId;
  armorBroken?: boolean;
  cyberTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  isBoss: boolean;
  isOverlord: boolean;
  handle: string;
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function drawArticulatedFighter(
  ctx: CanvasRenderingContext2D,
  f: RenderableFighterPose,
  options: { showShadow?: boolean; showTag?: boolean; tagText?: string; timeSec?: number } = {}
): void {
  const timeSec = options.timeSec ?? 0;

  ctx.save();
  ctx.translate(f.x, f.y);

  // Ground shadow
  if (options.showShadow !== false) {
    const shadowScale = clampVal(1 - Math.abs(f.y) / 360, 0.3, 1);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 24 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Aura behind fighter
  if (f.aura !== 'none' && !f.hitFlash && f.action !== 'ko') {
    ctx.save();
    if (f.aura === 'void_ring') {
      ctx.translate(0, -48);
      ctx.rotate(timeSec * 2.2);
      ctx.strokeStyle = f.accentHex;
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (f.aura === 'arc_static') {
      ctx.strokeStyle = f.accentHex;
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const a = timeSec * 7 + i * 2.1;
        const rx = Math.cos(a) * 22;
        const ry = -46 + Math.sin(a * 1.4) * 26;
        ctx.beginPath();
        ctx.moveTo(rx - 6, ry - 4);
        ctx.lineTo(rx + 2, ry + 1);
        ctx.lineTo(rx - 2, ry + 7);
        ctx.stroke();
      }
    } else if (f.aura === 'ember_sparks') {
      ctx.fillStyle = f.accentHex;
      for (let i = 0; i < 5; i++) {
        const phase = (timeSec * 1.4 + i * 0.23) % 1;
        const ex = Math.sin(i * 2.3 + timeSec * 3) * 18;
        const ey = -12 - phase * 78;
        ctx.globalAlpha = 1 - phase;
        ctx.fillRect(ex - 2, ey - 2, 4, 4);
      }
    }
    ctx.restore();
  }

  // Scale for squash-and-stretch + facing
  ctx.scale(f.facing * f.scaleX, f.scaleY);

  // KO topple rotation
  if (f.action === 'ko') {
    ctx.translate(0, -18);
    ctx.rotate(-Math.PI * 0.48);
    ctx.translate(0, 18);
  }

  const bodyColor = f.hitFlash
    ? '#FFFFFF'
    : f.action === 'stunned'
    ? '#94A3B8'
    : f.chassisColor || '#E2E8F0';
  const accent = f.hitFlash ? '#FFFFFF' : f.accentHex;
  const lean = clampVal(f.vx * 0.0007, -0.22, 0.22);

  ctx.rotate(lean);

  const stride = f.grounded ? Math.sin(f.walkCycle) * 0.55 : 0.35;
  const isStriking = f.action === 'strike';
  const isKicking = f.action === 'kick';
  const isParry = f.action === 'parry';
  const hipY = -36;
  const shoulderY = -66;

  // Back Gear (rendered behind torso)
  if (!f.hitFlash && f.backGear !== 'none') {
    const flutter = Math.sin(timeSec * 8 + f.walkCycle) * 5;
    const dragX = clampVal(-f.vx * 0.03 * f.facing, -18, 12);
    if (f.backGear === 'tattered_scarf') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY + 2);
      ctx.quadraticCurveTo(
        -18 + dragX * 0.6,
        shoulderY + 6 + flutter * 0.6,
        -30 + dragX,
        shoulderY + 18 + flutter
      );
      ctx.stroke();
    } else if (f.backGear === 'spiked_mantle') {
      ctx.fillStyle = '#1E2533';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY);
      ctx.lineTo(-24 + dragX * 0.4, shoulderY + 12);
      ctx.lineTo(-18 + dragX * 0.5, shoulderY + 38 + flutter * 0.3);
      ctx.lineTo(-4, shoulderY + 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (f.backGear === 'plasma_thrusters') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-13, shoulderY + 2, 10, 18);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-12, shoulderY + 20);
      ctx.lineTo(-8, shoulderY + 34 + Math.abs(flutter));
      ctx.lineTo(-4, shoulderY + 20);
      ctx.closePath();
      ctx.fill();
    } else if (f.backGear === 'jet_wings') {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      // Upper wing blade
      ctx.beginPath();
      ctx.moveTo(-3, shoulderY + 6);
      ctx.lineTo(-34, shoulderY - 18 + flutter * 0.4);
      ctx.lineTo(-22, shoulderY + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Lower wing blade
      ctx.beginPath();
      ctx.moveTo(-3, shoulderY + 12);
      ctx.lineTo(-28, shoulderY + 18 + flutter * 0.5);
      ctx.lineTo(-16, shoulderY + 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Back Leg
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-3, hipY);
  ctx.lineTo(-10 - stride * 18, -18);
  ctx.lineTo(-12 - stride * 24, -2);
  ctx.stroke();

  const armorId = f.armorId ?? 'none';
  const hasIntactArmor = armorId !== 'none' && !f.armorBroken;
  const armorDef = ARMOR_DEFINITIONS[armorId] ?? ARMOR_DEFINITIONS.none;

  // Front Leg (or High Kick extension)
  ctx.strokeStyle = f.cyberTier >= 2 ? accent : bodyColor;
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(3, hipY);
  if (isKicking) {
    const kickExt = Math.sin(clampVal(f.actionProgress * 1.4, 0, 1) * Math.PI);
    const kneeX = 20 + kickExt * 24;
    const kneeY = hipY - 10 - kickExt * 14;
    const footX = 34 + kickExt * 42;
    const footY = hipY - 12 - kickExt * 26;
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();

    if (hasIntactArmor && !f.hitFlash) {
      ctx.strokeStyle = armorDef.primaryHex;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX - 3, footY + 1);
      ctx.stroke();
      ctx.strokeStyle = armorDef.trimHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX - 3, footY + 1);
      ctx.stroke();
    }
  } else {
    const kneeX = 8 + stride * 18;
    const footX = 10 + stride * 24;
    ctx.lineTo(kneeX, -18);
    ctx.lineTo(footX, -2);
    ctx.stroke();

    if (hasIntactArmor && !f.hitFlash) {
      ctx.strokeStyle = armorDef.primaryHex;
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      ctx.moveTo(kneeX, -18);
      ctx.lineTo(footX, -4);
      ctx.stroke();
      ctx.strokeStyle = armorDef.trimHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(kneeX + 2, -17);
      ctx.lineTo(footX + 2, -5);
      ctx.stroke();
    }
  }

  // Torso Chassis
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(0, hipY);
  ctx.lineTo(2, shoulderY);
  ctx.stroke();

  // Core Reactor / Chest Plate Accent
  ctx.fillStyle = accent;
  ctx.fillRect(-3, shoulderY + 7, 10, 12);

  // Armor Cuirass & Shoulder Pauldron Worn Over Torso
  if (hasIntactArmor && !f.hitFlash) {
    ctx.fillStyle = armorDef.primaryHex;
    ctx.strokeStyle = armorDef.trimHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, shoulderY + 1);
    ctx.lineTo(12, shoulderY + 1);
    ctx.lineTo(9, hipY - 2);
    ctx.lineTo(-7, hipY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Material-specific chest styling
    if (armorId === 'scrap_vest') {
      ctx.fillStyle = armorDef.trimHex;
      ctx.fillRect(-5, shoulderY + 5, 3, 3);
      ctx.fillRect(5, shoulderY + 5, 3, 3);
      ctx.fillRect(-4, hipY - 8, 10, 3);
    } else if (armorId === 'ceramic_brigade') {
      ctx.fillStyle = armorDef.trimHex;
      ctx.fillRect(-4, shoulderY + 10, 11, 4);
      ctx.fillRect(-3, shoulderY + 18, 9, 3);
    } else if (armorId === 'titanium_aegis') {
      ctx.strokeStyle = armorDef.trimHex;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-7, shoulderY + 7);
      ctx.lineTo(2, shoulderY + 18);
      ctx.lineTo(10, shoulderY + 7);
      ctx.stroke();
    } else if (armorId === 'obsidian_carapace') {
      ctx.fillStyle = armorDef.trimHex;
      ctx.beginPath();
      ctx.moveTo(-10, shoulderY + 3);
      ctx.lineTo(-16, shoulderY - 7);
      ctx.lineTo(-2, shoulderY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-2, shoulderY + 10, 6, 12);
    } else if (armorId === 'sovereign_gold') {
      ctx.fillStyle = armorDef.trimHex;
      ctx.beginPath();
      ctx.moveTo(2, shoulderY + 7);
      ctx.lineTo(8, shoulderY + 15);
      ctx.lineTo(2, shoulderY + 23);
      ctx.lineTo(-4, shoulderY + 15);
      ctx.closePath();
      ctx.fill();
    }

    // Armored Shoulder Pauldron
    ctx.fillStyle = armorDef.primaryHex;
    ctx.strokeStyle = armorDef.trimHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, shoulderY - 3);
    ctx.lineTo(11, shoulderY - 3);
    ctx.lineTo(14, shoulderY + 8);
    ctx.lineTo(-4, shoulderY + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (armorId !== 'none' && f.armorBroken && !f.hitFlash) {
    // Broken armor crack visual across torso
    ctx.strokeStyle = armorDef.trimHex;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, shoulderY + 6);
    ctx.lineTo(2, shoulderY + 14);
    ctx.lineTo(-2, shoulderY + 22);
    ctx.lineTo(5, hipY - 4);
    ctx.stroke();
  }

  // Back Arm
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-2, shoulderY + 3);
  ctx.lineTo(-14, shoulderY + 18);
  ctx.lineTo(-6, shoulderY + 28);
  ctx.stroke();

  // Head & Visor
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(3, shoulderY - 15, 11.5, 0, Math.PI * 2);
  ctx.fill();

  // Cyber Visor Eye slit
  ctx.fillStyle = accent;
  ctx.fillRect(4, shoulderY - 18, 9, 4);

  // Scars rendered visually on helmet/chassis
  if (f.scarsCount > 0 && !f.hitFlash) {
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, shoulderY - 22);
    ctx.lineTo(3, shoulderY - 13);
    if (f.scarsCount >= 3) {
      ctx.moveTo(-4, shoulderY + 12);
      ctx.lineTo(5, shoulderY + 20);
    }
    ctx.stroke();
  }

  // Headgear Accessories (or Boss/Overlord Crown)
  const effectiveHead =
    f.isOverlord || (f.isBoss && f.headgear === 'none') ? 'spire_crown' : f.headgear;
  if (!f.hitFlash && effectiveHead !== 'none') {
    if (effectiveHead === 'spire_crown') {
      ctx.fillStyle = f.isOverlord ? '#FBBF24' : accent;
      ctx.beginPath();
      ctx.moveTo(-6, shoulderY - 25);
      ctx.lineTo(-2, shoulderY - 36);
      ctx.lineTo(3, shoulderY - 27);
      ctx.lineTo(8, shoulderY - 37);
      ctx.lineTo(12, shoulderY - 25);
      ctx.closePath();
      ctx.fill();
    } else if (effectiveHead === 'horned_helm') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, shoulderY - 24);
      ctx.quadraticCurveTo(-10, shoulderY - 32, -6, shoulderY - 38);
      ctx.moveTo(6, shoulderY - 24);
      ctx.quadraticCurveTo(16, shoulderY - 32, 14, shoulderY - 39);
      ctx.stroke();
    } else if (effectiveHead === 'mohawk_fin') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-6, shoulderY - 24);
      ctx.lineTo(-2, shoulderY - 37);
      ctx.lineTo(11, shoulderY - 28);
      ctx.lineTo(8, shoulderY - 24);
      ctx.closePath();
      ctx.fill();
    } else if (effectiveHead === 'samurai_crest') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, shoulderY - 24);
      ctx.lineTo(-6, shoulderY - 36);
      ctx.moveTo(4, shoulderY - 24);
      ctx.lineTo(14, shoulderY - 36);
      ctx.stroke();
    } else if (effectiveHead === 'halo_ring') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(3, shoulderY - 32, 13, 3.8, -0.08, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Front Striking Arm + Cybernetic Gauntlet
  ctx.strokeStyle = f.cyberTier >= 1 ? accent : bodyColor;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(4, shoulderY + 3);
  if (isStriking) {
    const punchExt = Math.sin(clampVal(f.actionProgress * 1.5, 0, 1) * Math.PI);
    const reachX = 18 + punchExt * 44;
    ctx.lineTo(14 + punchExt * 16, shoulderY + 4);
    ctx.lineTo(reachX, shoulderY + 2);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(reachX + 3, shoulderY + 2, 6 + f.cyberTier, 0, Math.PI * 2);
    ctx.fill();
  } else if (isParry) {
    ctx.lineTo(16, shoulderY + 12);
    ctx.lineTo(18, shoulderY - 2);
    ctx.stroke();

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(12, shoulderY + 8, 28, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
  } else {
    ctx.lineTo(14, shoulderY + 15);
    ctx.lineTo(20, shoulderY + 6);
    ctx.stroke();

    if (f.cyberTier >= 1) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(21, shoulderY + 5, 4.5 + f.cyberTier * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  if (options.showTag) {
    ctx.save();
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = options.tagText === 'YOU' ? '#F59E0B' : 'rgba(226, 232, 240, 0.72)';
    ctx.fillText(options.tagText ?? f.handle, f.x, f.y - 106);
    ctx.restore();
  }
}
