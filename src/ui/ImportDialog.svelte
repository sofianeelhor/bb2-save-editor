<script lang="ts">
  import { app } from '../state.svelte';
  import type { Place } from '../lib/save';
  import type { Mon } from '../lib/mon';
  import { speciesName } from '../lib/data';
  import { importRecord } from '../lib/pk5';
  import { monFromSet, parseSets } from '../lib/showdown';
  import Dialog from './Dialog.svelte';

  const save = $derived(app.save!);
  let text = $state('');
  let report = $state<string[]>([]);

  function places(count: number): Place[] {
    const out: Place[] = [];
    const s = app.selected;
    let party = s?.box === -1 && !save.mon(-1, s.slot) ? 6 - save.partyCount : 0;
    let from: Place = s && s.box >= 0 && !save.mon(s.box, s.slot) ? { box: s.box, slot: s.slot - 1 } : { box: 0, slot: -1 };
    while (out.length < count) {
      if (party > 0) {
        out.push({ box: -1, slot: 6 - party });
        party--;
        continue;
      }
      const next = save.firstEmpty(from);
      if (!next) break;
      out.push(next);
      from = next;
    }
    return out;
  }

  function place(mons: { mon: Mon; notes: string[]; name: string }[], errors: string[]) {
    const targets = places(mons.length);
    const lines = [...errors];
    app.run((s) => {
      mons.forEach(({ mon, notes, name }, i) => {
        const at = targets[i];
        if (!at) return lines.push(`${name}: every box is full.`);
        s.put(at.box, at.slot, mon);
        lines.push(`${name} → ${at.box === -1 ? 'party' : `box ${at.box + 1}, slot ${at.slot + 1}`}${notes.length ? `. ${notes.join(' ')}` : ''}`);
      });
    });
    if (targets[0]) {
      app.selected = targets[0];
      if (targets[0].box >= 0) app.box = targets[0].box;
    }
    report = lines;
  }

  async function files(list: FileList | null) {
    if (!list?.length) return;
    const mons = [];
    const errors = [];
    for (const file of list) {
      try {
        const { mon, notes } = importRecord(new Uint8Array(await file.arrayBuffer()), file.name);
        mons.push({ mon, notes, name: speciesName(mon.species) });
      } catch (error) {
        errors.push((error as Error).message);
      }
    }
    place(mons, errors);
  }

  function showdown() {
    const { sets, errors } = parseSets(text);
    if (!sets.length && !errors.length) return;
    place(sets.map((set) => ({ mon: monFromSet(save, set), notes: set.notes, name: speciesName(set.species) })), errors);
  }
</script>

<Dialog title="Import Pokémon" wide>
  <label>
    <span>.pk5 or .pk5bb2 files</span>
    <input type="file" accept=".pk5,.pk5bb2" multiple onchange={(e) => files(e.currentTarget.files)} />
  </label>
  <label>
    <span>Showdown sets</span>
    <textarea rows="9" bind:value={text} placeholder={'Lucario @ Life Orb\nAbility: Inner Focus\nLevel: 50\nJolly Nature\n- Close Combat'}></textarea>
  </label>
  <div class="row"><span class="spacer"></span><button class="primary" disabled={!text.trim()} onclick={showdown}>Import sets</button></div>
  {#if report.length}
    <ul>{#each report as line}<li>{line}</li>{/each}</ul>
  {/if}
</Dialog>

<style>
  ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
</style>
