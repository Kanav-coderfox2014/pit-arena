import { ARMOR_DEFINITIONS, PREMADE_SKINS } from './constants';
import type {
  ArmorId,
  ArmorSkinId,
  AuraId,
  BackAccessoryId,
  CustomBackMotif,
  CustomEyeStyle,
  CustomFaceDetail,
  CustomFrontPattern,
  CustomSkinDesign,
  FaceAccessoryId,
  FighterGender,
  HairStyleId,
  HeadAccessoryId,
  PetId,
  PremadeSkinId,
  TacticalRelicId,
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
  activeRelic?: TacticalRelicId;
  relicRemaining?: number;
  isStealthOwner?: boolean;
  gender?: FighterGender;
  premadeSkin?: PremadeSkinId;
  customSkin?: CustomSkinDesign;
  customSkinEquipped?: boolean;
  viewFacing?: 'side' | 'front' | 'back';
  cyberTier: 0 | 1 | 2 | 3;
  scarsCount: number;
  isBoss: boolean;
  isOverlord: boolean;
  handle: string;
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

interface ResolvedSkinTheme {
  isCustom: boolean;
  isPremade: boolean;
  premadeId: PremadeSkinId;
  frontPrimary: string;
  frontSecondary: string;
  frontGlow: string;
  frontPattern: CustomFrontPattern;
  backMotif: CustomBackMotif;
  backPrimary: string;
  backTrim: string;
  headBase: string;
  eyeStyle: CustomEyeStyle;
  eyeColor: string;
  faceDetail: CustomFaceDetail;
}

function resolveSkinTheme(f: RenderableFighterPose): ResolvedSkinTheme | null {
  if (f.customSkinEquipped && f.customSkin) {
    const c = f.customSkin;
    return {
      isCustom: true,
      isPremade: false,
      premadeId: 'none',
      frontPrimary: c.frontPrimaryHex,
      frontSecondary: c.frontSecondaryHex,
      frontGlow: c.frontGlowHex,
      frontPattern: c.frontPattern,
      backMotif: c.backMotif,
      backPrimary: c.backPrimaryHex,
      backTrim: c.backTrimHex,
      headBase: c.headBaseHex,
      eyeStyle: c.eyeStyle,
      eyeColor: c.eyeColorHex,
      faceDetail: c.faceDetail,
    };
  }
  const pId = f.premadeSkin ?? 'none';
  if (pId !== 'none') {
    const def = PREMADE_SKINS.find((s) => s.id === pId);
    if (def) {
      return {
        isCustom: false,
        isPremade: true,
        premadeId: pId,
        frontPrimary: def.primaryHex,
        frontSecondary: def.secondaryHex,
        frontGlow: def.accentHex,
        frontPattern:
          pId === 'solar_paladin'
            ? 'chevron'
            : pId === 'crimson_oni'
            ? 'flames'
            : pId === 'cyber_kitsune'
            ? 'split'
            : pId === 'shadow_shinobi'
            ? 'stripe'
            : pId === 'astral_empress'
            ? 'grid'
            : 'chevron',
        backMotif:
          pId === 'royal_valkyrie'
            ? 'split_wings'
            : pId === 'shadow_shinobi'
            ? 'emblem_cape'
            : pId === 'astral_empress'
            ? 'halo_crest'
            : pId === 'solar_paladin'
            ? 'emblem_cape'
            : pId === 'cyber_kitsune'
            ? 'thruster_stripes'
            : 'none',
        backPrimary: def.primaryHex,
        backTrim: def.secondaryHex,
        headBase: def.primaryHex,
        eyeStyle:
          pId === 'cyber_kitsune'
            ? 'cat_eyes'
            : pId === 'royal_valkyrie'
            ? 'round_eyes'
            : pId === 'astral_empress'
            ? 'star_eyes'
            : pId === 'solar_paladin'
            ? 'visor_slit'
            : 'sharp_eyes',
        eyeColor: def.eyeHex,
        faceDetail:
          pId === 'cyber_kitsune'
            ? 'cyber_mark'
            : pId === 'crimson_oni'
            ? 'fangs'
            : pId === 'royal_valkyrie'
            ? 'blush'
            : pId === 'shadow_shinobi'
            ? 'scar'
            : 'smirk',
      };
    }
  }
  return null;
}

function drawTorsoPattern(
  ctx: CanvasRenderingContext2D,
  pattern: CustomFrontPattern,
  primary: string,
  secondary: string,
  glow: string,
  x0: number,
  y0: number,
  w: number,
  h: number
): void {
  ctx.fillStyle = primary;
  ctx.fillRect(x0, y0, w, h);

  if (pattern === 'stripe') {
    ctx.fillStyle = secondary;
    ctx.fillRect(x0 + w * 0.36, y0, w * 0.28, h);
    ctx.fillStyle = glow;
    ctx.fillRect(x0 + w * 0.45, y0, w * 0.1, h);
  } else if (pattern === 'chevron') {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x0 + 2, y0 + h * 0.22);
    ctx.lineTo(x0 + w * 0.5, y0 + h * 0.56);
    ctx.lineTo(x0 + w - 2, y0 + h * 0.22);
    ctx.stroke();
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x0 + w * 0.5, y0 + h * 0.34, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (pattern === 'grid') {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 1.2;
    for (let gx = x0 + 4; gx < x0 + w; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx, y0 + h);
      ctx.stroke();
    }
    for (let gy = y0 + 5; gy < y0 + h; gy += 6) {
      ctx.beginPath();
      ctx.moveTo(x0, gy);
      ctx.lineTo(x0 + w, gy);
      ctx.stroke();
    }
    ctx.fillStyle = glow;
    ctx.fillRect(x0 + w * 0.35, y0 + h * 0.28, w * 0.3, h * 0.18);
  } else if (pattern === 'split') {
    ctx.fillStyle = secondary;
    ctx.fillRect(x0 + w * 0.5, y0, w * 0.5, h);
    ctx.fillStyle = glow;
    ctx.fillRect(x0 + w * 0.46, y0, w * 0.08, h);
  } else if (pattern === 'flames') {
    ctx.fillStyle = secondary;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + h);
    ctx.lineTo(x0 + w * 0.2, y0 + h * 0.45);
    ctx.lineTo(x0 + w * 0.4, y0 + h * 0.72);
    ctx.lineTo(x0 + w * 0.55, y0 + h * 0.25);
    ctx.lineTo(x0 + w * 0.75, y0 + h * 0.65);
    ctx.lineTo(x0 + w, y0 + h * 0.4);
    ctx.lineTo(x0 + w, y0 + h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = glow;
    ctx.fillRect(x0 + w * 0.38, y0 + h * 0.18, w * 0.24, 3);
  }
}

function drawBackMotif(
  ctx: CanvasRenderingContext2D,
  motif: CustomBackMotif,
  primary: string,
  trim: string,
  shoulderY: number,
  view: 'side' | 'back',
  timeSec: number
): void {
  if (motif === 'none') return;
  const flutter = Math.sin(timeSec * 5) * 3;
  if (view === 'side') {
    if (motif === 'emblem_cape') {
      ctx.fillStyle = primary;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY + 1);
      ctx.lineTo(-28, shoulderY + 12);
      ctx.lineTo(-22, shoulderY + 42 + flutter * 0.4);
      ctx.lineTo(-4, shoulderY + 32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (motif === 'split_wings') {
      ctx.fillStyle = trim;
      ctx.strokeStyle = primary;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3, shoulderY + 5);
      ctx.lineTo(-34, shoulderY - 18 + flutter * 0.3);
      ctx.lineTo(-22, shoulderY + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-3, shoulderY + 12);
      ctx.lineTo(-28, shoulderY + 19);
      ctx.lineTo(-14, shoulderY + 23);
      ctx.closePath();
      ctx.fill();
    } else if (motif === 'thruster_stripes') {
      ctx.fillStyle = primary;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-13, shoulderY + 2, 10, 20);
      ctx.strokeRect(-13, shoulderY + 2, 10, 20);
      ctx.fillStyle = trim;
      ctx.fillRect(-11, shoulderY + 6, 6, 3);
      ctx.fillRect(-11, shoulderY + 13, 6, 3);
    } else if (motif === 'halo_crest') {
      ctx.strokeStyle = trim;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-11, shoulderY + 10, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(-11, shoulderY + 10, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  // Symmetric Rear View ('back')
  if (motif === 'emblem_cape') {
    ctx.fillStyle = primary;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, shoulderY + 1);
    ctx.lineTo(12, shoulderY + 1);
    ctx.lineTo(17, shoulderY + 42 + flutter * 0.3);
    ctx.lineTo(0, shoulderY + 36 + flutter * 0.2);
    ctx.lineTo(-17, shoulderY + 42 + flutter * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(0, shoulderY + 10);
    ctx.lineTo(5, shoulderY + 18);
    ctx.lineTo(0, shoulderY + 26);
    ctx.lineTo(-5, shoulderY + 18);
    ctx.closePath();
    ctx.fill();
  } else if (motif === 'split_wings') {
    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = primary;
      ctx.strokeStyle = trim;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(dir * 5, shoulderY + 6);
      ctx.lineTo(dir * 32, shoulderY - 12 + flutter * 0.3);
      ctx.lineTo(dir * 25, shoulderY + 14);
      ctx.lineTo(dir * 7, shoulderY + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (motif === 'thruster_stripes') {
    ctx.fillStyle = primary;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-10, shoulderY + 4, 8, 20);
    ctx.strokeRect(-10, shoulderY + 4, 8, 20);
    ctx.fillRect(2, shoulderY + 4, 8, 20);
    ctx.strokeRect(2, shoulderY + 4, 8, 20);
    ctx.fillStyle = trim;
    ctx.fillRect(-8, shoulderY + 24, 4, 7 + Math.abs(flutter * 0.4));
    ctx.fillRect(4, shoulderY + 24, 4, 7 + Math.abs(flutter * 0.4));
  } else if (motif === 'halo_crest') {
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, shoulderY + 12, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(0, shoulderY + 12, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCustomEyesAndFaceFront(
  ctx: CanvasRenderingContext2D,
  eyeStyle: CustomEyeStyle,
  eyeColor: string,
  faceDetail: CustomFaceDetail,
  isGirl: boolean,
  headCenterY: number
): void {
  // Eyes
  if (eyeStyle === 'visor_slit') {
    ctx.fillStyle = eyeColor;
    ctx.fillRect(-8, headCenterY - 2.5, 16, 4);
  } else if (eyeStyle === 'sharp_eyes') {
    ctx.fillStyle = eyeColor;
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(dir * 2.5, headCenterY - 0.5);
      ctx.lineTo(dir * 7.5, headCenterY - 3);
      ctx.lineTo(dir * 6.5, headCenterY + 1.2);
      ctx.closePath();
      ctx.fill();
      if (isGirl) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(dir * 6.5, headCenterY - 2.5);
        ctx.lineTo(dir * 9, headCenterY - 4);
        ctx.stroke();
      }
    }
  } else if (eyeStyle === 'round_eyes') {
    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(dir * 4.5, headCenterY - 0.8, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.arc(dir * 4.5, headCenterY - 0.8, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(dir * 4.5 - 0.8, headCenterY - 2, 1.1, 1.1);
    }
  } else if (eyeStyle === 'cat_eyes') {
    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = eyeColor;
      ctx.beginPath();
      ctx.ellipse(dir * 4.8, headCenterY - 0.6, 2.8, 2, dir * -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(dir * 4.8 - 0.5, headCenterY - 2.3, 1, 3.4);
    }
  } else if (eyeStyle === 'cyber_goggles') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-8.5, headCenterY - 4, 17, 6);
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.arc(-4.2, headCenterY - 1, 2.2, 0, Math.PI * 2);
    ctx.arc(4.2, headCenterY - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (eyeStyle === 'star_eyes') {
    ctx.fillStyle = eyeColor;
    for (const dir of [-1, 1] as const) {
      const cx = dir * 4.6;
      const cy = headCenterY - 0.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 3.2);
      ctx.lineTo(cx + 1.2, cy - 0.8);
      ctx.lineTo(cx + 3.2, cy);
      ctx.lineTo(cx + 1.2, cy + 0.8);
      ctx.lineTo(cx, cy + 3.2);
      ctx.lineTo(cx - 1.2, cy + 0.8);
      ctx.lineTo(cx - 3.2, cy);
      ctx.lineTo(cx - 1.2, cy - 0.8);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Face detail
  if (faceDetail === 'smirk') {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.5, headCenterY + 5);
    ctx.quadraticCurveTo(1.5, headCenterY + 6.5, 4, headCenterY + 3.8);
    ctx.stroke();
  } else if (faceDetail === 'fangs') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-4, headCenterY + 4.4, 8, 2.6);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-3, headCenterY + 4.4, 1.6, 2);
    ctx.fillRect(1.4, headCenterY + 4.4, 1.6, 2);
  } else if (faceDetail === 'blush') {
    ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-6.5, headCenterY + 3.2, 2.4, 1.3, 0, 0, Math.PI * 2);
    ctx.ellipse(6.5, headCenterY + 3.2, 2.4, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, headCenterY + 4.5, 2.2, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (faceDetail === 'scar') {
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(2.5, headCenterY - 5.5);
    ctx.lineTo(6.2, headCenterY + 4.5);
    ctx.stroke();
  } else if (faceDetail === 'cyber_mark') {
    ctx.fillStyle = eyeColor;
    ctx.fillRect(-8, headCenterY + 2.5, 3, 1.3);
    ctx.fillRect(5, headCenterY + 2.5, 3, 1.3);
    ctx.fillRect(-6.8, headCenterY + 4.6, 2, 1.2);
    ctx.fillRect(4.8, headCenterY + 4.6, 2, 1.2);
  }
}

function drawPremadeHeadCrest(
  ctx: CanvasRenderingContext2D,
  premadeId: PremadeSkinId,
  accentHex: string,
  shoulderY: number,
  view: 'side' | 'front' | 'back'
): void {
  if (premadeId === 'cyber_kitsune') {
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.6;
    if (view === 'side') {
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY - 24);
      ctx.lineTo(-6, shoulderY - 37);
      ctx.lineTo(4, shoulderY - 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4, shoulderY - 24);
      ctx.lineTo(8, shoulderY - 36);
      ctx.lineTo(11, shoulderY - 23);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      for (const dir of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(dir * 4, shoulderY - 24);
        ctx.lineTo(dir * 10, shoulderY - 37);
        ctx.lineTo(dir * 11, shoulderY - 22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (premadeId === 'royal_valkyrie') {
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#60A5FA';
    ctx.lineWidth = 1.4;
    if (view === 'side') {
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY - 21);
      ctx.lineTo(-14, shoulderY - 35);
      ctx.lineTo(-4, shoulderY - 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      for (const dir of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(dir * 9, shoulderY - 19);
        ctx.lineTo(dir * 17, shoulderY - 33);
        ctx.lineTo(dir * 11, shoulderY - 25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (premadeId === 'shadow_shinobi') {
    ctx.fillStyle = '#DC2626';
    const xOff = view === 'side' ? 3 : 0;
    ctx.fillRect(xOff - 10, shoulderY - 22, 20, 4);
    if (view !== 'front') {
      ctx.beginPath();
      ctx.moveTo(xOff - 10, shoulderY - 20);
      ctx.lineTo(xOff - 21, shoulderY - 14);
      ctx.lineTo(xOff - 16, shoulderY - 24);
      ctx.closePath();
      ctx.fill();
    }
  } else if (premadeId === 'crimson_oni') {
    ctx.strokeStyle = '#FBBF24';
    ctx.fillStyle = '#EF4444';
    ctx.lineWidth = 2.5;
    if (view === 'side') {
      ctx.beginPath();
      ctx.moveTo(5, shoulderY - 24);
      ctx.quadraticCurveTo(14, shoulderY - 34, 11, shoulderY - 39);
      ctx.stroke();
    } else {
      for (const dir of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(dir * 6, shoulderY - 23);
        ctx.quadraticCurveTo(dir * 13, shoulderY - 32, dir * 10, shoulderY - 38);
        ctx.stroke();
      }
    }
  } else if (premadeId === 'astral_empress') {
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.2;
    const cx = view === 'side' ? 3 : 0;
    ctx.beginPath();
    ctx.ellipse(cx, shoulderY - 31, 12, 3.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(cx, shoulderY - 31, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOrthographicFighter(
  ctx: CanvasRenderingContext2D,
  f: RenderableFighterPose,
  view: 'front' | 'back',
  timeSec: number
): void {
  const isGirl = f.gender === 'girl';
  const skinTheme = resolveSkinTheme(f);
  const armorId = f.armorId ?? 'none';
  const hasIntactArmor = armorId !== 'none' && !f.armorBroken;
  const armorDef = ARMOR_DEFINITIONS[armorId] ?? ARMOR_DEFINITIONS.none;

  const bodyColor = skinTheme ? skinTheme.frontPrimary : f.chassisColor || '#E2E8F0';
  const accent = skinTheme ? skinTheme.frontGlow : f.accentHex;
  const hipY = -36;
  const shoulderY = -66;
  const shoulderHalf = isGirl ? 9.5 : 12.2;
  const waistHalf = isGirl ? 5.2 : 9.4;
  const hipHalf = isGirl ? 9.6 : 9.2;

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(f.scaleX, f.scaleY);

  // Back motif or back gear visible in back view (or behind shoulders in front view)
  if (view === 'back' && skinTheme && skinTheme.backMotif !== 'none') {
    drawBackMotif(
      ctx,
      skinTheme.backMotif,
      skinTheme.backPrimary,
      skinTheme.backTrim,
      shoulderY,
      'back',
      timeSec
    );
  } else if (f.backGear === 'jet_wings' || f.backGear === 'seraph_wings' || f.backGear === 'phoenix_plumes') {
    for (const dir of [-1, 1] as const) {
      ctx.fillStyle =
        f.backGear === 'phoenix_plumes'
          ? '#FB923CCC'
          : f.backGear === 'seraph_wings'
          ? `${accent}CC`
          : '#1E293B';
      ctx.strokeStyle = f.backGear === 'phoenix_plumes' ? '#FDE047' : accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dir * 6, shoulderY + 6);
      ctx.lineTo(dir * 28, shoulderY - 12);
      ctx.lineTo(dir * 21, shoulderY + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (f.backGear === 'shadow_scythes') {
    for (const dir of [-1, 1] as const) {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(dir * -8, shoulderY + 28);
      ctx.lineTo(dir * 20, shoulderY - 18);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(dir * 20, shoulderY - 18);
      ctx.quadraticCurveTo(dir * 30, shoulderY - 8, dir * 24, shoulderY + 2);
      ctx.stroke();
    }
  } else if (f.backGear === 'volt_pack') {
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-10, shoulderY + 3, 20, 18);
    ctx.strokeRect(-10, shoulderY + 3, 20, 18);
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.arc(-6, shoulderY + 2, 3, 0, Math.PI * 2);
    ctx.arc(6, shoulderY + 2, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (f.backGear === 'tattered_scarf' || f.backGear === 'phantom_cloak_cape') {
    ctx.fillStyle = f.backGear === 'phantom_cloak_cape' ? '#0F172A' : `${accent}AA`;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-11, shoulderY + 2);
    ctx.lineTo(11, shoulderY + 2);
    ctx.lineTo(14, shoulderY + 35);
    ctx.lineTo(-14, shoulderY + 35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Legs
  ctx.lineCap = 'round';
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = isGirl ? 6 : 7;
  for (const dir of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(dir * 5.2, hipY);
    ctx.lineTo(dir * 6.5, -2);
    ctx.stroke();
    if (hasIntactArmor) {
      ctx.strokeStyle = armorDef.primaryHex;
      ctx.lineWidth = isGirl ? 7.5 : 8.5;
      ctx.beginPath();
      ctx.moveTo(dir * 6, -18);
      ctx.lineTo(dir * 6.5, -3);
      ctx.stroke();
      ctx.strokeStyle = bodyColor;
      ctx.lineWidth = isGirl ? 6 : 7;
    }
  }

  // Arms
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = isGirl ? 5.2 : 6.4;
  for (const dir of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(dir * shoulderHalf, shoulderY + 3);
    ctx.lineTo(dir * (shoulderHalf + 5.5), shoulderY + 17);
    ctx.lineTo(dir * (shoulderHalf + 4), shoulderY + 29);
    ctx.stroke();
  }

  // Torso Silhouette (Boy vs Girl distinct waist & shoulder contour)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-shoulderHalf, shoulderY);
  ctx.lineTo(shoulderHalf, shoulderY);
  ctx.lineTo(waistHalf, shoulderY + 18);
  ctx.lineTo(hipHalf, hipY);
  ctx.lineTo(-hipHalf, hipY);
  ctx.lineTo(-waistHalf, shoulderY + 18);
  ctx.closePath();
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.clip();

  if (skinTheme) {
    if (view === 'front') {
      drawTorsoPattern(
        ctx,
        skinTheme.frontPattern,
        skinTheme.frontPrimary,
        skinTheme.frontSecondary,
        skinTheme.frontGlow,
        -shoulderHalf,
        shoulderY,
        shoulderHalf * 2,
        hipY - shoulderY
      );
    } else {
      drawTorsoPattern(
        ctx,
        'stripe',
        skinTheme.backPrimary,
        skinTheme.backTrim,
        skinTheme.frontGlow,
        -shoulderHalf,
        shoulderY,
        shoulderHalf * 2,
        hipY - shoulderY
      );
    }
  } else if (hasIntactArmor) {
    ctx.fillStyle = armorDef.primaryHex;
    ctx.fillRect(-shoulderHalf, shoulderY, shoulderHalf * 2, hipY - shoulderY);

    // Spray-paint skin overlay in orthographic Front/Back view
    const orthoSkin = f.armorSkin ?? 'none';
    if (orthoSkin !== 'none') {
      ctx.fillStyle =
        orthoSkin === 'neon_splatter'
          ? '#06B6D4'
          : orthoSkin === 'hazard_tag'
          ? '#F59E0B'
          : orthoSkin === 'cyber_camo'
          ? '#10B981'
          : orthoSkin === 'molten_graffiti'
          ? '#FB923C'
          : orthoSkin === 'chromatic_stencil'
          ? '#A855F7'
          : orthoSkin === 'emerald_dragon'
          ? '#059669'
          : orthoSkin === 'blood_katakana'
          ? '#DC2626'
          : orthoSkin === 'quantum_grid'
          ? '#38BDF8'
          : '#7C3AED';
      ctx.fillRect(-shoulderHalf, shoulderY + 5, shoulderHalf * 2, 7);
      if (orthoSkin === 'neon_splatter') {
        ctx.fillStyle = '#EC4899';
        ctx.beginPath();
        ctx.arc(3, shoulderY + 14, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (isGirl) {
      // Sculpted V-collar neckline, fitted chestplate seam, waist corset belt & flared tasset trim
      if (view === 'front') {
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.moveTo(-4.8, shoulderY - 0.5);
        ctx.lineTo(0, shoulderY + 5.5);
        ctx.lineTo(4.8, shoulderY - 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = armorDef.trimHex;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-shoulderHalf + 1.5, shoulderY + 6);
      ctx.lineTo(0, shoulderY + 11.5);
      ctx.lineTo(shoulderHalf - 1.5, shoulderY + 6);
      ctx.stroke();

      // Cinched waist belt + hip tasset hem
      ctx.fillStyle = armorDef.trimHex;
      ctx.fillRect(-waistHalf - 0.5, shoulderY + 16, (waistHalf + 0.5) * 2, 3.2);
      ctx.fillRect(-hipHalf, hipY - 3, hipHalf * 2, 2.5);

      if (
        armorId === 'sovereign_gold' ||
        armorId === 'titanium_aegis' ||
        armorId === 'paladin_aegis' ||
        armorId === 'void_celestial' ||
        armorId === 'eternity_aegis'
      ) {
        ctx.beginPath();
        ctx.moveTo(0, shoulderY + 8);
        ctx.lineTo(3.2, shoulderY + 12.5);
        ctx.lineTo(0, shoulderY + 17);
        ctx.lineTo(-3.2, shoulderY + 12.5);
        ctx.closePath();
        ctx.fill();
      } else if (armorId === 'plasma_drake') {
        ctx.fillRect(-waistHalf, shoulderY + 10, waistHalf * 2, 2.5);
      }
    } else {
      ctx.fillStyle = armorDef.trimHex;
      ctx.fillRect(-waistHalf + 1, shoulderY + 8, (waistHalf - 1) * 2, 4);
      if (armorId === 'eternity_aegis' || armorId === 'paladin_aegis' || armorId === 'void_celestial') {
        ctx.beginPath();
        ctx.moveTo(0, shoulderY + 5);
        ctx.lineTo(4, shoulderY + 11);
        ctx.lineTo(0, shoulderY + 17);
        ctx.lineTo(-4, shoulderY + 11);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(isGirl ? -3 : -4, shoulderY + 7, isGirl ? 6 : 8, isGirl ? 8 : 9);
  }
  ctx.restore();

  // Torso outline & Shoulder Pauldrons
  ctx.strokeStyle = skinTheme
    ? view === 'back'
      ? skinTheme.backTrim
      : skinTheme.frontSecondary
    : hasIntactArmor
    ? armorDef.trimHex
    : accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-shoulderHalf, shoulderY);
  ctx.lineTo(shoulderHalf, shoulderY);
  ctx.lineTo(waistHalf, shoulderY + 18);
  ctx.lineTo(hipHalf, hipY);
  ctx.lineTo(-hipHalf, hipY);
  ctx.lineTo(-waistHalf, shoulderY + 18);
  ctx.closePath();
  ctx.stroke();

  if (hasIntactArmor || skinTheme) {
    const pauldronFill = skinTheme ? skinTheme.frontSecondary : armorDef.primaryHex;
    const pauldronStroke = skinTheme ? skinTheme.frontGlow : armorDef.trimHex;
    ctx.fillStyle = pauldronFill;
    ctx.strokeStyle = pauldronStroke;
    ctx.lineWidth = 1.6;
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      if (isGirl) {
        // Sleek sculpted angled shoulder wing instead of round bulky block
        ctx.moveTo(dir * (shoulderHalf - 2.5), shoulderY - 1);
        ctx.lineTo(dir * (shoulderHalf + 5.5), shoulderY - 2);
        ctx.lineTo(dir * (shoulderHalf + 4.5), shoulderY + 5);
        ctx.lineTo(dir * (shoulderHalf - 1.5), shoulderY + 6.5);
        ctx.closePath();
      } else {
        ctx.arc(dir * (shoulderHalf + 1), shoulderY + 3, 5.4, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();
    }
  }

  // Head
  const headCenterY = shoulderY - 15;
  ctx.fillStyle = skinTheme ? skinTheme.headBase : bodyColor;
  ctx.beginPath();
  ctx.arc(0, headCenterY, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (view === 'front') {
    if (skinTheme) {
      drawCustomEyesAndFaceFront(
        ctx,
        skinTheme.eyeStyle,
        skinTheme.eyeColor,
        skinTheme.faceDetail,
        isGirl,
        headCenterY
      );
    } else {
      // Standard front visor eyes (distinct subtle contour for girl vs boy)
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-8, headCenterY - 4, 16, 6);
      ctx.fillStyle = accent;
      if (isGirl) {
        ctx.beginPath();
        ctx.moveTo(-7, headCenterY - 1);
        ctx.lineTo(-2, headCenterY - 2.5);
        ctx.lineTo(2, headCenterY - 2.5);
        ctx.lineTo(7, headCenterY - 1);
        ctx.lineTo(5.5, headCenterY + 1);
        ctx.lineTo(-5.5, headCenterY + 1);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-6.5, headCenterY - 2.2, 13, 3.2);
      }
    }
  } else {
    // Back of helmet / crown seam
    ctx.strokeStyle = skinTheme ? skinTheme.backTrim : accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, headCenterY, 8, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  }

  // Symmetric Hair for Front/Back portraits
  const hairStyle = f.hairStyle ?? 'none';
  if (hairStyle !== 'none') {
    ctx.fillStyle =
      hairStyle === 'flame_mane'
        ? '#FB923C'
        : hairStyle === 'oni_long_mane'
        ? '#DC2626'
        : hairStyle === 'valkyrie_plume'
        ? '#F8FAFC'
        : accent;
    if (hairStyle === 'twin_braids' || hairStyle === 'orbital_locks') {
      for (const dir of [-1, 1] as const) {
        ctx.fillRect(dir * 9 - 2, headCenterY - 2, 4, 17);
      }
    } else if (hairStyle === 'apex_spikes' || hairStyle === 'flame_mane') {
      ctx.beginPath();
      ctx.moveTo(-10, headCenterY - 7);
      ctx.lineTo(-7, headCenterY - 18);
      ctx.lineTo(0, headCenterY - 13);
      ctx.lineTo(7, headCenterY - 18);
      ctx.lineTo(10, headCenterY - 7);
      ctx.closePath();
      ctx.fill();
    } else if (hairStyle === 'samurai_topknot') {
      ctx.beginPath();
      ctx.arc(0, headCenterY - 13, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, headCenterY - 9, 8, Math.PI, 0);
      ctx.fill();
    }
  }

  // Face gear in front view
  const faceGear = f.faceGear ?? 'none';
  if (view === 'front' && faceGear !== 'none') {
    if (faceGear === 'tactical_shades' || faceGear === 'cyber_cyclops') {
      ctx.fillStyle = faceGear === 'tactical_shades' ? '#0EA5E9' : '#10B981';
      ctx.fillRect(-8, headCenterY - 3.5, 16, 4.2);
    } else if (faceGear === 'oni_half_mask' || faceGear === 'fang_respirator' || faceGear === 'skull_jaw') {
      ctx.fillStyle = faceGear === 'oni_half_mask' ? '#991B1B' : faceGear === 'skull_jaw' ? '#E2E8F0' : '#1E293B';
      ctx.fillRect(-7, headCenterY + 2, 14, 7);
    }
  }

  // Premade skin crest / ears / tiara
  if (skinTheme && skinTheme.isPremade) {
    drawPremadeHeadCrest(ctx, skinTheme.premadeId, accent, shoulderY, view);
  }

  // Headgear crest
  if (f.headgear === 'spire_crown') {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-8, headCenterY - 10);
    ctx.lineTo(-4, headCenterY - 20);
    ctx.lineTo(0, headCenterY - 13);
    ctx.lineTo(4, headCenterY - 20);
    ctx.lineTo(8, headCenterY - 10);
    ctx.closePath();
    ctx.fill();
  } else if (f.headgear === 'horned_helm') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.8;
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(dir * 6, headCenterY - 9);
      ctx.quadraticCurveTo(dir * 14, headCenterY - 18, dir * 10, headCenterY - 23);
      ctx.stroke();
    }
  } else if (f.headgear === 'halo_ring') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, headCenterY - 17, 12, 3.2, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (f.headgear === 'cyber_ears') {
    for (const dir of [-1, 1] as const) {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dir * 4, headCenterY - 9);
      ctx.lineTo(dir * 11, headCenterY - 22);
      ctx.lineTo(dir * 11, headCenterY - 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (f.headgear === 'oni_visor_crest') {
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(dir * 4, headCenterY - 8);
      ctx.quadraticCurveTo(dir * 13, headCenterY - 16, dir * 15, headCenterY - 23);
      ctx.stroke();
    }
  } else if (f.headgear === 'astral_antlers') {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.2;
    for (const dir of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(dir * 4, headCenterY - 9);
      ctx.lineTo(dir * 12, headCenterY - 21);
      ctx.lineTo(dir * 16, headCenterY - 28);
      ctx.moveTo(dir * 9, headCenterY - 17);
      ctx.lineTo(dir * 6, headCenterY - 25);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawArticulatedFighter(
  ctx: CanvasRenderingContext2D,
  f: RenderableFighterPose,
  options: { showShadow?: boolean; showTag?: boolean; tagText?: string; timeSec?: number } = {}
): void {
  const timeSec = options.timeSec ?? 0;

  if (f.viewFacing === 'front' || f.viewFacing === 'back') {
    drawOrthographicFighter(ctx, f, f.viewFacing, timeSec);
    return;
  }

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

  // Motion Afterimages for explosive dash, kick, or high velocity bursts
  if (
    !f.isStealthOwner &&
    !f.hitFlash &&
    f.action !== 'ko' &&
    (f.action === 'dash' || f.action === 'kick' || Math.abs(f.vx) > 350)
  ) {
    const ghostColor = f.accentHex || f.chassisColor || '#F59E0B';
    const isGirlGhost = f.gender === 'girl';
    const trailDx = clampVal(-f.vx * 0.038, -28, 28);
    const trailDy = clampVal(-f.vy * 0.02, -12, 12);
    for (let g = 1; g <= 2; g++) {
      ctx.save();
      ctx.translate(trailDx * g, trailDy * g);
      ctx.globalAlpha = g === 1 ? 0.24 : 0.12;
      ctx.fillStyle = ghostColor;
      ctx.beginPath();
      ctx.arc(0, -81, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      if (isGirlGhost) {
        ctx.moveTo(-7, -66);
        ctx.lineTo(8, -66);
        ctx.lineTo(5, -48);
        ctx.lineTo(7, -34);
        ctx.lineTo(-6, -34);
      } else {
        ctx.moveTo(-9, -66);
        ctx.lineTo(10, -66);
        ctx.lineTo(8, -34);
        ctx.lineTo(-8, -34);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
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
    } else if (f.aura === 'emerald_orbit') {
      ctx.translate(0, -48);
      for (let i = 0; i < 4; i++) {
        const a = timeSec * 3.1 + i * (Math.PI / 2);
        const ox = Math.cos(a) * 32;
        const oy = Math.sin(a) * 16;
        ctx.fillStyle = i % 2 === 0 ? '#34D399' : '#A7F3D0';
        ctx.beginPath();
        ctx.moveTo(ox, oy - 5);
        ctx.lineTo(ox + 4, oy);
        ctx.lineTo(ox, oy + 5);
        ctx.lineTo(ox - 4, oy);
        ctx.closePath();
        ctx.fill();
      }
    } else if (f.aura === 'crimson_flames') {
      for (let i = 0; i < 6; i++) {
        const ph = (timeSec * 1.9 + i * 0.17) % 1;
        const fx = Math.sin(i * 1.9 + timeSec * 4) * 19;
        const fy = -8 - ph * 84;
        ctx.globalAlpha = (1 - ph) * 0.85;
        ctx.fillStyle = i % 2 === 0 ? '#F43F5E' : '#FB923C';
        ctx.beginPath();
        ctx.moveTo(fx, fy - 7);
        ctx.lineTo(fx + 4, fy + 2);
        ctx.lineTo(fx - 4, fy + 2);
        ctx.closePath();
        ctx.fill();
      }
    } else if (f.aura === 'starlight_field') {
      ctx.translate(0, -50);
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 38, 18, timeSec * 1.4, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = timeSec * 2.2 + (i * Math.PI) / 3;
        const sx = Math.cos(a) * 36;
        const sy = Math.sin(a) * 28;
        ctx.fillStyle = i % 2 === 0 ? '#FDE047' : '#C084FC';
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      }
    }
    ctx.restore();
  }

  // Active Tactical Relic Combat Aura / Barrier
  if (
    f.activeRelic &&
    f.activeRelic !== 'none' &&
    f.activeRelic !== 'cloak' &&
    (f.relicRemaining ?? 0) > 0 &&
    f.action !== 'ko'
  ) {
    ctx.save();
    ctx.translate(0, -48);
    if (f.activeRelic === 'aegis_barrier') {
      const pulse = 0.78 + Math.sin(timeSec * 10) * 0.22;
      ctx.strokeStyle = `rgba(56, 189, 248, ${pulse})`;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 38, timeSec * 2.5, timeSec * 2.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (f.activeRelic === 'hyper_overdrive') {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) {
        const ang = timeSec * 8 + i * (Math.PI / 2);
        ctx.beginPath();
        ctx.arc(0, 0, 32 + (i % 2) * 5, ang, ang + 0.9);
        ctx.stroke();
      }
    } else if (f.activeRelic === 'vamp_core') {
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 16, timeSec * 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 16, -timeSec * 3.2, 0, Math.PI * 2);
      ctx.stroke();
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

  const isGirl = f.gender === 'girl';
  const skinTheme = resolveSkinTheme(f);
  const bodyColor = f.hitFlash
    ? '#FFFFFF'
    : f.action === 'stunned'
    ? '#94A3B8'
    : skinTheme
    ? skinTheme.frontPrimary
    : f.chassisColor || '#E2E8F0';
  const accent = f.hitFlash ? '#FFFFFF' : skinTheme ? skinTheme.frontGlow : f.accentHex;
  const airTilt = !f.grounded && f.action === 'idle' ? clampVal(f.vy * 0.00024, -0.14, 0.14) : 0;
  const stunRecoil = f.action === 'stunned' ? -0.18 + Math.sin(timeSec * 32) * 0.08 : 0;
  const strikeLean =
    f.action === 'strike'
      ? f.actionProgress < 0.3
        ? -0.1
        : Math.sin(clampVal((f.actionProgress - 0.3) / 0.7, 0, 1) * Math.PI) * 0.16
      : 0;
  const lean = clampVal(f.vx * 0.00072 + airTilt + stunRecoil + strikeLean, -0.28, 0.28);

  ctx.rotate(lean);

  const stride = f.grounded ? Math.sin(f.walkCycle) * 0.55 : clampVal(-f.vy * 0.0009, -0.45, 0.45);
  const isStriking = f.action === 'strike';
  const isKicking = f.action === 'kick';
  const isParry = f.action === 'parry';
  const idleBob =
    f.grounded && f.action === 'idle' && Math.abs(f.vx) < 25
      ? Math.sin(timeSec * 4.2) * 1.8
      : 0;
  const hipY = -36 + idleBob * 0.35;
  const shoulderY = -66 + idleBob;

  // Custom / Premade Skin Back Motif (rendered behind torso in side combat view)
  if (!f.hitFlash && skinTheme && skinTheme.backMotif !== 'none') {
    drawBackMotif(
      ctx,
      skinTheme.backMotif,
      skinTheme.backPrimary,
      skinTheme.backTrim,
      shoulderY,
      'side',
      timeSec
    );
  }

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
    } else if (f.backGear === 'volt_pack') {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-15, shoulderY + 2, 12, 22);
      ctx.strokeRect(-15, shoulderY + 2, 12, 22);
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(-11, shoulderY - 2, 3.5, 0, Math.PI * 2);
      ctx.arc(-5, shoulderY + 27, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-11, shoulderY - 6);
      ctx.lineTo(-19 + flutter * 0.3, shoulderY - 14);
      ctx.stroke();
    } else if (f.backGear === 'shadow_scythes') {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-18, shoulderY - 22);
      ctx.lineTo(10, shoulderY + 26);
      ctx.moveTo(-22, shoulderY + 20);
      ctx.lineTo(12, shoulderY - 18);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-18, shoulderY - 22);
      ctx.quadraticCurveTo(-34, shoulderY - 14, -27, shoulderY - 2);
      ctx.moveTo(12, shoulderY - 18);
      ctx.quadraticCurveTo(22, shoulderY - 8, 18, shoulderY + 2);
      ctx.stroke();
    } else if (f.backGear === 'phoenix_plumes') {
      const flap = Math.sin(timeSec * 5.2) * 4.5;
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#FB923CD9' : '#FDE047D9';
        ctx.beginPath();
        ctx.moveTo(-3, shoulderY + 6 + i * 3);
        ctx.lineTo(-44 + i * 4, shoulderY - 28 + i * 12 + flap * (1 - i * 0.14));
        ctx.lineTo(-24 + i * 3, shoulderY - 7 + i * 11);
        ctx.closePath();
        ctx.fill();
      }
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
    } else if (f.backGear === 'rail_cannon_pack') {
      // Twin electromagnetic railgun barrels mounted behind shoulders
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-16, shoulderY - 2, 12, 22);
      ctx.strokeRect(-16, shoulderY - 2, 12, 22);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-26, shoulderY - 12, 22, 5);
      ctx.fillRect(-24, shoulderY - 3, 20, 5);
      ctx.fillStyle = '#22D3EE';
      ctx.fillRect(-28, shoulderY - 11, 5, 3);
      ctx.fillRect(-26, shoulderY - 2, 5, 3);
    } else if (f.backGear === 'halo_thruster_wheel') {
      ctx.save();
      ctx.translate(-14, shoulderY + 10);
      ctx.rotate(timeSec * 1.8);
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.fillStyle = i % 2 === 0 ? '#FDE047' : accent;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 21, Math.sin(a) * 21, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (f.backGear === 'phantom_cloak_cape') {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY + 1);
      ctx.lineTo(-34 + dragX * 0.7, shoulderY + 12 + flutter * 0.4);
      ctx.lineTo(-28 + dragX * 0.9, shoulderY + 46 + flutter * 0.6);
      ctx.lineTo(-16 + dragX * 0.5, shoulderY + 39);
      ctx.lineTo(-8, shoulderY + 45 + flutter * 0.3);
      ctx.lineTo(-3, shoulderY + 28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (f.backGear === 'crimson_blade_fan') {
      for (let i = 0; i < 6; i++) {
        const ang = -2.6 + i * 0.42 + Math.sin(timeSec * 3 + i) * 0.04;
        const r = 34;
        const bx = -4 + Math.cos(ang) * r;
        const by = shoulderY + 10 + Math.sin(ang) * r;
        ctx.fillStyle = i % 2 === 0 ? '#F43F5E' : '#FDA4AF';
        ctx.beginPath();
        ctx.moveTo(-4 + Math.cos(ang) * 14, shoulderY + 10 + Math.sin(ang) * 14);
        ctx.lineTo(bx, by);
        ctx.lineTo(-4 + Math.cos(ang + 0.14) * 18, shoulderY + 10 + Math.sin(ang + 0.14) * 18);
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
    // Windup knee-tuck (0..0.3) -> explosive snap extension (0.3..0.85) -> retract
    const p = clampVal(f.actionProgress, 0, 1);
    const kickExt =
      p < 0.28
        ? -(p / 0.28) * 0.22
        : Math.sin(clampVal((p - 0.25) / 0.75, 0, 1) * Math.PI);
    const kneeX = 20 + kickExt * 24;
    const kneeY = hipY - 11 - kickExt * 14;
    const footX = 30 + kickExt * 44;
    const footY = hipY - 12 - kickExt * 27;
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();

    if (hasIntactArmor && !f.hitFlash) {
      ctx.strokeStyle = armorDef.primaryHex;
      ctx.lineWidth = isGirl ? 8 : 10;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX - 3, footY + 1);
      ctx.stroke();
      ctx.strokeStyle = armorDef.trimHex;
      ctx.lineWidth = isGirl ? 1.8 : 2;
      ctx.beginPath();
      ctx.moveTo(kneeX, kneeY);
      ctx.lineTo(footX - 3, footY + 1);
      ctx.stroke();
    }

    // Glowing kinetic kick slash arc during snap phase
    if (!f.hitFlash && kickExt > 0.35) {
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = clampVal(kickExt, 0.2, 0.9);
      ctx.beginPath();
      ctx.arc(footX - 16, footY + 10, 26 + kickExt * 10, -1.05, 0.55);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    const kneeX = 8 + stride * 18;
    const footX = 10 + stride * 24;
    ctx.lineTo(kneeX, -18);
    ctx.lineTo(footX, -2);
    ctx.stroke();

    if (hasIntactArmor && !f.hitFlash) {
      ctx.strokeStyle = armorDef.primaryHex;
      ctx.lineWidth = isGirl ? 7.8 : 9.5;
      ctx.beginPath();
      ctx.moveTo(kneeX, -18);
      ctx.lineTo(footX, -4);
      ctx.stroke();
      ctx.strokeStyle = armorDef.trimHex;
      ctx.lineWidth = isGirl ? 1.8 : 2;
      ctx.beginPath();
      ctx.moveTo(kneeX + 2, -17);
      ctx.lineTo(footX + 2, -5);
      ctx.stroke();
      if (isGirl) {
        // Tapered diamond knee guard on Girl greaves
        ctx.fillStyle = armorDef.trimHex;
        ctx.beginPath();
        ctx.moveTo(kneeX + 1, -21);
        ctx.lineTo(kneeX + 4.5, -18);
        ctx.lineTo(kneeX + 1, -15);
        ctx.lineTo(kneeX - 2.5, -18);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Torso Chassis (Boy broad blocky vs Girl tapered hourglass silhouette)
  if (isGirl) {
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.moveTo(-6.5, shoulderY);
    ctx.lineTo(8.5, shoulderY);
    ctx.lineTo(5, shoulderY + 17);
    ctx.lineTo(7, hipY);
    ctx.lineTo(-5.5, hipY);
    ctx.lineTo(-3.5, shoulderY + 17);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = bodyColor;
    ctx.lineWidth = 11.5;
    ctx.beginPath();
    ctx.moveTo(0, hipY);
    ctx.lineTo(2, shoulderY);
    ctx.stroke();
  }

  // Core Reactor / Chest Plate Accent or Active Skin Front Design
  if (skinTheme && !f.hitFlash) {
    ctx.save();
    ctx.beginPath();
    if (isGirl) {
      ctx.moveTo(-7, shoulderY + 1);
      ctx.lineTo(9, shoulderY + 1);
      ctx.lineTo(5.5, shoulderY + 17);
      ctx.lineTo(7.5, hipY - 1);
      ctx.lineTo(-6, hipY - 1);
      ctx.lineTo(-4, shoulderY + 17);
    } else {
      ctx.moveTo(-8, shoulderY + 1);
      ctx.lineTo(10, shoulderY + 1);
      ctx.lineTo(8, hipY - 1);
      ctx.lineTo(-6, hipY - 1);
    }
    ctx.closePath();
    ctx.clip();
    drawTorsoPattern(
      ctx,
      skinTheme.frontPattern,
      skinTheme.frontPrimary,
      skinTheme.frontSecondary,
      skinTheme.frontGlow,
      -9,
      shoulderY,
      20,
      hipY - shoulderY
    );
    ctx.restore();
  } else {
    ctx.fillStyle = accent;
    ctx.fillRect(isGirl ? -2 : -3, shoulderY + 7, isGirl ? 8 : 10, isGirl ? 10 : 12);
  }

  // Armor Cuirass & Shoulder Pauldron Worn Over Torso
  const traceCuirassPath = () => {
    ctx.beginPath();
    if (isGirl) {
      // Sculpted hourglass cuirass with V-collar neckline, cinched waist, and flared hip tassets
      ctx.moveTo(-7.6, shoulderY + 1);
      ctx.lineTo(1.5, shoulderY + 4.8);
      ctx.lineTo(9.8, shoulderY + 1);
      ctx.lineTo(5.8, shoulderY + 16.5);
      ctx.lineTo(8.8, hipY - 1);
      ctx.lineTo(-7.2, hipY - 1);
      ctx.lineTo(-4.2, shoulderY + 16.5);
    } else {
      ctx.moveTo(-9, shoulderY + 1);
      ctx.lineTo(12, shoulderY + 1);
      ctx.lineTo(9, hipY - 2);
      ctx.lineTo(-7, hipY - 2);
    }
    ctx.closePath();
  };

  if (hasIntactArmor && !f.hitFlash) {
    ctx.fillStyle = armorDef.primaryHex;
    ctx.strokeStyle = armorDef.trimHex;
    ctx.lineWidth = isGirl ? 1.8 : 2;
    traceCuirassPath();
    ctx.fill();
    ctx.stroke();

    // Material-specific chest styling (fitted to Boy vs Girl body contour)
    if (isGirl) {
      if (armorId === 'scrap_vest') {
        ctx.fillStyle = armorDef.trimHex;
        ctx.fillRect(-4.5, shoulderY + 5, 2.5, 2.5);
        ctx.fillRect(5, shoulderY + 5, 2.5, 2.5);
        ctx.fillRect(-4.5, shoulderY + 15.5, 10.5, 2.6);
      } else if (armorId === 'ceramic_brigade') {
        ctx.strokeStyle = armorDef.trimHex;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-6.2, shoulderY + 8);
        ctx.lineTo(1.5, shoulderY + 12.5);
        ctx.lineTo(8.2, shoulderY + 8);
        ctx.stroke();
        ctx.fillStyle = armorDef.trimHex;
        ctx.fillRect(-4, shoulderY + 16, 9.5, 2.6);
      } else if (armorId === 'titanium_aegis') {
        ctx.strokeStyle = armorDef.trimHex;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-6, shoulderY + 6.5);
        ctx.lineTo(1.5, shoulderY + 16.5);
        ctx.lineTo(8.5, shoulderY + 6.5);
        ctx.stroke();
        ctx.fillStyle = armorDef.trimHex;
        ctx.fillRect(-5.5, hipY - 4.5, 13, 2.2);
      } else if (armorId === 'obsidian_carapace') {
        ctx.fillStyle = armorDef.trimHex;
        ctx.beginPath();
        ctx.moveTo(-7.5, shoulderY + 2);
        ctx.lineTo(-13, shoulderY - 6);
        ctx.lineTo(-1.5, shoulderY + 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-1.5, shoulderY + 9, 4.5, 11);
        ctx.fillRect(-5.5, hipY - 4, 12.5, 2);
      } else if (armorId === 'sovereign_gold') {
        ctx.fillStyle = armorDef.trimHex;
        ctx.beginPath();
        ctx.moveTo(1.5, shoulderY + 6.5);
        ctx.lineTo(6.5, shoulderY + 13);
        ctx.lineTo(1.5, shoulderY + 19.5);
        ctx.lineTo(-3.5, shoulderY + 13);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = armorDef.trimHex;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-6.5, hipY - 3.5);
        ctx.lineTo(1.5, hipY - 6.5);
        ctx.lineTo(8.2, hipY - 3.5);
        ctx.stroke();
      } else if (armorId === 'paladin_aegis') {
        ctx.fillStyle = armorDef.trimHex;
        ctx.beginPath();
        ctx.moveTo(1.5, shoulderY + 6);
        ctx.lineTo(5.5, shoulderY + 13);
        ctx.lineTo(1.5, shoulderY + 21);
        ctx.lineTo(-2.5, shoulderY + 13);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-5.2, hipY - 4.2, 12.2, 2.4);
      } else if (armorId === 'plasma_drake') {
        ctx.strokeStyle = armorDef.trimHex;
        ctx.lineWidth = 1.8;
        for (let row = 0; row < 3; row++) {
          ctx.beginPath();
          ctx.moveTo(-5, shoulderY + 7 + row * 6);
          ctx.lineTo(1.5, shoulderY + 10 + row * 6);
          ctx.lineTo(8, shoulderY + 7 + row * 6);
          ctx.stroke();
        }
      } else if (armorId === 'void_celestial') {
        ctx.strokeStyle = armorDef.trimHex;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(1.5, shoulderY + 13, 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(0.2, shoulderY + 11.7, 2.6, 2.6);
      } else if (armorId === 'eternity_aegis') {
        ctx.fillStyle = armorDef.trimHex;
        ctx.beginPath();
        ctx.moveTo(1.5, shoulderY + 5);
        ctx.lineTo(7, shoulderY + 13);
        ctx.lineTo(1.5, shoulderY + 21);
        ctx.lineTo(-4, shoulderY + 13);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(1.5, shoulderY + 13, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (armorId === 'scrap_vest') {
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
    } else if (armorId === 'paladin_aegis') {
      ctx.fillStyle = armorDef.trimHex;
      ctx.fillRect(0, shoulderY + 6, 4, 18);
      ctx.fillRect(-5, shoulderY + 11, 14, 3.5);
    } else if (armorId === 'plasma_drake') {
      ctx.strokeStyle = armorDef.trimHex;
      ctx.lineWidth = 2;
      for (let row = 0; row < 3; row++) {
        ctx.beginPath();
        ctx.moveTo(-6, shoulderY + 7 + row * 6.5);
        ctx.lineTo(2, shoulderY + 11 + row * 6.5);
        ctx.lineTo(9, shoulderY + 7 + row * 6.5);
        ctx.stroke();
      }
    } else if (armorId === 'void_celestial') {
      ctx.strokeStyle = armorDef.trimHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(2, shoulderY + 14, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(0.5, shoulderY + 12.5, 3, 3);
    } else if (armorId === 'eternity_aegis') {
      ctx.fillStyle = armorDef.trimHex;
      ctx.beginPath();
      ctx.moveTo(2, shoulderY + 5);
      ctx.lineTo(9, shoulderY + 14.5);
      ctx.lineTo(2, shoulderY + 24);
      ctx.lineTo(-5, shoulderY + 14.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(2, shoulderY + 14.5, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Spray-Painted Armor Skin Layer (clipped cleanly inside Boy or Girl cuirass!)
    const skin = f.armorSkin ?? 'none';
    if (skin !== 'none') {
      ctx.save();
      traceCuirassPath();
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
      } else if (skin === 'emerald_dragon') {
        ctx.fillStyle = '#064E3B';
        ctx.fillRect(-9, shoulderY + 1, 22, 28);
        ctx.fillStyle = '#10B981';
        for (let row = 0; row < 4; row++) {
          for (let col = -6; col <= 8; col += 5) {
            ctx.beginPath();
            ctx.arc(col + (row % 2) * 2.5, shoulderY + 5 + row * 6, 2.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(-7, shoulderY + 2, 18, 2.2);
      } else if (skin === 'blood_katakana') {
        ctx.fillStyle = '#1F2937';
        ctx.fillRect(-9, shoulderY + 1, 22, 28);
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-7, shoulderY + 4);
        ctx.lineTo(10, hipY - 5);
        ctx.moveTo(9, shoulderY + 5);
        ctx.lineTo(-4, shoulderY + 17);
        ctx.stroke();
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(-3, shoulderY + 9, 4, 2);
        ctx.fillRect(4, shoulderY + 17, 5, 2);
      } else if (skin === 'quantum_grid') {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-9, shoulderY + 1, 22, 28);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(-5, shoulderY + 5, 13, 8);
        ctx.beginPath();
        ctx.moveTo(-5, shoulderY + 17);
        ctx.lineTo(2, shoulderY + 17);
        ctx.lineTo(6, shoulderY + 23);
        ctx.stroke();
        ctx.fillStyle = '#6366F1';
        ctx.fillRect(4, shoulderY + 7, 3, 4);
      } else if (skin === 'void_nebula') {
        ctx.fillStyle = '#3B0764';
        ctx.fillRect(-9, shoulderY + 1, 22, 28);
        ctx.fillStyle = '#7C3AED';
        ctx.beginPath();
        ctx.arc(1, shoulderY + 14, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F472B6';
        ctx.fillRect(-5, shoulderY + 6, 3, 3);
        ctx.fillRect(6, shoulderY + 19, 2.5, 2.5);
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(0, shoulderY + 10, 2, 2);
      }
      ctx.restore();
    }

    // Armored Shoulder Pauldron (sculpted wing silhouette on Girl vs broad plate on Boy)
    ctx.fillStyle =
      skin === 'hazard_tag'
        ? '#F59E0B'
        : skin === 'cyber_camo'
        ? '#10B981'
        : skin === 'chromatic_stencil'
        ? '#A855F7'
        : skin === 'emerald_dragon'
        ? '#059669'
        : skin === 'blood_katakana'
        ? '#DC2626'
        : skin === 'quantum_grid'
        ? '#0EA5E9'
        : skin === 'void_nebula'
        ? '#7C3AED'
        : armorDef.primaryHex;
    ctx.strokeStyle = armorDef.trimHex;
    ctx.lineWidth = isGirl ? 1.8 : 2;
    ctx.beginPath();
    if (isGirl) {
      ctx.moveTo(-4.5, shoulderY - 2);
      ctx.lineTo(8.5, shoulderY - 2.5);
      ctx.lineTo(11.5, shoulderY + 4.5);
      ctx.lineTo(2, shoulderY + 7);
      ctx.lineTo(-3.5, shoulderY + 6);
    } else {
      ctx.moveTo(-5, shoulderY - 3);
      ctx.lineTo(11, shoulderY - 3);
      ctx.lineTo(14, shoulderY + 8);
      ctx.lineTo(-4, shoulderY + 9);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (armorId !== 'none' && f.armorBroken && !f.hitFlash) {
    // Broken armor crack visual fitted to torso frame
    ctx.strokeStyle = armorDef.trimHex;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (isGirl) {
      ctx.moveTo(-3.5, shoulderY + 6);
      ctx.lineTo(1.5, shoulderY + 13);
      ctx.lineTo(-1, shoulderY + 21);
      ctx.lineTo(4, hipY - 4);
    } else {
      ctx.moveTo(-5, shoulderY + 6);
      ctx.lineTo(2, shoulderY + 14);
      ctx.lineTo(-2, shoulderY + 22);
      ctx.lineTo(5, hipY - 4);
    }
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
        : skin === 'emerald_dragon'
        ? '#059669'
        : skin === 'blood_katakana'
        ? '#DC2626'
        : skin === 'quantum_grid'
        ? '#38BDF8'
        : skin === 'void_nebula'
        ? '#7C3AED'
        : '#A855F7';
    ctx.fillRect(isGirl ? -3.5 : -5, shoulderY + 12, isGirl ? 8 : 11, 5);
    ctx.fillRect(isGirl ? -2 : -3, shoulderY + 20, isGirl ? 6 : 8, 4);
  }

  // Back Arm
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = isGirl ? 5 : 6;
  ctx.beginPath();
  ctx.moveTo(-2, shoulderY + 3);
  ctx.lineTo(-14, shoulderY + 18);
  ctx.lineTo(-6, shoulderY + 28);
  ctx.stroke();

  // Head & Visor / Custom Face & Eyes
  ctx.fillStyle = skinTheme && !f.hitFlash ? skinTheme.headBase : bodyColor;
  ctx.beginPath();
  ctx.arc(3, shoulderY - 15, 11.5, 0, Math.PI * 2);
  ctx.fill();

  if (skinTheme && !f.hitFlash) {
    ctx.fillStyle = skinTheme.eyeColor;
    if (skinTheme.eyeStyle === 'round_eyes') {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(8.5, shoulderY - 16, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = skinTheme.eyeColor;
      ctx.beginPath();
      ctx.arc(9.2, shoulderY - 16, 1.7, 0, Math.PI * 2);
      ctx.fill();
    } else if (skinTheme.eyeStyle === 'star_eyes') {
      ctx.beginPath();
      ctx.arc(8.5, shoulderY - 16, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(4, shoulderY - 18, 9, 4);
    }
    if (skinTheme.faceDetail === 'blush') {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.58)';
      ctx.beginPath();
      ctx.ellipse(8.2, shoulderY - 12, 2.5, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (skinTheme.faceDetail === 'fangs') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(9.5, shoulderY - 11, 2, 2.6);
    } else if (skinTheme.faceDetail === 'scar') {
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(6, shoulderY - 21);
      ctx.lineTo(9, shoulderY - 11);
      ctx.stroke();
    } else if (skinTheme.faceDetail === 'cyber_mark') {
      ctx.fillStyle = skinTheme.eyeColor;
      ctx.fillRect(5, shoulderY - 12, 4, 1.4);
    }
  } else {
    // Cyber Visor Eye slit (Girl gets a sleek winged visor accent)
    ctx.fillStyle = accent;
    ctx.fillRect(4, shoulderY - 18, 9, 4);
    if (isGirl && !f.hitFlash) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(4, shoulderY - 18);
      ctx.lineTo(1, shoulderY - 21);
      ctx.stroke();
    }
  }

  // Premade skin crest / fox ears / oni horns in side view
  if (!f.hitFlash && skinTheme && skinTheme.isPremade) {
    drawPremadeHeadCrest(ctx, skinTheme.premadeId, accent, shoulderY, 'side');
  }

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
    } else if (hairStyle === 'cyber_pompadour') {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-7, shoulderY - 22);
      ctx.quadraticCurveTo(2, shoulderY - 39, 17, shoulderY - 31);
      ctx.lineTo(11, shoulderY - 21);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (hairStyle === 'oni_long_mane') {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(-6, shoulderY - 24);
      ctx.quadraticCurveTo(-22 + hairDrag, shoulderY - 14, -27 + hairDrag, shoulderY + 14 + hairFlutter);
      ctx.lineTo(-13 + hairDrag * 0.5, shoulderY + 9);
      ctx.lineTo(-3, shoulderY - 18);
      ctx.closePath();
      ctx.fill();
    } else if (hairStyle === 'orbital_locks') {
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 3.8;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-3 - i * 2, shoulderY - 24 + i * 2);
        ctx.quadraticCurveTo(
          -15 + hairDrag,
          shoulderY - 16 + i * 4,
          -22 + hairDrag,
          shoulderY - 2 + i * 5 + hairFlutter
        );
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(-22 + hairDrag, shoulderY - 2 + i * 5 + hairFlutter, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (hairStyle === 'valkyrie_plume') {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(2, shoulderY - 26);
      ctx.quadraticCurveTo(-12 + hairDrag * 0.5, shoulderY - 40, -28 + hairDrag, shoulderY - 23 + hairFlutter * 0.5);
      ctx.quadraticCurveTo(-11, shoulderY - 25, -4, shoulderY - 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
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
    } else if (faceGear === 'kitsune_mask') {
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(1, shoulderY - 21);
      ctx.lineTo(5, shoulderY - 29);
      ctx.lineTo(14, shoulderY - 16);
      ctx.lineTo(11, shoulderY - 5);
      ctx.lineTo(2, shoulderY - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(6, shoulderY - 17, 5, 2.5);
    } else if (faceGear === 'cyber_cyclops') {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(2, shoulderY - 20, 13, 6);
      ctx.fillStyle = '#34D399';
      ctx.fillRect(5, shoulderY - 18.5, 9, 3);
    } else if (faceGear === 'skull_jaw') {
      ctx.fillStyle = '#E2E8F0';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.4;
      ctx.fillRect(3, shoulderY - 11, 11, 7);
      ctx.strokeRect(3, shoulderY - 11, 11, 7);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(6, shoulderY - 10, 1.5, 5);
      ctx.fillRect(9.5, shoulderY - 10, 1.5, 5);
      ctx.fillRect(12.5, shoulderY - 10, 1.5, 5);
    } else if (faceGear === 'emerald_monocle') {
      ctx.strokeStyle = '#10B981';
      ctx.fillStyle = 'rgba(16, 185, 129, 0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, shoulderY - 22);
      ctx.lineTo(17, shoulderY - 19);
      ctx.lineTo(17, shoulderY - 13);
      ctx.lineTo(12, shoulderY - 10);
      ctx.lineTo(7, shoulderY - 13);
      ctx.lineTo(7, shoulderY - 19);
      ctx.closePath();
      ctx.fill();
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
    } else if (effectiveHead === 'cyber_ears') {
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-2, shoulderY - 24);
      ctx.lineTo(-7, shoulderY - 38);
      ctx.lineTo(3, shoulderY - 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4, shoulderY - 24);
      ctx.lineTo(9, shoulderY - 37);
      ctx.lineTo(11, shoulderY - 23);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (effectiveHead === 'oni_visor_crest') {
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(4, shoulderY - 24);
      ctx.quadraticCurveTo(16, shoulderY - 33, 14, shoulderY - 41);
      ctx.moveTo(-1, shoulderY - 24);
      ctx.quadraticCurveTo(7, shoulderY - 34, 4, shoulderY - 40);
      ctx.stroke();
    } else if (effectiveHead === 'astral_antlers') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(1, shoulderY - 24);
      ctx.lineTo(-8, shoulderY - 37);
      ctx.lineTo(-14, shoulderY - 43);
      ctx.moveTo(-5, shoulderY - 33);
      ctx.lineTo(-2, shoulderY - 42);
      ctx.moveTo(6, shoulderY - 24);
      ctx.lineTo(14, shoulderY - 36);
      ctx.lineTo(18, shoulderY - 42);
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
      : weaponFx === 'frost_shatter'
      ? '#67E8F9'
      : weaponFx === 'crimson_phantom'
      ? '#F43F5E'
      : weaponFx === 'chromatic_storm'
      ? `hsl(${Math.floor(timeSec * 220) % 360}, 92%, 62%)`
      : accent;

  // Front Striking Arm + Cybernetic Gauntlet + Weapon FX
  ctx.strokeStyle = f.cyberTier >= 1 ? fxColor : bodyColor;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(4, shoulderY + 3);
  if (isStriking) {
    const p = clampVal(f.actionProgress, 0, 1);
    const punchExt =
      p < 0.25
        ? -(p / 0.25) * 0.24
        : Math.sin(clampVal((p - 0.22) / 0.78, 0, 1) * Math.PI);
    const reachX = 18 + punchExt * 46;
    ctx.lineTo(14 + punchExt * 16, shoulderY + 4);
    ctx.lineTo(reachX, shoulderY + 2);
    ctx.stroke();

    ctx.fillStyle = fxColor;
    ctx.beginPath();
    ctx.arc(reachX + 3, shoulderY + 2, 6 + f.cyberTier, 0, Math.PI * 2);
    ctx.fill();

    if (punchExt > 0.35 && !f.hitFlash) {
      ctx.strokeStyle = fxColor;
      ctx.lineWidth = weaponFx !== 'none' ? 3 : 2.2;
      ctx.beginPath();
      ctx.arc(reachX + 2, shoulderY + 2, 13 + punchExt * 9, -0.95, 0.95);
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
    const guardSway = f.grounded && f.action === 'idle' ? Math.sin(timeSec * 4.2 + 0.6) * 2.2 : 0;
    ctx.lineTo(14, shoulderY + 15 + guardSway * 0.5);
    ctx.lineTo(20, shoulderY + 6 + guardSway);
    ctx.stroke();

    if (f.cyberTier >= 1 || weaponFx !== 'none') {
      ctx.fillStyle = fxColor;
      ctx.beginPath();
      ctx.arc(21, shoulderY + 5 + guardSway, 4.5 + f.cyberTier * 0.7, 0, Math.PI * 2);
      ctx.fill();
      if (weaponFx !== 'none') {
        ctx.strokeStyle = fxColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(21, shoulderY + 5 + guardSway, 8.5, 0, Math.PI * 2);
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
    } else if (pet === 'holo_fox') {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-7, 2);
      ctx.lineTo(-2, -7);
      ctx.lineTo(2, -2);
      ctx.lineTo(9, -3);
      ctx.lineTo(5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Twin floating tails
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.lineTo(-14, -4 + Math.sin(timeSec * 8) * 3);
      ctx.moveTo(-6, 3);
      ctx.lineTo(-13, 6 - Math.sin(timeSec * 8) * 3);
      ctx.stroke();
    } else if (pet === 'volt_owl') {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-3.5, -2, 2.5, 2.5);
      ctx.fillRect(1.5, -2, 2.5, 2.5);
    } else if (pet === 'jade_serpent') {
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(-12, 4 + Math.sin(timeSec * 7) * 3);
      ctx.quadraticCurveTo(-5, -6, 1, 2);
      ctx.quadraticCurveTo(6, 7, 11, -2);
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.fillRect(10, -4, 3, 3);
    } else if (pet === 'mini_titan') {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.8;
      ctx.fillRect(-7, -7, 14, 13);
      ctx.strokeRect(-7, -7, 14, 13);
      ctx.fillStyle = '#34D399';
      ctx.fillRect(-2, -3, 7, 3);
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
