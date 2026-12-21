import { useMemo, useState, type ReactNode } from 'react';
import { Copy, RotateCcw, Crosshair } from 'lucide-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import {
  calculate,
  createDefaultModel,
  ELEMENTAL,
  emptyTypes,
  PHYSICAL,
  TYPES,
  type DamageType,
  type Model,
} from '@/lib/calculator';

const queryClient = new QueryClient();
const COLORS: Record<DamageType, string> = {Impact:'#df8b5e',Puncture:'#d3b85b',Slash:'#b34f47',Heat:'#db613f',Cold:'#67a8c4',Electricity:'#d2bb4a',Toxin:'#76a66c',Blast:'#b68d59',Radiation:'#d7b14c',Gas:'#89a36f',Magnetic:'#7b83ae',Viral:'#aa6d9b',Corrosive:'#81a963',Void:'#d1c6a4',Tau:'#91a6a1'};
const fresh = (): Model => createDefaultModel();
const sample = (): Model => ({
  ...fresh(), weaponName:'Illustrative rifle build', totalDamage:12, physicalDistribution:{Impact:10, Puncture:10, Slash:80},
  physicalBonus:{Impact:0,Puncture:0,Slash:0}, elementalBonus:{...emptyTypes(),Viral:1.65}, weaponBonus:1.65,
  factionBonus:0,critChance:30,critMult:3,multishot:2.2,fireRate:15.83,
  enemyFaction:'Sample / manual',enemyLabel:'Armored sample target',enemyLevel:100,healthClass:'Ferrite armor (manual)',armor:300,
  targetLayer:'Health',
  damageMods:emptyTypes(),
});
const fmt = (v: number, digits=2) => new Intl.NumberFormat('en-US',{maximumFractionDigits:digits,minimumFractionDigits:0}).format(Number.isFinite(v)?v:0);
const pct = (v: number) => `${fmt(v*100,1)}%`;
const clampInput = (v: string) => v === '' ? 0 : Number(v);

function Tip({ children, testId }: {children:string;testId:string}) { return <span className="tip" tabIndex={0} data-testid={testId} data-tip={children} aria-label={children}>i</span>; }
function Field({label,tip,children}: {label:string;tip?:string;children:ReactNode}) {
  return <label><span className="field-label">{label}{tip && <Tip testId={`tooltip-${label.toLowerCase().replaceAll(' ','-')}`}>{tip}</Tip>}</span>{children}</label>;
}
function Numeric({testId,value,onChange,step='any',min}: {testId:string;value:number;onChange:(v:number)=>void;step?:string;min?:number}) {
  return <input className="input" data-testid={testId} type="number" value={Number.isFinite(value)?value:0} step={step} min={min} onChange={(e)=>onChange(clampInput(e.target.value))}/>;
}
function TextField({testId,value,onChange,placeholder}: {testId:string;value:string;onChange:(v:string)=>void;placeholder?:string}) {
  return <input className="input" data-testid={testId} value={value} placeholder={placeholder} onChange={(e)=>onChange(e.target.value)}/>;
}
function Section({number,title,kicker,children}: {number:string;title:string;kicker?:string;children:ReactNode}) {
  return <section className="panel"><div className="panel-head"><div className="panel-title"><span className="num">{number}</span>{title}</div>{kicker&&<span className="panel-kicker">{kicker}</span>}</div><div className="panel-body">{children}</div></section>;
}

function AppHome() {
  const [model,setModel] = useState<Model>(fresh);
  const [advanced,setAdvanced] = useState(false);
  const [toast,setToast] = useState('');
  const result = useMemo(()=>calculate(model,advanced),[model,advanced]);
  const update = <K extends keyof Model,>(key:K,value:Model[K]) => setModel((prev)=>({...prev,[key]:value}));
  const setType = (group:'base'|'elementalBonus'|'damageMods',type:DamageType,value:number) =>
    setModel((prev)=>({...prev,[group]:{...prev[group], [type]:value}}));
  const setPhys = (group:'physicalDistribution'|'physicalBonus',type:'Impact'|'Puncture'|'Slash',value:number) =>
    setModel((prev)=>({...prev,[group]:{...prev[group],[type]:value}}));
  const copy = async () => {
    const lines = [
      `Warframe damage bench — ${model.weaponName || 'Untitled build'}`,
      `Target: ${model.enemyLabel} / ${model.enemyFaction}, ${model.healthClass} ${model.targetLayer.toLowerCase()}, level ${model.enemyLevel}`,
      `Expected projectile: ${fmt(result.expectedProjectile)} | Expected shot (${fmt(model.multishot)} multishot): ${fmt(result.expectedShot)} | Burst DPS: ${fmt(result.dps)}`,
      `Crit tiers: ${result.tierRows.map(r=>`${r.tier}× ${pct(r.prob)}`).join(', ')}`,
      `Damage by type: ${result.byType.map(r=>`${r.type} ${fmt(r.final)}`).join(' · ')}`,
      `Model assumptions: non-Slash health armor modifier ${fmt(result.armorMultiplier*100,1)}%; status effects, attenuation, body-part multipliers, falloff and melee combo excluded.`,
    ].join('\n');
    try { await navigator.clipboard.writeText(lines); setToast('Results copied to clipboard'); } catch { setToast('Clipboard unavailable in this browser'); }
    window.setTimeout(()=>setToast(''),2600);
  };
  const reset = () => { setModel(fresh()); setAdvanced(false); };
  const sampleWeapon = () => { setModel(sample()); setAdvanced(true); };
  const toggleAdvanced = () => setAdvanced((v)=>!v);
  const quickBaseDamage = model.baseDamageMode==='total'
    ? model.totalDamage
    : TYPES.reduce((sum,type)=>sum+Math.max(0,model.base[type]),0);

  return <main className="shell">
    <header className="topbar"><div className="brand"><div className="brand-mark"><span>WF</span></div><span>THE DAMAGE BENCH</span></div><span className="top-meta">WARFRAME THEORYCRAFT · LOCAL CALCULATOR</span></header>
    <div className="hero">
      <div className="eyebrow">Warframe weapon damage</div>
       <div className="hero-row"><div><h1>Estimate your damage.</h1><p>Enter a few weapon stats to get an instant estimate. Open detailed settings for damage types and target modifiers.</p></div>
        <div className="hero-actions"><button className="btn" data-testid="button-sample-weapon" onClick={sampleWeapon}><Crosshair/>Load sample build</button><button className="btn" data-testid="button-reset" onClick={reset}><RotateCcw/>Reset</button></div>
      </div>
    </div>
    <div className="layout">
      <div className="left-stack">
        <section className="panel quick-panel">
          <div className="panel-head"><div className="panel-title">Quick setup</div><span className="panel-kicker">EDIT TO UPDATE</span></div>
          <div className="panel-body">
            <div className="quick-grid">
              <Field label="Base damage"><Numeric testId="input-quick-base-damage" value={quickBaseDamage} min={0} onChange={(value)=>setModel((previous)=>({...previous,baseDamageMode:'total',totalDamage:Math.max(0,value)}))}/></Field>
              <Field label="Critical chance %"><Numeric testId="input-quick-crit-chance" value={model.critChance} min={0} onChange={(value)=>update('critChance',Math.max(0,value))}/></Field>
              <Field label="Critical multiplier"><Numeric testId="input-quick-crit-multiplier" value={model.critMult} min={0} onChange={(value)=>update('critMult',Math.max(0,value))}/></Field>
              <Field label="Multishot"><Numeric testId="input-quick-multishot" value={model.multishot} min={0} onChange={(value)=>update('multishot',Math.max(0,value))}/></Field>
              <Field label="Fire rate / attacks per sec"><Numeric testId="input-quick-fire-rate" value={model.fireRate} min={0} onChange={(value)=>update('fireRate',Math.max(0,value))}/></Field>
              <Field label="Armor (health only)"><Numeric testId="input-quick-armor" value={model.armor} min={0} onChange={(value)=>update('armor',Math.max(0,value))}/></Field>
            </div>
            <p className="micro-note">Quick mode starts with an even Impact / Puncture / Slash split. Detailed edits stay active when you close this section.</p>
            <button className="advanced-toggle" type="button" data-testid="button-advanced-settings" aria-expanded={advanced} onClick={toggleAdvanced}>
              {advanced ? 'Hide detailed settings' : 'Show detailed settings'}
            </button>
          </div>
        </section>
        {advanced && <div className="advanced-settings">
        <Section number="01" title="Weapon profile" kicker="INPUTS · MANUAL">
          <div className="field-grid two">
            <Field label="Build label"><TextField testId="input-weapon-name" value={model.weaponName} onChange={(v)=>update('weaponName',v)} placeholder="Name this build (optional)"/></Field>
            <Field label="Base damage mode" tip="Total mode distributes one total across Impact, Puncture and Slash. Per-type mode accepts base values directly.">
              <div className="segmented" role="group" aria-label="Base damage mode">
                <button type="button" className={`segment ${model.baseDamageMode==='total'?'active':''}`} data-testid="button-mode-total" onClick={()=>update('baseDamageMode','total')}>Total + IPS</button>
                <button type="button" className={`segment ${model.baseDamageMode==='per-type'?'active':''}`} data-testid="button-mode-per-type" onClick={()=>update('baseDamageMode','per-type')}>Per type</button>
              </div>
            </Field>
          </div>
          {model.baseDamageMode==='total' ? <>
            <div className="field-grid" style={{marginTop:14}}>
              <Field label="Total base damage" tip="The unmodded sum used as the quantization scale basis."><Numeric testId="input-total-damage" value={model.totalDamage} min={0} onChange={(v)=>update('totalDamage',Math.max(0,v))}/></Field>
              {PHYSICAL.map((type)=><Field key={type} label={`${type} distribution %`}><Numeric testId={`input-distribution-${type.toLowerCase()}`} value={model.physicalDistribution[type as keyof Model['physicalDistribution']]} min={0} onChange={(v)=>setPhys('physicalDistribution',type as keyof Model['physicalDistribution'],Math.max(0,v))}/></Field>)}
            </div>
            <p className="micro-note">Distribution is normalized during calculation. Current sum: {fmt(model.physicalDistribution.Impact+model.physicalDistribution.Puncture+model.physicalDistribution.Slash,1)}%.</p>
          </> : <div className="subsection" style={{marginTop:15,paddingTop:14}}>
            <h3 className="subsection-title">Base damage by type</h3><DamageGrid types={TYPES} group="base" model={model} setType={setType}/>
          </div>}
          <div className="subsection"><h3 className="subsection-title">Physical damage bonus mods · additive by type</h3>
            <div className="field-grid three">{PHYSICAL.map((t)=><Field key={t} label={`${t} bonus %`}><Numeric testId={`input-physical-bonus-${t.toLowerCase()}`} value={model.physicalBonus[t as keyof Model['physicalBonus']]*100} onChange={(v)=>setPhys('physicalBonus',t as keyof Model['physicalBonus'],v/100)}/></Field>)}</div>
            <p className="micro-note">Enter displayed mod percent, e.g. 90 for +90%. Each bonus is added to its matching physical base type before quantization.</p>
          </div>
          <div className="subsection"><div className="form-row"><h3 className="subsection-title" style={{margin:0}}>Elemental damage mods · additive by type</h3><span className="panel-kicker">+% of base</span></div>
            <div style={{marginTop:12}}><DamageGrid types={ELEMENTAL} group="elementalBonus" model={model} setType={setType} percent/></div>
            <p className="micro-note">Each entered elemental bonus contributes a percent of full base damage, then is quantized independently at the same scale. Combined elements are entered as their resulting damage type.</p>
          </div>
        </Section>
        <Section number="02" title="Weapon modifiers" kicker="ARSENAL STATS">
          <div className="mod-grid">
            <Field label="Additive weapon damage %" tip="Ordinary weapon damage bonus, applied after quantization as 1 + bonus."><Numeric testId="input-weapon-bonus" value={model.weaponBonus*100} onChange={(v)=>update('weaponBonus',v/100)}/></Field>
            <Field label="Faction damage %" tip="Faction damage multiplier modeled as 1 + bonus and applied after quantization."><Numeric testId="input-faction-bonus" value={model.factionBonus*100} onChange={(v)=>update('factionBonus',v/100)}/></Field>
            <Field label="Critical chance %" tip="Modded critical chance is not clamped. Values over 100% create guaranteed tiers plus a fractional next tier."><Numeric testId="input-crit-chance" value={model.critChance} onChange={(v)=>update('critChance',Math.max(0,v))}/></Field>
            <Field label="Critical multiplier" tip="The multiplier at tier 1. Each tier adds one more (multiplier − 1)."><Numeric testId="input-crit-multiplier" value={model.critMult} min={0} onChange={(v)=>update('critMult',Math.max(0,v))}/></Field>
            <Field label="Multishot" tip="Expected projectiles per trigger. Fractional multishot is treated as expected projectile count."><Numeric testId="input-multishot" value={model.multishot} min={0} onChange={(v)=>update('multishot',Math.max(0,v))}/></Field>
            <Field label="Fire rate / attacks per sec" tip="DPS assumes each trigger fires at this rate; charge time, reload and animation downtime are not modeled."><Numeric testId="input-fire-rate" value={model.fireRate} min={0} onChange={(v)=>update('fireRate',Math.max(0,v))}/></Field>
          </div>
          <p className="micro-note">Wiki-modified stat rule: base × (1 + bonus). Critical chance is interpreted as a percentage and converted to a ratio for tier probabilities.</p>
        </Section>
        <Section number="03" title="Target profile" kicker="MANUAL DEFENSE INPUTS">
          <div className="field-grid two">
            <Field label="Enemy label"><TextField testId="input-enemy-label" value={model.enemyLabel} onChange={(v)=>update('enemyLabel',v)} placeholder="e.g. Heavy gunner"/></Field>
            <Field label="Faction"><TextField testId="input-enemy-faction" value={model.enemyFaction} onChange={(v)=>update('enemyFaction',v)} placeholder="Faction / custom group"/></Field>
            <Field label="Enemy level" tip="Displayed for reference only. No enemy scaling formula is inferred."><Numeric testId="input-enemy-level" value={model.enemyLevel} min={0} onChange={(v)=>update('enemyLevel',Math.max(0,v))}/></Field>
            <Field label="Health class / type"><TextField testId="input-health-class" value={model.healthClass} onChange={(v)=>update('healthClass',v)} placeholder="e.g. Ferrite armor"/></Field>
            <Field label="Damage layer" tip="The Wiki says armor does not mitigate shield damage. Toxin shield bypass is not redirected by this model."><select className="select" data-testid="select-damage-layer" value={model.targetLayer} onChange={(e)=>update('targetLayer',e.target.value as Model['targetLayer'])}><option value="Health">Health</option><option value="Shields">Shields</option></select></Field>
            <Field label="Armor rating" tip="Manual armor value. Standard physical armor modifier uses 1 − 0.9 × AR / 2700, with AR capped at 2700."><Numeric testId="input-armor" value={model.armor} min={0} onChange={(v)=>update('armor',Math.max(0,v))}/></Field>
            <Field label="General damage reduction %" tip="Separate user-entered reduction applied to every damage type after type and armor modifiers."><Numeric testId="input-general-dr" value={model.generalDR} min={0} onChange={(v)=>update('generalDR',Math.max(0,v))}/></Field>
          </div>
          <div className="subsection"><div className="form-row"><h3 className="subsection-title" style={{margin:0}}>Damage-type modifier vs target</h3><span className="panel-kicker">0% neutral</span></div>
            <div style={{marginTop:12}}><DamageGrid types={TYPES} group="damageMods" model={model} setType={setType} percent signed/></div>
            <p className="micro-note">Positive percent = weakness, negative percent = resistance. Modifier is applied per type after quantization; no faction or health-class lookup table is assumed.</p>
          </div>
            <details className="advanced">
            <summary data-testid="toggle-advanced-mode">Advanced modeled controls <span>{advanced?'ON':'OFF'}</span></summary>
            <div className="advanced-content">
              <div className="toggle-line"><span>Override armor multiplier</span><button type="button" className={`switch ${model.armorOverrideEnabled?'on':''}`} data-testid="toggle-armor-override" aria-label="Toggle armor mitigation override" aria-pressed={model.armorOverrideEnabled} onClick={()=>update('armorOverrideEnabled',!model.armorOverrideEnabled)} /></div>
              {model.armorOverrideEnabled && <Field label="Manual physical armor multiplier" tip="Direct multiplier applied to physical types. 1.0 = no mitigation; 0.5 = half damage."><Numeric testId="input-armor-multiplier-override" value={model.armorMultiplierOverride} min={0} onChange={(v)=>update('armorMultiplierOverride',Math.max(0,v))}/></Field>}
              <p className="micro-note">Only controls represented in this model appear here. This does not simulate status, enemy scaling, or weapon-specific mechanics.</p>
            </div>
          </details>
        </Section>
        </div>}
      </div>
      <aside className="right-stack">
        <section className="panel result-panel" aria-label="Live results">
          <div className="result-hero">
            <div className="result-label">Expected burst DPS</div><div className="result-number" data-testid="result-dps">{fmt(result.dps)}</div>
            <div className="result-foot">{model.weaponName || 'Untitled weapon'} <span style={{opacity:.55}}> / </span> {model.enemyLabel || 'Target'}</div>
            <div className="metric-row"><div className="metric"><small>Per projectile</small><strong data-testid="result-per-projectile">{fmt(result.expectedProjectile)}</strong></div><div className="metric"><small>Per trigger</small><strong data-testid="result-per-shot">{fmt(result.expectedShot)}</strong></div><div className="metric"><small>Fire rate</small><strong>{fmt(model.fireRate,2)}<small style={{display:'inline',marginLeft:4}}>HZ</small></strong></div></div>
            <button className="copy-action" data-testid="button-copy-results" onClick={copy}><Copy/>Copy results</button>
          </div>
          <details className="result-disclosure">
            <summary data-testid="toggle-crit-outcomes">Critical tier outcomes <span>Details</span></summary>
            <div className="disclosure-content">
              {result.tierRows.map((r)=><div className="tier-row" key={r.tier} data-testid={`result-crit-tier-${r.tier}`}><span className="tier-name">{r.tier===0?'Normal':'Tier '+r.tier}</span><span className="tier-prob">{pct(r.prob)}</span><span className="tier-dmg">{fmt(r.damage)} damage</span></div>)}
              <p className="micro-note">Tier multiplier = 1 + tier × (critical multiplier − 1). Expected value is probability weighted.</p>
            </div>
          </details>
          <details className="result-disclosure">
            <summary data-testid="toggle-damage-breakdown">Damage by type <span>Details</span></summary>
            <div className="disclosure-content">
              <div style={{overflowX:'auto'}}><table className="type-table"><thead><tr><th>Type</th><th>Quantized</th><th>Pre-mit.</th><th>Final</th></tr></thead><tbody>
                {result.byType.length ? result.byType.map((r)=><tr key={r.type} data-testid={`result-damage-${r.type.toLowerCase().replaceAll(' ','-')}`}><td><span className="dot" style={{display:'inline-block',marginRight:6,background:COLORS[r.type]}}/>{r.type}</td><td>{fmt(r.quantized)}</td><td>{fmt(r.pre)}</td><td><strong>{fmt(r.final)}</strong></td></tr>) : <tr><td colSpan={4}>Enter base damage to see type outcomes.</td></tr>}
              </tbody></table></div>
              <p className="micro-note">Final damage includes type modifiers, armor for non-Slash health damage, and general reduction.</p>
            </div>
          </details>
        </section>
        <details className="panel info-disclosure">
          <summary className="panel-head" data-testid="toggle-calculation-details"><span className="panel-title">Calculation details & limitations</span><span className="panel-kicker">FORMULAS · SOURCE</span></summary>
          <div className="panel-body">
            <div className="trace-list">
              <div className="trace-step"><span><strong>Base pool:</strong> {fmt(model.baseDamageMode==='total'?model.totalDamage:TYPES.reduce((s,t)=>s+Math.max(0,model.base[t]),0))} damage. Quantization scale = base / 32 = {fmt(result.scale,4)}.</span></div>
              <div className="trace-step"><span><strong>Build types:</strong> IPS values include matching physical bonus, then each physical type rounds to nearest scale step. Elemental contributions use full base × bonus and round at that same scale.</span></div>
              <div className="trace-step"><span><strong>Ordinary multipliers:</strong> × (1 + weapon bonus {pct(model.weaponBonus)}) × (1 + faction bonus {pct(model.factionBonus)}) = ×{fmt(result.regularMultiplier,4)} after quantization.</span></div>
              <div className="trace-step"><span><strong>Target modifiers:</strong> entered per-type modifiers apply independently. Non-Slash health armor multiplier = {fmt(result.armorMultiplier,4)}{model.targetLayer!=='Health'?' (not applied to shields)':model.armorOverrideEnabled?' (manual override)':` (AR ${fmt(Math.min(2700,model.armor))})`}; general DR = {fmt(Math.min(100,model.generalDR),1)}%.</span></div>
              <div className="trace-step"><span><strong>Crit expectation:</strong> chance {fmt(model.critChance,2)}% gives {result.tierRows.map(r=>`${r.tier===0?'normal':`tier ${r.tier}`} ${pct(r.prob)}`).join(' + ')}. Expected projectile = {fmt(result.expectedProjectile)}.</span></div>
              <div className="trace-step"><span><strong>Trigger / DPS:</strong> {fmt(result.expectedProjectile)} × {fmt(model.multishot)} multishot = {fmt(result.expectedShot)} per shot; × {fmt(model.fireRate)} triggers/sec = {fmt(result.dps)} burst DPS.</span></div>
            </div>
            {result.warnings.map((w,i)=><div className="warning" key={i} data-testid={`warning-${i}`}><strong>Model note.</strong> {w}</div>)}
            <div className="warning"><strong>Not modeled:</strong> status DoTs and proc inheritance, boss attenuation, body-part/headshot multipliers, falloff, melee stance/combo, Overguard, and automatic enemy type tables. DPS assumes a steady trigger cadence; reload, charge, ammo and downtime are excluded.</div>
            <div className="warning"><strong>Quantization caveat:</strong> The Wiki calculation page is actively being worked on and contains a conflicting statement about non-elemental damage bonuses vs. quantization. This bench follows the page summary rules above; treat edge-case quantization as uncertain.</div>
            <div className="source-row"><span>Enemy attributes and type modifiers are manual inputs.</span><a href="https://wiki.warframe.com/w/Damage/Calculation" target="_blank" rel="noreferrer" data-testid="link-wiki-source">Open Wiki source ↗</a></div>
          </div>
        </details>
      </aside>
    </div>
    <footer className="simple-footer"><span>Direct-hit estimate; special enemies and future patches can differ. Status effects and other complex mechanics are not modeled.</span><a href="https://wiki.warframe.com/w/Damage/Calculation" target="_blank" rel="noreferrer" data-testid="link-wiki-footer">Damage calculation Wiki ↗</a></footer>
    {toast && <div className="copy-toast" role="status" data-testid="status-copy">{toast}</div>}
  </main>;
}

function DamageGrid({types,group,model,setType,percent=false,signed=false}: {types:readonly DamageType[];group:'base'|'elementalBonus'|'damageMods';model:Model;setType:(group:'base'|'elementalBonus'|'damageMods',type:DamageType,value:number)=>void;percent?:boolean;signed?:boolean}) {
  return <div className="damage-grid">{types.map((type)=><label className="damage-cell" key={type}><span className="damage-name"><span className="dot" style={{background:COLORS[type]}}/>{type}</span><input className="input small" data-testid={`input-${group}-${type.toLowerCase().replaceAll(' ','-')}`} aria-label={`${type} ${group}`} type="number" step="any" value={model[group][type]*(percent?100:1)} onChange={(e)=>setType(group,type,clampInput(e.target.value)/(percent?100:1))}/></label>)}</div>;
}
function RoutedErrorBoundary({children}:{children:ReactNode}) { const [location]=useLocation(); return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>; }
function Router() { return <RoutedErrorBoundary><Switch><Route path="/" component={AppHome}/><Route component={NotFound}/></Switch></RoutedErrorBoundary>; }
function App() { return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/,'')}><Router/></WouterRouter><Toaster/></TooltipProvider></QueryClientProvider>; }
export default App;
