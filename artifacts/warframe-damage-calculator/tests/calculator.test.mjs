import assert from "node:assert/strict";
import { calculate, createDefaultModel, emptyTypes } from "../src/lib/calculator.ts";

const closeTo = (actual, expected, message) => {
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    `${message}: expected ${expected}, received ${actual}`,
  );
};

function testQuantizationAndTypeWeakness() {
  const model = createDefaultModel();
  model.baseDamageMode = "per-type";
  model.base = { ...emptyTypes(), Impact: 30, Puncture: 30, Slash: 40 };
  model.targetLayer = "Health";
  model.armor = 0;
  model.damageMods.Slash = 0.5;
  model.critChance = 0;

  const result = calculate(model);
  const byType = Object.fromEntries(result.byType.map((row) => [row.type, row]));
  closeTo(byType.Impact.quantized, 31.25, "Impact quantized value");
  closeTo(byType.Puncture.quantized, 31.25, "Puncture quantized value");
  closeTo(byType.Slash.quantized, 40.625, "Slash quantized value");
  closeTo(result.damagePerProjectile, 123.4375, "Total after Slash weakness");
}

function testArmorAppliesToHealthButSlashBypassesIt() {
  const model = createDefaultModel();
  model.baseDamageMode = "per-type";
  model.base = { ...emptyTypes(), Puncture: 50, Slash: 50 };
  model.targetLayer = "Health";
  model.armor = 2700;
  model.critChance = 0;

  const healthResult = calculate(model);
  const healthByType = Object.fromEntries(
    healthResult.byType.map((row) => [row.type, row]),
  );
  closeTo(healthResult.armorMultiplier, 0.1, "Armor multiplier at 2,700");
  closeTo(healthByType.Puncture.final, 5, "Puncture after 90% armor reduction");
  closeTo(healthByType.Slash.final, 50, "Slash damage ignores armor");
  closeTo(healthResult.damagePerProjectile, 55, "Health-layer total");

  model.targetLayer = "Shields";
  const shieldResult = calculate(model);
  closeTo(shieldResult.armorMultiplier, 1, "Shields do not use armor mitigation");
  closeTo(shieldResult.damagePerProjectile, 100, "Shield-layer total");
}

function testCriticalChanceAboveOneHundredPercent() {
  const model = createDefaultModel();
  model.baseDamageMode = "total";
  model.totalDamage = 100;
  model.physicalDistribution = { Impact: 100, Puncture: 0, Slash: 0 };
  model.armor = 0;
  model.critChance = 250;
  model.critMult = 2;

  const result = calculate(model);
  assert.deepEqual(
    result.tierRows.map((row) => [row.tier, row.prob]),
    [
      [2, 0.5],
      [3, 0.5],
    ],
  );
  closeTo(result.tierRows[0].damage, 300, "Tier 2 damage");
  closeTo(result.tierRows[1].damage, 400, "Tier 3 damage");
  closeTo(result.expectedProjectile, 350, "Expected damage at 250% crit");

  model.critChance = 100;
  const exactTier = calculate(model);
  assert.deepEqual(
    exactTier.tierRows.map((row) => [row.tier, row.prob]),
    [[1, 1]],
  );
}

function testMultishotAndBurstDps() {
  const model = createDefaultModel();
  model.baseDamageMode = "total";
  model.totalDamage = 100;
  model.physicalDistribution = { Impact: 100, Puncture: 0, Slash: 0 };
  model.armor = 0;
  model.critChance = 250;
  model.critMult = 2;
  model.multishot = 2.2;
  model.fireRate = 3;

  const result = calculate(model);
  closeTo(result.expectedShot, 770, "Expected damage per trigger");
  closeTo(result.dps, 2310, "Expected burst DPS");
}

testQuantizationAndTypeWeakness();
testArmorAppliesToHealthButSlashBypassesIt();
testCriticalChanceAboveOneHundredPercent();
testMultishotAndBurstDps();
process.stdout.write("Calculator formula tests passed.\n");
