<script lang="ts">
  import { app } from '../state.svelte';
  import { NATURES, abilitiesOf, abilityName, battleOnly, canHatch, formCount, formName, genderRatio, speciesName } from '../lib/data';
  import { createMon } from '../lib/create';
  import Dialog from './Dialog.svelte';
  import Picker from './Picker.svelte';
  import { SPECIES_OPTIONS } from './options';

  const save = $derived(app.save!);
  let species = $state(SPECIES_OPTIONS[0].value);
  let form = $state(0);
  let level = $state(50);
  let nature = $state(-1);
  let gender = $state(-1);
  let slot = $state(-1);
  let shiny = $state(false);
  let egg = $state(false);
  let perfect = $state(false);

  const abilities = $derived(abilitiesOf(species, form));
  const ratio = $derived(genderRatio(species));
  const hatchable = $derived(canHatch(species));
  const target = $derived.by(() => {
    const s = app.selected;
    if (s && !save.mon(s.box, s.slot)) return s.box >= 0 ? s : save.partyCount < 6 ? { box: -1, slot: save.partyCount } : save.firstEmpty();
    return save.firstEmpty();
  });

  function create() {
    if (!target) return app.say('Every box is full.', true);
    const mon = createMon(save, {
      species, form, level, shiny, egg: egg && hatchable,
      nature: nature < 0 ? undefined : nature,
      gender: gender < 0 ? undefined : gender,
      abilitySlot: slot < 0 ? undefined : slot,
      ivs: perfect ? [31, 31, 31, 31, 31, 31] : undefined,
    });
    const at = target;
    let placed = false;
    app.run((s) => (s.put(at.box, at.slot, mon), (placed = true)));
    if (!placed) return;
    app.selected = at;
    if (at.box >= 0) app.box = at.box;
    app.say(`${egg && hatchable ? 'Egg of ' : ''}${speciesName(species)} placed in ${at.box === -1 ? 'the party' : `box ${at.box + 1}, slot ${at.slot + 1}`}.`);
    app.dialog = null;
  }
</script>

<Dialog title="Create a Pokémon">
  <div class="grid">
    <label><span>Species</span><Picker options={SPECIES_OPTIONS} value={species} onpick={(id) => ((species = id), (form = 0), (slot = -1), (gender = -1))} /></label>
    {#if formCount(species) > 1}
      <label>
        <span>Form</span>
        <select bind:value={form}>
          {#each Array(formCount(species)) as _, f}
            {#if !battleOnly(species, f)}<option value={f}>{formName(species, f) || 'Normal'}</option>{/if}
          {/each}
        </select>
      </label>
    {/if}
    {#if !egg}<label><span>Level</span><input type="number" min="1" max="100" bind:value={level} /></label>{/if}
    <label>
      <span>Nature</span>
      <select bind:value={nature}>
        <option value={-1}>Random</option>
        {#each NATURES as name, i}<option value={i}>{name}</option>{/each}
      </select>
    </label>
    <label>
      <span>Ability</span>
      <select bind:value={slot}>
        <option value={-1}>Random</option>
        {#each [0, 1, 2] as s}
          {#if (s === 0 || abilities[s] !== 0) && !(s === 1 && abilities[1] === abilities[0])}
            <option value={s}>{abilityName(abilities[s])}{s === 2 ? ' (hidden)' : ''}</option>
          {/if}
        {/each}
      </select>
    </label>
    {#if ratio > 0 && ratio < 254}
      <label>
        <span>Gender</span>
        <select bind:value={gender}><option value={-1}>Random</option><option value={0}>Male</option><option value={1}>Female</option></select>
      </label>
    {/if}
  </div>
  <div class="row">
    <label class="check"><input type="checkbox" bind:checked={shiny} />Shiny</label>
    <label class="check"><input type="checkbox" bind:checked={perfect} />All IVs 31</label>
    <label class="check" title={hatchable ? '' : `${speciesName(species)} never comes from an egg.`}><input type="checkbox" bind:checked={egg} disabled={!hatchable} />As an egg of its first form</label>
  </div>
  <p class="muted">
    {#if target}Goes to {target.box === -1 ? 'the party' : `box ${target.box + 1}, slot ${target.slot + 1}`}. Met in a faraway place today, in a Poké Ball, with {save.trainerName} as its trainer.{:else}Every box is full.{/if}
  </p>
  <div class="row"><span class="spacer"></span><button class="primary" disabled={!target} onclick={create}>Create</button></div>
</Dialog>

<style>
  p { margin: 0; }
</style>
