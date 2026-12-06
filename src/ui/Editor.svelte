<script lang="ts">
  import { app, download } from '../state.svelte';
  import type { Place } from '../lib/save';
  import type { Mon } from '../lib/mon';
  import {
    LANGUAGES, MARKINGS, NATURES, RIBBONS, STATS, VERSIONS, abilityName, baseStats, battleOnly, formCount, formName, genderRatio, growth,
    hatchCycles, maxPp, moveType, speciesName, types, TYPES,
  } from '../lib/data';
  import {
    abilitySlots, changeSpecies, heal, levelFor, levelOfMon, pokerusStatus, setAbilitySlot, setForm, setGender, setLevel, setMoves, setNickname,
    setPid, setPokerus, setPpUps, setTrainerIds, shownAbilitySlot, shownStats,
  } from '../lib/edit';
  import { eggCycles, eggMoveChoices, hatch, makeEgg, makeEggRefusal, setEggMoves } from '../lib/eggs';
  import { exportRecord } from '../lib/pk5';
  import { showdownText } from '../lib/showdown';
  import { expAt, natureEffect } from '../lib/stats';
  import Icon from './Icon.svelte';
  import Picker from './Picker.svelte';
  import { BALL_OPTIONS, ITEM_OPTIONS, LOCATION_OPTIONS, MOVE_OPTIONS, SPECIES_OPTIONS } from './options';

  let { place }: { place: Place } = $props();
  const save = $derived(app.save!);
  const mon = $derived((app.rev, save.mon(place.box, place.slot)));
  const locked = $derived(!!save.readOnly);
  const PAGES = [['summary', 'Summary'], ['stats', 'Stats'], ['moves', 'Moves'], ['origin', 'Origin'], ['ribbons', 'Ribbons']] as const;
  type Page = (typeof PAGES)[number][0];
  let tab = $state<Page>('summary');
  const turn = (step: number) => (tab = PAGES[(PAGES.findIndex(([k]) => k === tab) + step + PAGES.length) % PAGES.length][0]);
  const STAT_NAMES = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
  const TYPE_TAGS = ['Normal', 'Fight', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electr', 'Psychc', 'Ice', 'Dragon', 'Dark', 'Fairy'];

  const edit = (change: (m: Mon) => void, done?: string) => app.run((s) => s.update(place.box, place.slot, change), done);
  const notes = (change: (m: Mon) => string[]) => {
    let said: string[] = [];
    edit((m) => (said = change(m)));
    if (said.length) app.say(said.join(' '));
  };
  const int = (e: Event, min: number, max: number) => Math.min(Math.max(Math.round(Number((e.currentTarget as HTMLInputElement).value) || 0), min), max);
  const where = $derived(place.box === -1 ? `Party ${place.slot + 1}` : `Box ${place.box + 1} · slot ${place.slot + 1}`);

  function changeTo(m: Mon, species: number) {
    const level = levelOfMon(m);
    changeSpecies(m, species, 0);
    if (levelFor(species, m.exp) !== level) m.exp = expAt(growth(species), level);
  }

  async function copyShowdown(m: Mon) {
    await navigator.clipboard.writeText(showdownText(m));
    app.say('Showdown set copied.');
  }

  function release() {
    if (confirm(`Release ${mon!.isEgg ? 'this egg' : speciesName(mon!.species)}? Undo brings it back until the save is written.`)) {
      app.run((s) => s.release(place.box, place.slot), 'Released.');
      app.selected = null;
    }
  }

  function toggleEggMove(m: Mon, index: number, move: number) {
    const moves = [...m.moves];
    moves[index] = move;
    app.run((s) => setEggMoves(s, place.box, place.slot, moves));
  }
</script>

{#snippet bar()}
  <div class="titlebar">
    <span class="where">{where}</span>
    <span class="spacer"></span>
    {#if mon?.valid}
      <div class="pager">
        <button class="arrow" onclick={() => turn(-1)} aria-label="Previous page">«</button>
        {#each PAGES as [key, name]}
          <button class:on={tab === key} onclick={() => (tab = key)}>{name}</button>
        {/each}
        <button class="arrow" onclick={() => turn(1)} aria-label="Next page">»</button>
      </div>
    {/if}
  </div>
{/snippet}

{#if !mon}
  <div class="editor screen">
    {@render bar()}
    <div class="body">
      <p class="message">This slot is empty.</p>
      <div class="row">
        <button class="primary" disabled={locked} onclick={() => (app.dialog = 'create')}>Create a Pokémon here</button>
        <button disabled={locked} onclick={() => (app.dialog = 'import')}>Import here</button>
      </div>
    </div>
  </div>
{:else if !mon.valid}
  <div class="editor screen">
    {@render bar()}
    <div class="body">
      <p class="message error">This record does not read as a Pokémon (bad checksum or unknown species). It is left as it is.</p>
      <div class="row"><button class="danger" disabled={locked} onclick={release}>Release</button></div>
    </div>
  </div>
{:else}
  {@const m = mon}
  {@const ratio = genderRatio(m.species)}
  {@const stats = shownStats(m)}
  {@const level = levelOfMon(m)}
  {@const nature = natureEffect(m.nature)}
  <div class="editor screen">
    {@render bar()}
    <div class="body">
      <div class="top">
        <Icon mon={m} />
        <div class="ident">
          <div class="line">
            <span class="name">{m.isEgg ? 'Egg' : m.isNicknamed ? m.nickname : speciesName(m.species)}</span>
            {#if !m.isEgg && m.gender < 2}<span class={m.gender ? 'female' : 'male'}>{m.gender ? '♀' : '♂'}</span>{/if}
            {#if m.isShiny}<span class="star">★</span>{/if}
          </div>
          <div class="line">
            <span>{m.isEgg ? speciesName(m.species) : `Lv. ${level}`}</span>
            {#if !m.isEgg && m.isNicknamed}<span class="species">{speciesName(m.species)}</span>{/if}
          </div>
        </div>
        <div class="types">
          {#each types(m.species, m.form) as t}<span class="tag t{t}">{TYPE_TAGS[t]}</span>{/each}
        </div>
      </div>

      <div class="row actions">
        {#if m.isEgg}
          <button disabled={locked} onclick={() => app.run((s) => hatch(s, place.box, place.slot), (t) => t)}>Hatch now</button>
        {:else}
          <button disabled={locked} onclick={() => (app.dialog = 'evolve')}>Evolve…</button>
          <button
            disabled={locked || !!makeEggRefusal(save, m, place.box, place.slot)}
            title={makeEggRefusal(save, m, place.box, place.slot) ?? ''}
            onclick={() => confirm('Turn it into an egg of its first form? Level, moves, EVs and held item are reset.') && app.run((s) => makeEgg(s, place.box, place.slot), (t) => t)}
          >Make egg</button>
          <button disabled={locked} onclick={() => edit(heal, 'Healed.')}>Heal</button>
        {/if}
        <button disabled={locked} onclick={() => ((app.moving = place), app.say('Pick the slot to move it to.'))}>Move</button>
        <button onclick={() => { const f = exportRecord(m); download(f.bytes, f.name); }}>Export</button>
        {#if !m.isEgg}<button onclick={() => copyShowdown(m)}>Showdown</button>{/if}
        <button class="danger" disabled={locked} onclick={release}>Release</button>
      </div>

      <fieldset disabled={locked}>
        {#if tab === 'summary'}
          <div class="cols">
            <div class="sheet">
              <span class="key">Species</span>
              <div class="value wide"><Picker options={SPECIES_OPTIONS} value={m.species} onpick={(id) => edit((x) => changeTo(x, id))} /></div>
              {#if formCount(m.species) > 1}
                <span class="key">Form</span>
                <div class="value">
                  <select value={m.form} onchange={(e) => notes((x) => setForm(x, Number(e.currentTarget.value)))}>
                    {#each Array(formCount(m.species)) as _, f}
                      <option value={f}>{formName(m.species, f) || 'Normal'}{battleOnly(m.species, f) ? ' (battle only)' : ''}</option>
                    {/each}
                  </select>
                </div>
              {/if}
              {#if !m.isEgg}
                <span class="key">Nickname</span>
                <div class="value"><input value={m.nickname} maxlength="10" onchange={(e) => edit((x) => setNickname(x, e.currentTarget.value))} /></div>
                <span class="key">Level</span>
                <div class="value"><input type="number" min="1" max="100" value={level} onchange={(e) => edit((x) => setLevel(x, int(e, 1, 100)))} /></div>
                <span class="key">EXP</span>
                <div class="value"><input class="exp" type="number" min="0" value={m.exp} onchange={(e) => edit((x) => (x.exp = int(e, 0, expAt(growth(x.species), 100))))} /></div>
              {/if}
              <span class="key">Nature</span>
              <div class="value">
                <select value={m.nature} onchange={(e) => edit((x) => (x.nature = Number(e.currentTarget.value)))}>
                  {#each NATURES as name, i}<option value={i}>{name}</option>{/each}
                </select>
              </div>
              <span class="key">Ability</span>
              <div class="value">
                <select value={abilitySlots(m).some((a) => a.ability === m.ability) ? shownAbilitySlot(m) : -1} onchange={(e) => edit((x) => setAbilitySlot(x, Number(e.currentTarget.value)))}>
                  {#each abilitySlots(m) as a}
                    <option value={a.slot}>{abilityName(a.ability)} ({a.slot === 2 ? 'hidden' : a.slot + 1})</option>
                  {/each}
                  {#if !abilitySlots(m).some((a) => a.ability === m.ability)}<option value={-1} disabled>{abilityName(m.ability)} (not its own)</option>{/if}
                </select>
              </div>
              <span class="key">Gender</span>
              <div class="value">
                {#if ratio === 0 || ratio >= 254}
                  <span>{['Male', 'Female', 'Genderless'][m.gender]}</span>
                {:else}
                  <select value={m.gender} onchange={(e) => edit((x) => setGender(x, Number(e.currentTarget.value)))}>
                    <option value={0}>Male</option><option value={1}>Female</option>
                  </select>
                {/if}
              </div>
            </div>

            <div class="sheet">
              <span class="key">Held item</span>
              <div class="value wide"><Picker options={ITEM_OPTIONS} value={m.item} onpick={(id) => edit((x) => (x.item = id))} /></div>
              {#if m.isEgg}
                <span class="key">Egg cycles</span>
                <div class="value">
                  <input type="number" min="0" max={Math.max(m.friendship, hatchCycles(m.species))} value={m.friendship} onchange={(e) => edit((x) => (x.friendship = int(e, 0, Math.max(x.friendship, hatchCycles(x.species)))))} />
                  <span>≈{eggCycles(m).steps} steps</span>
                </div>
              {:else}
                <span class="key">Friendship</span>
                <div class="value"><input type="number" min="0" max="255" value={m.friendship} onchange={(e) => edit((x) => (x.friendship = int(e, 0, 255)))} /></div>
              {/if}
              <span class="key">Pokérus</span>
              <div class="value">
                <select value={pokerusStatus(m)} onchange={(e) => edit((x) => setPokerus(x, e.currentTarget.value as 'none'))}>
                  <option value="none">None</option><option value="infected">Infected</option><option value="cured">Cured</option>
                </select>
              </div>
              <span class="key">Language</span>
              <div class="value">
                <select value={m.language} onchange={(e) => edit((x) => (x.language = Number(e.currentTarget.value)))}>
                  {#each LANGUAGES as [id, name]}<option value={id}>{name}</option>{/each}
                </select>
              </div>
              <span class="key">PID</span>
              <div class="value">
                <input class="pid" value={m.pid.toString(16).toUpperCase().padStart(8, '0')} maxlength="8" onchange={(e) => {
                  const pid = parseInt(e.currentTarget.value, 16);
                  if (Number.isNaN(pid)) return app.say('A PID is 8 hexadecimal digits.', true);
                  notes((x) => setPid(x, pid));
                }} />
              </div>
              <span class="key">Shiny</span>
              <div class="value"><input type="checkbox" aria-label="Shiny" checked={m.isShiny} onchange={(e) => edit((x) => x.setShiny(e.currentTarget.checked))} /></div>
              <span class="key">Fateful</span>
              <div class="value"><input type="checkbox" aria-label="Fateful encounter" checked={m.fateful} onchange={(e) => edit((x) => (x.fateful = e.currentTarget.checked))} /></div>
              <span class="key">Markings</span>
              <div class="value marks">
                {#each MARKINGS as mark, i}
                  <button class="mark" class:lit={(m.markings >> i) & 1} onclick={() => edit((x) => (x.markings ^= 1 << i))}>{mark}</button>
                {/each}
              </div>
              {#if m.isParty && !m.isEgg}
                <span class="key">HP</span>
                <div class="value">
                  <input type="number" min="0" max={m.stats[0]} value={m.hp} onchange={(e) => edit((x) => (x.hp = int(e, 0, x.stats[0])))} />
                  <span>/ {m.stats[0]}{m.status ? ' · has a status condition' : ''}</span>
                </div>
              {/if}
            </div>
          </div>
        {:else if tab === 'stats'}
          {@const total = m.evs.reduce((a, b) => a + b, 0)}
          <table class="stats">
            <thead><tr><th></th><th>Base</th><th>IV</th><th>EV</th><th>Stat</th></tr></thead>
            <tbody>
              {#each STATS as _, i}
                <tr>
                  <th class:up={nature.up !== nature.down && nature.up === i} class:down={nature.up !== nature.down && nature.down === i}>{STAT_NAMES[i]}</th>
                  <td>{baseStats(m.species, m.form)[i]}</td>
                  <td><input type="number" min="0" max="31" value={m.ivs[i]} onchange={(e) => edit((x) => { const v = x.ivs; v[i] = int(e, 0, 31); x.ivs = v; })} /></td>
                  <td><input type="number" min="0" max="255" value={m.evs[i]} onchange={(e) => edit((x) => { const v = x.evs; v[i] = int(e, 0, 255); x.evs = v; })} /></td>
                  <td class="stat">{stats[i]}</td>
                </tr>
              {/each}
              <tr>
                <th>Total</th>
                <td></td>
                <td></td>
                <td class:over={total > 510}>{total}/510</td>
                <td></td>
              </tr>
            </tbody>
          </table>
          <div class="row">
            <button onclick={() => edit((x) => (x.ivs = [31, 31, 31, 31, 31, 31]))}>All IVs 31</button>
            <button onclick={() => edit((x) => (x.evs = [0, 0, 0, 0, 0, 0]))}>Clear EVs</button>
          </div>
        {:else if tab === 'moves'}
          {@const eggOptions = m.isEgg ? eggMoveChoices(m).map((c) => ({ value: c.move, label: `${c.name} (${c.source})` })) : []}
          <div class="moves">
            {#each m.moves as move, i}
              <div class="move">
                <div class="line">
                  {#if move}<span class="tag t{moveType(move)}">{TYPE_TAGS[moveType(move)]}</span>{:else}<span class="tag none">—</span>{/if}
                  <div class="pick">
                    {#if m.isEgg}
                      <Picker options={[{ value: 0, label: '(none)' }, ...eggOptions]} value={move} onpick={(id) => toggleEggMove(m, i, id)} />
                    {:else}
                      <Picker options={MOVE_OPTIONS} value={move} onpick={(id) => edit((x) => { const w: (number | undefined)[] = [undefined, undefined, undefined, undefined]; w[i] = id; setMoves(x, w); })} />
                    {/if}
                  </div>
                </div>
                <div class="line pp">
                  <span>PP</span>
                  <input type="number" min="0" max={maxPp(move, m.ppUps[i])} value={m.pp[i]} disabled={!move} aria-label="PP" onchange={(e) => edit((x) => { const p = x.pp; p[i] = int(e, 0, maxPp(x.moves[i], x.ppUps[i])); x.pp = p; })} />
                  <span>/ {maxPp(move, m.ppUps[i])}</span>
                  <span class="spacer"></span>
                  <span>PP Ups</span>
                  <select value={m.ppUps[i]} disabled={!move} aria-label="PP Ups" onchange={(e) => edit((x) => setPpUps(x, i, Number(e.currentTarget.value)))}>
                    {#each [0, 1, 2, 3] as n}<option value={n}>{n}</option>{/each}
                  </select>
                </div>
              </div>
            {/each}
          </div>
          <div class="row">
            <button onclick={() => edit((x) => { x.ppUps = x.moves.map((mv) => (mv ? 3 : 0)); x.pp = x.moves.map((mv) => maxPp(mv, 3)); })}>All PP Ups</button>
            <button onclick={() => edit((x) => (x.pp = x.moves.map((mv, j) => maxPp(mv, x.ppUps[j]))))}>Refill PP</button>
          </div>
        {:else if tab === 'origin'}
          <div class="cols">
            <div class="sheet">
              <span class="key">Trainer</span>
              <div class="value"><input value={m.otName} maxlength="7" onchange={(e) => edit((x) => (x.otName = e.currentTarget.value.trim() || x.otName))} /></div>
              <span class="key">Gender</span>
              <div class="value">
                <select value={m.otGender} onchange={(e) => edit((x) => (x.otGender = Number(e.currentTarget.value)))}><option value={0}>Male</option><option value={1}>Female</option></select>
              </div>
              <span class="key">Trainer ID</span>
              <div class="value"><input type="number" min="0" max="65535" value={m.tid} onchange={(e) => edit((x) => setTrainerIds(x, int(e, 0, 65535), x.sid))} /></div>
              <span class="key">Secret ID</span>
              <div class="value"><input type="number" min="0" max="65535" value={m.sid} onchange={(e) => edit((x) => setTrainerIds(x, x.tid, int(e, 0, 65535)))} /></div>
              <span class="key">Game</span>
              <div class="value">
                <select value={m.version} onchange={(e) => edit((x) => (x.version = Number(e.currentTarget.value)))}>
                  {#each VERSIONS as [id, name]}<option value={id}>{name}</option>{/each}
                  {#if !VERSIONS.some(([id]) => id === m.version)}<option value={m.version}>Game {m.version}</option>{/if}
                </select>
              </div>
              <span class="key">Ball</span>
              <div class="value">
                <select value={m.ball} onchange={(e) => edit((x) => (x.ball = Number(e.currentTarget.value)))}>
                  {#each BALL_OPTIONS as o}<option value={o.value}>{o.label}</option>{/each}
                </select>
              </div>
            </div>
            <div class="sheet">
              <span class="key">Met at</span>
              <div class="value wide"><Picker options={LOCATION_OPTIONS} value={m.metLocation} onpick={(id) => edit((x) => (x.metLocation = id))} /></div>
              <span class="key">Met on</span>
              <div class="value"><input type="date" value={m.metDate} onchange={(e) => edit((x) => (x.metDate = e.currentTarget.value))} /></div>
              <span class="key">Met level</span>
              <div class="value"><input type="number" min="0" max="100" value={m.metLevel} onchange={(e) => edit((x) => (x.metLevel = int(e, 0, 100)))} /></div>
              <span class="key">Egg from</span>
              <div class="value wide"><Picker options={LOCATION_OPTIONS} value={m.eggLocation} onpick={(id) => edit((x) => (x.eggLocation = id))} /></div>
              <span class="key">Egg on</span>
              <div class="value"><input type="date" value={m.eggDate} onchange={(e) => edit((x) => (x.eggDate = e.currentTarget.value))} /></div>
            </div>
          </div>
          <div class="row">
            <button
              disabled={m.otName === save.trainerName && m.tid === save.tid && m.sid === save.sid && m.otGender === save.trainerGender}
              onclick={() => edit((x) => { x.otName = save.trainerName; x.otGender = save.trainerGender; setTrainerIds(x, save.tid, save.sid); }, `${save.trainerName} is now its original trainer.`)}
            >Make {save.trainerName} its trainer</button>
          </div>
        {:else}
          {#each [...new Set(RIBBONS.map((r) => r.group))] as group}
            <h3>{group}</h3>
            <div class="ribbons">
              {#each RIBBONS.filter((r) => r.group === group) as r}
                <label class="check"><input type="checkbox" checked={m.ribbon(r.offset, r.bit)} onchange={(e) => edit((x) => x.setRibbon(r.offset, r.bit, e.currentTarget.checked))} />{r.name}</label>
              {/each}
            </div>
          {/each}
          <div class="row">
            <button onclick={() => edit((x) => RIBBONS.forEach((r) => x.setRibbon(r.offset, r.bit, true)))}>All ribbons</button>
            <button onclick={() => edit((x) => RIBBONS.forEach((r) => x.setRibbon(r.offset, r.bit, false)))}>No ribbons</button>
          </div>
        {/if}
      </fieldset>
    </div>
  </div>
{/if}

<style>
  .body { padding: 14px 16px 18px; display: flex; flex-direction: column; gap: 14px; }
  .where { white-space: nowrap; }
  .top { display: flex; align-items: flex-start; gap: 14px; flex-wrap: wrap; }
  .ident {
    flex: 1; min-width: min(260px, 100%); max-width: 420px; padding: 6px 26px 6px 12px; background: var(--sheet); color: var(--sheet-ink); text-shadow: 1px 1px 0 var(--sheet-shadow);
    clip-path: polygon(0 0, 100% 0, 100% 100%, 12px 100%, 0 calc(100% - 12px));
  }
  .ident .line { display: flex; gap: 10px; align-items: center; min-height: 22px; }
  .ident .name { flex: 1; }
  .ident .species { color: #8a8a92; text-shadow: none; }
  .ident .male { color: #1079d3; text-shadow: 1px 1px 0 #9ac3eb; }
  .ident .female { color: #e32020; text-shadow: 1px 1px 0 #f3a2a2; }
  .star { color: #e32020; text-shadow: none; }
  .types { display: flex; gap: 6px; padding-top: 4px; }
  .actions { gap: 8px; }
  fieldset { border: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(330px, 100%), 1fr)); gap: 14px; align-items: start; }
  .sheet { --labels: 118px; }
  .value.wide > :global(.picker) { flex: 1; }
  .value input:not([type]) { width: 170px; }
  .exp { width: 110px; }
  .pid { width: 110px; font-variant-numeric: tabular-nums; }
  .marks { gap: 3px; flex-wrap: nowrap; }
  .mark { --cut: 0px; --fill: #eef2f5; --edge: #9aa2ae; color: #b4bcc4; text-shadow: none; padding: 0 4px; }
  .mark.lit { color: #383838; }

  .stats { width: min(100%, 560px); }
  .stats th, .stats td { padding: 3px 10px; }
  .stats thead th { color: #a2aab6; text-align: right; }
  .stats tbody th { text-align: right; white-space: nowrap; }
  .stats tbody th::before { content: '• '; color: #8a929e; text-shadow: none; }
  .stats th.up { color: #fbaab2; }
  .stats th.down { color: #a2b2fb; }
  .stats td { background: var(--sheet); color: var(--sheet-ink); text-shadow: 1px 1px 0 var(--sheet-shadow); border-bottom: 2px solid #eef3f7; text-align: right; }
  .stats td.stat { color: #242c41; }
  .stats td.over { color: #e32020; }
  .stats input { width: 64px; text-align: right; }

  .moves { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(330px, 100%), 1fr)); gap: 8px 14px; }
  .move {
    --c: 18px; position: relative; isolation: isolate; display: flex; flex-direction: column; gap: 4px; padding: 6px 28px; min-width: 0;
  }
  .move:focus-within { z-index: 5; }
  .move::before, .move::after {
    content: ''; position: absolute; z-index: -1;
    clip-path: polygon(var(--c) 0, calc(100% - var(--c)) 0, 100% 50%, calc(100% - var(--c)) 100%, var(--c) 100%, 0 50%);
  }
  .move::before { inset: 0; background: #c369f3; box-shadow: none; }
  .move::after { inset: 2px; background: #303030; }
  .move .line { display: flex; align-items: center; gap: 8px; }
  .move .pick { flex: 1; min-width: 0; }
  .move :global(.picker input) { background: transparent; border-color: transparent; color: var(--ink); text-shadow: 1px 1px 0 #5a5a5a; }
  .move :global(.picker input:focus) { background: #fff; color: #383838; text-shadow: none; border-color: var(--blue); }
  .tag.none { background: #494949; color: #9a9a9a; text-shadow: none; }
  .pp { padding-left: 68px; }
  .pp input { width: 56px; }
  .pp span { white-space: nowrap; }

  h3 { margin-top: 4px; }
  .ribbons { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 6px 14px; }
  @media (max-width: 560px) {
    .body { padding: 10px 8px 14px; }
    .stats th, .stats td { padding: 3px 4px; }
    .stats tbody th::before { content: none; }
    .stats input { width: 46px; }
    .move { padding: 6px 20px; }
    .pp { padding-left: 0; }
  }
</style>
