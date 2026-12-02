import { ARMOR_DEFINITIONS } from './constants';
import type {
  ArmorId,
  ArmorSkinId,
  AuraId,
  BackAccessoryId,
  FaceAccessoryId,
  HairStyleId,
  HeadAccessoryId,
  PetId,
  WeaponFxId,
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
  armorSkin?: ArmorSkinId;
  hairStyle?: HairStyleId;
  faceGear?: FaceAccessoryId;
  pet?: PetId;
  weaponFx?: WeaponFxId;
  isStealthOwner?: boolean;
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

  if (f.isStealthOwner) {
    ctx.globalAlpha = 0.28;
  }

  // Ground shadow
  if (options.showShadow !== false && !f.isStealthOwner) {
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
      ctx.beginPath();
      ctx.moveTo(-3, shoulderY + 6);
      ctx.lineTo(-34, shoulderY - 18 + flutter * 0.4);
      ctx.lineTo(-22, shoulderY + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-3, shoulderY + 12);
      ctx.lineTo(-28, shoulderY + 18 + flutter * 0.5);
      ctx.lineTo(-16, shoulderY + 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (f.backGear === 'katana_rig') {
      // Crossed twin cyber katanas behind torso
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#94A3B8';
      ctx.beginPath();
      ctx.moveTo(-20, shoulderY - 18);
      ctx.lineTo(14, shoulderY + 28);
      ctx.moveTo(-24, shoulderY + 24);
      ctx.lineTo(12, shoulderY - 16);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-20, shoulderY - 18);
      ctx.lineTo(-14, shoulderY - 10);
      ctx.moveTo(12, shoulderY - 16);
      ctx.lineTo(7, shoulderY - 9);
      ctx.stroke();
    } else if (f.backGear === 'holo_banner') {
      // Slanted neon Spire war standard
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-4, shoulderY + 14);
      ctx.lineTo(-22, shoulderY - 34);
      ctx.stroke();
      ctx.fillStyle = `${accent}66`;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-22, shoulderY - 34);
      ctx.lineTo(-42 + dragX * 0.4, shoulderY - 26 + flutter * 0.5);
      ctx.lineTo(-38 + dragX * 0.5, shoulderY - 4 + flutter * 0.6);
      ctx.lineTo(-17, shoulderY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (f.backGear === 'spider_arms') {
      // 4 articulated robotic servo arms
      const wave = Math.sin(timeSec * 5) * 3;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3.4;
      const tips = [
        [-28, shoulderY - 24 + wave],
        [-34, shoulderY - 4 - wave],
        [-32, shoulderY + 16 + wave],
        [-22, shoulderY + 30 - wave],
      ];
      for (const [tx, ty] of tips) {
        ctx.beginPath();
        ctx.moveTo(-4, shoulderY + 10);
        ctx.lineTo((tx - 4) * 0.55, ty - 8);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(tx, ty, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (f.backGear === 'seraph_wings') {
      // Multi-feather radiant energy wings
      const flap = Math.sin(timeSec * 4.5) * 4;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? `${accent}CC` : '#E2E8F0CC';
        ctx.beginPath();
        ctx.moveTo(-4, shoulderY + 6 + i * 3);
        ctx.lineTo(-42 + i * 4, shoulderY - 26 + i * 12 + flap * (1 - i * 0.15));
        ctx.lineTo(-24 + i * 3, shoulderY - 8 + i * 11);
        ctx.closePath();
        ctx.fill();
      }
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

    // Spray-Painted Armor Skin Layer (clipped cleanly inside cuirass!)
    const skin = f.armorSkin ?? 'none';
    if (skin !== 'none') {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-9, shoulderY + 1);
      ctx.lineTo(12, shoulderY + 1);
      ctx.lineTo(9, hipY - 2);
      ctx.lineTo(-7, hipY - 2);
      ctx.closePath();
      ctx.clip();

      if (skin === 'neon_splatter') {
        ctx.fillStyle = '#06B6D4';
        ctx.beginPath();
        ctx.arc(-4, shoulderY + 10, 6, 0, Math.PI * 2);
        ctx.arc(8, hipY - 8, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#EC4899';
        ctx.beginPath();
        ctx.arc(6, shoulderY + 12, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-2, shoulderY + 16, 2.5, 11);
      } else if (skin === 'hazard_tag') {
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(-10, shoulderY + 1, 24, 30);
        ctx.fillStyle = '#0F172A';
        for (let sx = -18; sx < 20; sx += 7) {
          ctx.beginPath();
          ctx.moveTo(sx, shoulderY);
          ctx.lineTo(sx + 4, shoulderY);
          ctx.lineTo(sx - 6, hipY);
          ctx.lineTo(sx - 10, hipY);
          ctx.closePath();
          ctx.fill();
        }
      } else if (skin === 'cyber_camo') {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-9, shoulderY + 1, 22, 28);
        ctx.fillStyle = '#10B981';
        ctx.fillRect(-7, shoulderY + 4, 8, 6);
        ctx.fillRect(2, shoulderY + 13, 9, 7);
        ctx.fillStyle = '#34D399';
        ctx.fillRect(-5, shoulderY + 20, 7, 5);
      } else if (skin === 'molten_graffiti') {
        ctx.fillStyle = '#FB923C';
        ctx.fillRect(-8, shoulderY + 3, 19, 5);
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.moveTo(-7, shoulderY + 18);
        ctx.lineTo(10, shoulderY + 8);
        ctx.lineTo(11, shoulderY + 14);
        ctx.lineTo(-6, shoulderY + 24);
        ctx.closePath();
        ctx.fill();
      } else if (skin === 'chromatic_stencil') {
        ctx.fillStyle = '#A855F7';
        ctx.beginPath();
        ctx.arc(2, shoulderY + 12, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.arc(-4, shoulderY + 21, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(4, shoulderY + 5, 6, 6);
      }
      ctx.restore();
    }

    // Armored Shoulder Pauldron
    ctx.fillStyle =
      skin === 'hazard_tag'
        ? '#F59E0B'
        : skin === 'cyber_camo'
        ? '#10B981'
        : skin === 'chromatic_stencil'
        ? '#A855F7'
        : armorDef.primaryHex;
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
  } else if (armorId === 'none' && (f.armorSkin ?? 'none') !== 'none' && !f.hitFlash) {
    // Spray paint stencil tag on bare torso frame as well
    const skin = f.armorSkin ?? 'none';
    ctx.fillStyle =
      skin === 'neon_splatter'
        ? '#06B6D4'
        : skin === 'hazard_tag'
        ? '#F59E0B'
        : skin === 'cyber_camo'
        ? '#10B981'
        : skin === 'molten_graffiti'
        ? '#FB923C'
        : '#A855F7';
    ctx.fillRect(-5, shoulderY + 12, 11, 5);
    ctx.fillRect(-3, shoulderY + 20, 8, 4);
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

  // Hair Styles (rendered over/behind crown before headgear crest)
  const hairStyle = f.hairStyle ?? 'none';
  if (!f.hitFlash && hairStyle !== 'none') {
    const hairFlutter = Math.sin(timeSec * 7 + f.walkCycle) * 3;
    const hairDrag = clampVal(-f.vx * 0.025 * f.facing, -12, 8);
    if (hairStyle === 'apex_spikes') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-6, shoulderY - 18);
      ctx.lineTo(-16 + hairDrag * 0.4, shoulderY - 32);
      ctx.lineTo(-3, shoulderY - 26);
      ctx.lineTo(-4, shoulderY - 38);
      ctx.lineTo(4, shoulderY - 27);
      ctx.lineTo(13, shoulderY - 35);
      ctx.lineTo(10, shoulderY - 22);
      ctx.closePath();
      ctx.fill();
    } else if (hairStyle === 'twin_braids') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(-4, shoulderY - 21);
      ctx.quadraticCurveTo(-18 + hairDrag, shoulderY - 18, -24 + hairDrag, shoulderY + 2 + hairFlutter);
      ctx.moveTo(-2, shoulderY - 24);
      ctx.quadraticCurveTo(-14 + hairDrag, shoulderY - 26, -20 + hairDrag, shoulderY - 8 - hairFlutter);
      ctx.stroke();
    } else if (hairStyle === 'samurai_topknot') {
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(0, shoulderY - 27, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-1, shoulderY - 28);
      ctx.quadraticCurveTo(-12 + hairDrag * 0.5, shoulderY - 33, -19 + hairDrag, shoulderY - 21 + hairFlutter * 0.5);
      ctx.stroke();
    } else if (hairStyle === 'flame_mane') {
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(-8, shoulderY - 14);
      ctx.lineTo(-18 + hairDrag * 0.5, shoulderY - 31 + hairFlutter * 0.4);
      ctx.lineTo(-6, shoulderY - 28);
      ctx.lineTo(-2, shoulderY - 40);
      ctx.lineTo(6, shoulderY - 29);
      ctx.lineTo(14, shoulderY - 33);
      ctx.lineTo(11, shoulderY - 21);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Face Accessories (rendered over visor/lower face)
  const faceGear = f.faceGear ?? 'none';
  if (!f.hitFlash && faceGear !== 'none') {
    if (faceGear === 'tactical_shades') {
      ctx.fillStyle = '#0EA5E9';
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(2, shoulderY - 20);
      ctx.lineTo(15, shoulderY - 20);
      ctx.lineTo(13, shoulderY - 13);
      ctx.lineTo(4, shoulderY - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (faceGear === 'oni_half_mask') {
      ctx.fillStyle = '#991B1B';
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(2, shoulderY - 12);
      ctx.lineTo(14, shoulderY - 12);
      ctx.lineTo(11, shoulderY - 3);
      ctx.lineTo(1, shoulderY - 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(9, shoulderY - 12, 2.5, 4);
      ctx.fillRect(12, shoulderY - 12, 2, 3.5);
    } else if (faceGear === 'fang_respirator') {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.fillRect(3, shoulderY - 12, 11, 8);
      ctx.strokeRect(3, shoulderY - 12, 11, 8);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(10, shoulderY - 8, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (faceGear === 'holo_scouter') {
      ctx.strokeStyle = '#34D399';
      ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(12, shoulderY - 16, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, shoulderY - 20);
      ctx.lineTo(12, shoulderY - 12);
      ctx.moveTo(8, shoulderY - 16);
      ctx.lineTo(16, shoulderY - 16);
      ctx.stroke();
    }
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

  // Weapon FX Color Override
  const weaponFx = f.weaponFx ?? 'none';
  const fxColor =
    weaponFx === 'emerald_slash'
      ? '#34D399'
      : weaponFx === 'void_lightning'
      ? '#A855F7'
      : weaponFx === 'solar_flare'
      ? '#FBBF24'
      : accent;

  // Front Striking Arm + Cybernetic Gauntlet + Weapon FX
  ctx.strokeStyle = f.cyberTier >= 1 ? fxColor : bodyColor;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(4, shoulderY + 3);
  if (isStriking) {
    const punchExt = Math.sin(clampVal(f.actionProgress * 1.5, 0, 1) * Math.PI);
    const reachX = 18 + punchExt * 44;
    ctx.lineTo(14 + punchExt * 16, shoulderY + 4);
    ctx.lineTo(reachX, shoulderY + 2);
    ctx.stroke();

    ctx.fillStyle = fxColor;
    ctx.beginPath();
    ctx.arc(reachX + 3, shoulderY + 2, 6 + f.cyberTier, 0, Math.PI * 2);
    ctx.fill();

    if (weaponFx !== 'none') {
      ctx.strokeStyle = fxColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(reachX + 3, shoulderY + 2, 13 + punchExt * 8, -0.9, 0.9);
      ctx.stroke();
    }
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

    if (f.cyberTier >= 1 || weaponFx !== 'none') {
      ctx.fillStyle = fxColor;
      ctx.beginPath();
      ctx.arc(21, shoulderY + 5, 4.5 + f.cyberTier * 0.7, 0, Math.PI * 2);
      ctx.fill();
      if (weaponFx !== 'none') {
        ctx.strokeStyle = fxColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(21, shoulderY + 5, 8.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Companion Pet (floats near back shoulder in local facing space)
  const pet = f.pet ?? 'none';
  if (!f.hitFlash && pet !== 'none' && f.action !== 'ko') {
    const px = -28;
    const py = shoulderY - 28 + Math.sin(timeSec * 4.2) * 5;
    ctx.save();
    ctx.translate(px, py);
    if (pet === 'repair_bot') {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#34D399';
      ctx.fillRect(2, -2, 4.5, 3);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(-3, 7);
      ctx.lineTo(0, 13 + Math.sin(timeSec * 14) * 2);
      ctx.lineTo(3, 7);
      ctx.closePath();
      ctx.fill();
    } else if (pet === 'cyber_raven') {
      const wing = Math.sin(timeSec * 9) * 5;
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-8, 1);
      ctx.lineTo(0, -4);
      ctx.lineTo(9, -1);
      ctx.lineTo(3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2, -1);
      ctx.lineTo(-10, -8 + wing);
      ctx.lineTo(2, -3);
      ctx.stroke();
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(4, -2, 2.5, 2);
    } else if (pet === 'spark_wisp') {
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#A7F3D0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 4.5, timeSec * 2.4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pet === 'mecha_drake') {
      const flap = Math.sin(timeSec * 8) * 5;
      ctx.fillStyle = '#B45309';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-9, 3);
      ctx.lineTo(-1, -4);
      ctx.lineTo(10, -2);
      ctx.lineTo(6, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Drake wings
      ctx.beginPath();
      ctx.moveTo(-2, -2);
      ctx.lineTo(-11, -11 + flap);
      ctx.lineTo(2, -4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#34D399';
      ctx.fillRect(5, -2, 3, 2);
    }
    ctx.restore();
  }

  ctx.restore();

  if (options.showTag && !f.isStealthOwner) {
    ctx.save();
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = options.tagText === 'YOU' ? '#F59E0B' : 'rgba(226, 232, 240, 0.72)';
    ctx.fillText(options.tagText ?? f.handle, f.x, f.y - 106);
    ctx.restore();
  }
}
