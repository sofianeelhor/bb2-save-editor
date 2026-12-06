<script lang="ts">
  import { app } from '../state.svelte';
  import { BOXES, PARTY_SLOTS, SLOTS, type Place } from '../lib/save';
  import { WALLPAPERS, formName, speciesName } from '../lib/data';
  import { levelOfMon } from '../lib/edit';
  import { showdownText } from '../lib/showdown';
  import type { Mon } from '../lib/mon';
  import Editor from './Editor.svelte';
  import Icon from './Icon.svelte';

  const save = $derived(app.save!);
  const party = $derived((app.rev, [...Array(PARTY_SLOTS).keys()].map((slot) => save.mon(-1, slot))));
  const slots = $derived((app.rev, [...Array(SLOTS).keys()].map((slot) => save.mon(app.box, slot))));
  const names = $derived((app.rev, [...Array(BOXES).keys()].map((box) => save.boxName(box))));
  const unlocked = $derived((app.rev, save.unlockedBoxes));
  const wallpaper = $derived((app.rev, save.wallpaper(app.box)));
  let dragging: Place | null = null;

  const same = (a: Place | null, b: Place) => !!a && a.box === b.box && a.slot === b.slot;

  function label(mon: Mon) {
    if (!mon.valid) return { name: 'Unreadable', gender: '', level: '', form: '' };
    if (mon.isEgg) return { name: 'Egg', gender: '', level: '', form: speciesName(mon.species) };
    return {
      name: mon.isNicknamed ? mon.nickname : speciesName(mon.species),
      gender: ['♂', '♀', ''][mon.gender],
      level: `Lv.${levelOfMon(mon)}`,
      form: formName(mon.species, mon.form),
    };
  }

  function move(from: Place, to: Place) {
    if (same(from, to)) return;
    const moved = app.run((s) => s.move(from, to));
    if (moved !== undefined) app.selected = to.box === -1 && to.slot >= save.partyCount ? { box: -1, slot: save.partyCount - 1 } : to;
  }

  function click(place: Place) {
    if (app.moving) {
      const from = app.moving;
      app.moving = null;
      move(from, place);
    } else app.selected = place;
  }

  function deleteBox() {
    const count = slots.filter(Boolean).length;
    if (!confirm(`Delete ${names[app.box]}? ${count ? `Its ${count} Pokémon go to free slots in other boxes. ` : ''}The boxes after it move up one place.`)) return;
    app.run((s) => s.deleteBox(app.box), (released) => (released ? `Box deleted. ${released} Pokémon had no free slot and were released.` : 'Box deleted.'));
    app.selected = null;
  }

  async function copyBox() {
    const text = slots.filter((m): m is Mon => !!m && m.valid).map(showdownText).filter(Boolean).join('\n\n');
    if (!text) return app.say('This box holds no Pokémon to copy.', true);
    await navigator.clipboard.writeText(text);
    app.say(`Copied ${text.split('\n\n').length} Showdown sets.`);
  }
</script>

{#snippet member(mon: Mon | null, place: Place)}
  {@const text = mon ? label(mon) : null}
  <button
    class="member"
    class:filled={!!mon}
    class:selected={same(app.selected, place)}
    class:moving={same(app.moving, place)}
    draggable={!!mon && !save.readOnly}
    ondragstart={() => (dragging = place)}
    ondragover={(e) => e.preventDefault()}
    ondrop={(e) => (e.preventDefault(), dragging && move(dragging, place), (dragging = null))}
    onclick={() => click(place)}
  >
    {#if text}
      <Icon mon={mon!} live />
      <span class="line">
        <span class="name" class:shiny={mon!.valid && mon!.isShiny}>{text.name}{mon!.valid && mon!.isShiny ? ' ★' : ''}</span>
        {#if text.gender}<span class={text.gender === '♂' ? 'male' : 'female'}>{text.gender}</span>{/if}
      </span>
      {#if mon!.valid && !mon!.isEgg && mon!.isParty}
        {@const ratio = mon!.stats[0] ? mon!.hp / mon!.stats[0] : 0}
        <span class="line hp"><span class="hptag">HP</span><span class="track"><i class:mid={ratio <= 0.5} class:low={ratio <= 0.2} style="width: {Math.round(ratio * 100)}%"></i></span></span>
        <span class="line strip"><span>{text.level}</span><span>{mon!.hp}/{mon!.stats[0]}</span></span>
      {:else}
        <span class="line strip"><span>{text.level}</span><span>{text.form}</span></span>
      {/if}
    {/if}
  </button>
{/snippet}

{#snippet slot(mon: Mon | null, place: Place)}
  {@const text = mon ? label(mon) : null}
  <button
    class="slot"
    class:filled={!!mon}
    class:selected={same(app.selected, place)}
    class:moving={same(app.moving, place)}
    title={text ? [text.name, text.form].filter(Boolean).join(' · ') : ''}
    draggable={!!mon && !save.readOnly}
    ondragstart={() => (dragging = place)}
    ondragover={(e) => e.preventDefault()}
    ondrop={(e) => (e.preventDefault(), dragging && move(dragging, place), (dragging = null))}
    onclick={() => click(place)}
  >
    {#if same(app.selected, place)}<i class="cursor"></i>{/if}
    {#if text}
      <Icon mon={mon!} />
      <span class="name" class:shiny={mon!.valid && mon!.isShiny}>{text.name}</span>
      <span class="meta">{text.level}{#if text.gender} <span class={text.gender === '♂' ? 'male' : 'female'}>{text.gender}</span>{/if}{#if mon!.valid && mon!.isShiny} <span class="shiny">★</span>{/if}</span>
    {/if}
  </button>
{/snippet}

<div class="layout">
  <div class="left">
    <section class="party">
      {#each party as mon, i}
        {@render member(mon, { box: -1, slot: i })}
      {/each}
    </section>

    <section class="pc">
      <div class="head">
        <button class="arrow" onclick={() => (app.box = (app.box + BOXES - 1) % BOXES)} aria-label="Previous box">«</button>
        <select class="pill" value={app.box} aria-label="Box" onchange={(e) => (app.box = Number(e.currentTarget.value))}>
          {#each names as name, i}
            <option value={i}>{name}{i >= unlocked ? ' (locked)' : ''}</option>
          {/each}
        </select>
        <button class="arrow" onclick={() => (app.box = (app.box + 1) % BOXES)} aria-label="Next box">»</button>
      </div>
      <div class="slots">
        {#each slots as mon, i}
          {@render slot(mon, { box: app.box, slot: i })}
        {/each}
      </div>
      {#if app.box >= unlocked}
        <p class="locked">The game shows {unlocked} boxes. A Pokémon put here opens the boxes up to {Math.min(40, (Math.floor(app.box / 8) + 1) * 8)}.</p>
      {/if}
      <div class="dock controls">
        <label><span>Name</span><input value={names[app.box]} maxlength="8" disabled={!!save.readOnly} onchange={(e) => app.run((s) => s.setBoxName(app.box, e.currentTarget.value))} /></label>
        <label>
          <span>Wallpaper</span>
          <select value={wallpaper} disabled={!!save.readOnly} onchange={(e) => app.run((s) => s.setWallpaper(app.box, Number(e.currentTarget.value)))}>
            {#each WALLPAPERS as name, i}<option value={i}>{name}</option>{/each}
          </select>
        </label>
        <label>
          <span>Swap with</span>
          <select
            value=""
            disabled={!!save.readOnly}
            onchange={(e) => {
              const other = Number(e.currentTarget.value);
              e.currentTarget.value = '';
              app.run((s) => s.swapBoxes(app.box, other), `Swapped with box ${other + 1}.`);
              app.box = other;
            }}
          >
            <option value="" disabled>Box…</option>
            {#each names as name, i}
              {#if i !== app.box}<option value={i}>{i + 1}. {name}</option>{/if}
            {/each}
          </select>
        </label>
        <div class="row buttons">
          <button onclick={copyBox}>Copy as Showdown</button>
          <button class="danger" disabled={!!save.readOnly} onclick={deleteBox}>Delete box</button>
        </div>
      </div>
    </section>
  </div>

  <section class="side">
    {#if app.selected}
      <Editor place={app.selected} />
    {:else}
      <p class="message">Pick a slot. Drag a Pokémon onto another slot to move or swap it.</p>
    {/if}
  </section>
</div>

<style>
  .layout { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 22px; align-items: start; }
  .left { display: grid; grid-template-columns: 230px 660px; gap: 18px; align-items: start; }

  .party { display: flex; flex-direction: column; gap: 8px; }
  .member {
    --cut: 10px; --edge: #fbfbfb; --fill: #3c4165;
    display: flex; flex-direction: column; justify-content: flex-end; gap: 2px; height: 80px; padding: 0 14px; text-align: left;
    filter: drop-shadow(1px 1px 0 #828282);
  }
  .member::after { box-shadow: inset 0 -22px 0 #242045; }
  .member:not(.filled) { --edge: #3c4165; --fill: #161c2c; filter: none; }
  .member:not(.filled)::after { box-shadow: none; }
  .member:hover:not(.selected) { --edge: #c3e3fb; }
  .member.selected { --edge: var(--cursor); }
  .member.moving { --edge: var(--cyan); }
  .line { display: flex; align-items: center; gap: 8px; width: 100%; white-space: nowrap; }
  .member .name { flex: 1; overflow: hidden; text-overflow: ellipsis; }
  .member :global(.icon) { position: absolute; left: 6px; top: -6px; }
  .member .line:not(.strip) { padding-left: 62px; }
  .hp { padding-left: 4px; }
  .hptag { padding: 0 5px; background: #fbfbfb; color: #282828; text-shadow: none; transform: skewX(-14deg); line-height: 14px; }
  .track { flex: 1; height: 6px; background: #282828; border: 1px solid #101010; }
  .track i { display: block; height: 100%; background: var(--hp); }
  .track i.mid { background: var(--hp-mid); }
  .track i.low { background: var(--hp-low); }
  .strip { justify-content: space-between; height: 22px; margin: 0 -2px; }
  .strip span:last-child { overflow: hidden; text-overflow: ellipsis; }

  .pc { border: 2px solid #141414; background: #3c3c3c; }
  .head { display: flex; align-items: center; gap: 8px; padding: 6px; background: #202020; }
  .arrow { --fill: #202020; --edge: #6d6d6d; --cut: 0px; padding: 2px 10px; font-size: 32px; line-height: 28px; }
  .pill {
    flex: 1; height: 34px; text-align: center; text-align-last: center; border-radius: 17px; border: 2px solid #c7c7c7; color: #383838;
    background: #dbdbdb url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='8'%3E%3Crect width='8' height='8' fill='%23dbdbdb'/%3E%3Crect width='4' height='4' fill='%23cfcfcf'/%3E%3Crect x='4' y='4' width='4' height='4' fill='%23cfcfcf'/%3E%3C/svg%3E");
  }
  .slots {
    display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; padding: 6px; border: 2px solid #141414; border-width: 2px 0;
    background: #868686 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4'%3E%3Crect width='4' height='4' fill='%23868686'/%3E%3Crect width='2' height='2' fill='%23797979'/%3E%3C/svg%3E");
  }
  .slot {
    --cut: 0px; --edge: #797979; --fill: #9e9e9e;
    display: flex; flex-direction: column; justify-content: flex-end; align-items: center; height: 108px; padding: 0 4px 4px; text-align: center; overflow: visible; min-width: 0;
  }
  .slot.filled { --edge: #141414; --fill: #3c3c3c; }
  .slot:hover:not(.selected) { --edge: #fbfbfb; }
  .slot.selected { --edge: var(--cursor); }
  .slot.selected::before { inset: -2px; }
  .slot.moving { --edge: var(--cyan); }
  .cursor {
    position: absolute; z-index: 2; left: 2px; top: -14px; width: 22px; height: 22px; background: #e81818; pointer-events: none;
    clip-path: polygon(0 100%, 0 30%, 22% 52%, 72% 2%, 98% 28%, 48% 78%, 70% 100%);
  }
  .slot > * { flex: none; }
  .slot .name, .slot .meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; line-height: 18px; }
  .slot .meta { color: #c7c7c7; }
  .locked { padding: 6px 10px; color: var(--shiny); background: #202020; }
  .controls { flex-wrap: wrap; align-items: flex-end; gap: 10px 12px; border-top: none; padding: 8px 10px 10px; }
  .controls input { width: 118px; }
  .buttons { gap: 8px; }

  @media (max-width: 1480px) { .layout { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 960px) {
    .left { grid-template-columns: minmax(0, 1fr); }
    .party { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; }
  }
  @media (max-width: 560px) {
    .party { gap: 6px 8px; }
    .member { padding: 0 8px; }
    .member :global(.icon) { left: 0; }
    .member .line:not(.strip) { padding-left: 52px; }
    .slots { gap: 2px; padding: 4px; }
    .slot { --scale: 1; height: 56px; padding: 0 0 2px; }
    .slot .name { display: none; }
  }
</style>
