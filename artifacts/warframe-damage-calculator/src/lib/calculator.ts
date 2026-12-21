export const TYPES = [
  "Impact",
  "Puncture",
  "Slash",
  "Heat",
  "Cold",
  "Electricity",
  "Toxin",
  "Blast",
  "Radiation",
  "Gas",
  "Magnetic",
  "Viral",
  "Corrosive",
  "Void",
  "Tau",
] as const;

export type DamageType = (typeof TYPES)[number];
export type TypeMap = Record<DamageType, number>;
export type PhysicalType = "Impact" | "Puncture" | "Slash";
export type DamageLayer = "Health" | "Shields";

export const PHYSICAL: PhysicalType[] = ["Impact", "Puncture", "Slash"];
export const ELEMENTAL: DamageType[] = TYPES.filter(
  (type) => !PHYSICAL.includes(type as PhysicalType),
);

export const emptyTypes = (): TypeMap =>
  Object.fromEntries(TYPES.map((type) => [type, 0])) as TypeMap;

export type Model = {
  weaponName: string;
  baseDamageMode: "total" | "per-type";
  totalDamage: number;
  base: TypeMap;
  physicalDistribution: Record<PhysicalType, number>;
  physicalBonus: Record<PhysicalType, number>;
  elementalBonus: TypeMap;
  weaponBonus: number;
  factionBonus: number;
  critChance: number;
  critMult: number;
  multishot: number;
  fireRate: number;
  enemyFaction: string;
  enemyLabel: string;
  enemyLevel: number;
  healthClass: string;
  targetLayer: DamageLayer;
  armor: number;
  damageMods: TypeMap;
  generalDR: number;
  armorOverrideEnabled: boolean;
  armorMultiplierOverride: number;
};

export const createDefaultModel = (): Model => ({
  weaponName: "Example build",
  baseDamageMode: "total",
  totalDamage: 100,
  base: emptyTypes(),
  physicalDistribution: { Impact: 33.3, Puncture: 33.3, Slash: 33.4 },
  physicalBonus: { Impact: 0, Puncture: 0, Slash: 0 },
  elementalBonus: emptyTypes(),
  weaponBonus: 0,
  factionBonus: 0,
  critChance: 25,
  critMult: 2,
  multishot: 1,
  fireRate: 5.5,
  enemyFaction: "Unspecified",
  enemyLabel: "Training target",
  enemyLevel: 100,
  healthClass: "Manual target class",
  targetLayer: "Health",
  armor: 0,
  damageMods: emptyTypes(),
  generalDR: 0,
  armorOverrideEnabled: false,
  armorMultiplierOverride: 1,
});

const finite = (value: number) => (Number.isFinite(value) ? value : 0);

export type TypeDamageResult = {
  type: DamageType;
  quantized: number;
  pre: number;
  postType: number;
  postArmor: number;
  final: number;
  modifier: number;
};

export type CritTierResult = {
  tier: number;
  prob: number;
  mult: number;
  damage: number;
};

export function calculate(model: Model, advanced = false) {
  const physicalBase = emptyTypes();
  if (model.baseDamageMode === "total") {
    const distributionTotal =
      Math.max(0, model.physicalDistribution.Impact) +
      Math.max(0, model.physicalDistribution.Puncture) +
      Math.max(0, model.physicalDistribution.Slash);
    const denominator = distributionTotal || 1;
    PHYSICAL.forEach((type) => {
      physicalBase[type] =
        Math.max(0, model.totalDamage) *
        Math.max(0, model.physicalDistribution[type]) /
        denominator;
    });
  } else {
    PHYSICAL.forEach((type) => {
      physicalBase[type] = Math.max(0, model.base[type]);
    });
  }

  const totalBase =
    model.baseDamageMode === "total"
      ? Math.max(0, model.totalDamage)
      : TYPES.reduce((sum, type) => sum + Math.max(0, model.base[type]), 0);
  const scale = totalBase / 32;
  const quantized = emptyTypes();

  PHYSICAL.forEach((type) => {
    const value =
      physicalBase[type] * (1 + finite(model.physicalBonus[type]));
    quantized[type] = scale ? Math.round(value / scale) * scale : 0;
  });

  ELEMENTAL.forEach((type) => {
    const baseValue =
      model.baseDamageMode === "per-type"
        ? Math.max(0, model.base[type])
        : 0;
    const bonusValue = totalBase * Math.max(0, finite(model.elementalBonus[type]));
    quantized[type] = scale
      ? Math.round((baseValue + bonusValue) / scale) * scale
      : 0;
  });

  const regularMultiplier =
    Math.max(0, 1 + finite(model.weaponBonus)) *
    Math.max(0, 1 + finite(model.factionBonus));
  const armorMultiplier =
    model.targetLayer !== "Health"
      ? 1
      : model.armorOverrideEnabled
        ? Math.max(0, finite(model.armorMultiplierOverride))
        : 1 -
          (0.9 * Math.min(2700, Math.max(0, finite(model.armor)))) / 2700;
  const generalMultiplier =
    1 - Math.min(100, Math.max(0, finite(model.generalDR))) / 100;

  const byType: TypeDamageResult[] = TYPES.map((type) => {
    const pre = quantized[type] * regularMultiplier;
    const typeMultiplier = Math.max(0, 1 + finite(model.damageMods[type]));
    const postType = pre * typeMultiplier;
    // The Wiki's calculation page explicitly notes Slash damage ignores armor.
    // For health damage, standard armor mitigation applies to the other types.
    const armorApplies = model.targetLayer === "Health" && type !== "Slash";
    const postArmor = postType * (armorApplies ? armorMultiplier : 1);
    const final = postArmor * generalMultiplier;
    return {
      type,
      quantized: quantized[type],
      pre,
      postType,
      postArmor,
      final,
      modifier: typeMultiplier,
    };
  }).filter(
    (row) =>
      row.quantized !== 0 ||
      row.final !== 0 ||
      (advanced && model.damageMods[row.type] !== 0),
  );

  const damagePerProjectile = byType.reduce((sum, row) => sum + row.final, 0);
  const chance = Math.max(0, finite(model.critChance)) / 100;
  const guaranteedTier = Math.floor(chance);
  const nextTierChance = chance - guaranteedTier;
  const critTiers: CritTierResult[] =
    nextTierChance === 0
      ? [{ tier: guaranteedTier, prob: 1, mult: 0, damage: 0 }]
      : [
          { tier: guaranteedTier, prob: 1 - nextTierChance, mult: 0, damage: 0 },
          { tier: guaranteedTier + 1, prob: nextTierChance, mult: 0, damage: 0 },
        ];
  const tierRows = critTiers.map(({ tier, prob }) => {
    const mult = 1 + tier * (Math.max(0, finite(model.critMult)) - 1);
    return { tier, prob, mult, damage: damagePerProjectile * mult };
  });
  const expectedProjectile = tierRows.reduce(
    (sum, row) => sum + row.damage * row.prob,
    0,
  );
  const effectiveMultishot = Math.max(0, finite(model.multishot));
  const expectedShot = expectedProjectile * effectiveMultishot;
  const dps = expectedShot * Math.max(0, finite(model.fireRate));

  const warnings: string[] = [];
  if (model.armor > 2700 && !model.armorOverrideEnabled) {
    warnings.push("Standard enemy armor is capped at 2,700 for this model.");
  }
  if (
    model.baseDamageMode === "total" &&
    Math.abs(
      model.physicalDistribution.Impact +
        model.physicalDistribution.Puncture +
        model.physicalDistribution.Slash -
        100,
    ) > 0.1
  ) {
    warnings.push("Physical distribution is normalized to 100% in total-damage mode.");
  }
  if (model.generalDR > 100) {
    warnings.push("General damage reduction is capped at 100%.");
  }
  if (model.critChance > 100) {
    warnings.push(
      "Critical chance exceeds 100%; guaranteed tiers and the fractional next tier are included.",
    );
  }
  if (
    model.targetLayer === "Shields" &&
    byType.some((row) => row.type === "Toxin" && row.final > 0)
  ) {
    warnings.push(
      "Toxin can bypass shields in-game; this selected-layer model does not redirect that damage to health.",
    );
  }

  return {
    byType,
    scale,
    totalBase,
    regularMultiplier,
    armorMultiplier,
    damagePerProjectile,
    critTiers,
    tierRows,
    expectedProjectile,
    expectedShot,
    effectiveMultishot,
    dps,
    warnings,
  };
}
