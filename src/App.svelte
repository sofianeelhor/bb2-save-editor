<script lang="ts">
  import { app, type Tab } from './state.svelte';
  import Boxes from './ui/Boxes.svelte';
  import Bag from './ui/Bag.svelte';
  import Trainer from './ui/Trainer.svelte';
  import Dex from './ui/Dex.svelte';
  import Daycare from './ui/Daycare.svelte';
  import CreateDialog from './ui/CreateDialog.svelte';
  import EvolveDialog from './ui/EvolveDialog.svelte';
  import ImportDialog from './ui/ImportDialog.svelte';
  import BatchDialog from './ui/BatchDialog.svelte';
  import LivingDexDialog from './ui/LivingDexDialog.svelte';
  import SortDialog from './ui/SortDialog.svelte';
  import Support from './ui/Support.svelte';

  const TABS: [Tab, string][] = [['boxes', 'Boxes'], ['bag', 'Bag'], ['trainer', 'Trainer'], ['dex', 'Pokédex'], ['daycare', 'Day Care']];
  const PKFORGE = 'https://github.com/sofianeelhor/PKForge';
  let input: HTMLInputElement;
  let over = $state(false);
  let page = $state(location.hash);
  const dirty = $derived((app.rev, !!app.save?.dirty));
  const canUndo = $derived((app.rev, !!app.save?.canUndo));

  async function open() {
    if (!(await app.pick())) input.click();
  }

  function keys(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || !app.save) return;
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (e.key === 's') {
      e.preventDefault();
      if (dirty) app.write();
    } else if (e.key === 'z' && !e.shiftKey && !typing) {
      e.preventDefault();
      app.undo();
    }
  }

  function navigate() {
    page = location.hash;
    scrollTo(0, 0);
  }

  function leave() {
    history.replaceState(null, '', location.pathname + location.search);
    navigate();
  }

  function drop(e: DragEvent) {
    over = false;
    const file = e.dataTransfer?.files[0];
    if (!file) return;
    e.preventDefault();
    app.load(file);
  }
</script>

<svelte:window
  onhashchange={navigate}
  onkeydown={keys}
  onbeforeunload={(e) => dirty && e.preventDefault()}
  ondragover={(e) => e.dataTransfer?.types.includes('Files') && (e.preventDefault(), (over = true))}
  ondragleave={() => (over = false)}
  ondrop={drop}
/>

<input bind:this={input} type="file" accept=".sav,.dsv" hidden onchange={(e) => e.currentTarget.files?.[0] && app.load(e.currentTarget.files[0])} />

<header class="dock top">
  <span class="brand">Boundless Black 2 Save Editor</span>
  {#if app.save}
    <span class="file">{app.save.name}</span>
    {#if dirty}<span class="unsaved">Unsaved changes</span>{/if}
  {/if}
  <span class="spacer"></span>
  {#if app.save}
    <button disabled={!canUndo} onclick={() => app.undo()} title="Ctrl+Z">Undo</button>
    <button class="primary" disabled={!dirty || app.busy || !!app.save.readOnly} onclick={() => app.write()} title="Ctrl+S">
      {app.canWriteInPlace ? 'Save' : 'Download save'}
    </button>
  {/if}
  <button onclick={open} disabled={app.busy}>Open…</button>
</header>

{#if page === '#support'}
  <main><Support onclose={leave} /></main>
{:else if app.save}
  <nav class="menu">
    {#each TABS as [key, name]}
      <button class:on={app.tab === key} onclick={() => (app.tab = key)}>{name}</button>
    {/each}
    {#if app.tab === 'boxes'}
      <span class="spacer"></span>
      <div class="row tools">
        <button disabled={!!app.save.readOnly} onclick={() => (app.dialog = 'create')}>Create</button>
        <button disabled={!!app.save.readOnly} onclick={() => (app.dialog = 'import')}>Import</button>
        <button disabled={!!app.save.readOnly} onclick={() => (app.dialog = 'batch')}>Edit many</button>
        <button disabled={!!app.save.readOnly} onclick={() => (app.dialog = 'sort')}>Sort</button>
        <button disabled={!!app.save.readOnly} onclick={() => (app.dialog = 'livingdex')}>Living dex</button>
      </div>
    {/if}
  </nav>
  {#if app.save.readOnly}
    <p class="message error banner">Read-only. {app.save.readOnly}</p>
  {/if}
  <main>
    {#if app.tab === 'boxes'}<Boxes />{:else if app.tab === 'bag'}<Bag />{:else if app.tab === 'trainer'}<Trainer />{:else if app.tab === 'dex'}<Dex />{:else}<Daycare />{/if}
  </main>
{:else}
  <main class="start">
    <div class="message welcome" class:over>
      <p>Open a Pokémon Boundless Black 2 save (.sav or .dsv).</p>
      <button class="primary" onclick={open} disabled={app.busy}>Open a save…</button>
    </div>
  </main>
{/if}

<footer>
  <a class="promo" href={PKFORGE} target="_blank" rel="noreferrer">Android Bank and save editor: use <b>PKForge</b></a>
  <div class="links"><span>Back up the save before editing.</span><a href="#support">Support</a></div>
</footer>

{#if app.notice}
  <div class="message notice" class:error={app.notice.error} role="status">{app.notice.text}</div>
{/if}

{#if app.save && app.dialog === 'create'}<CreateDialog />{/if}
{#if app.save && app.dialog === 'evolve' && app.selected}<EvolveDialog />{/if}
{#if app.save && app.dialog === 'import'}<ImportDialog />{/if}
{#if app.save && app.dialog === 'batch'}<BatchDialog />{/if}
{#if app.save && app.dialog === 'livingdex'}<LivingDexDialog />{/if}
{#if app.save && app.dialog === 'sort'}<SortDialog />{/if}

<style>
  .top { position: sticky; top: 0; z-index: 30; flex-wrap: wrap; gap: 8px 12px; padding: 6px 14px; border-top: none; border-bottom: 2px solid #3c3c3c; }
  .brand {
    padding: 6px 12px 3px; background: var(--cyan); border: 2px solid #101010; box-shadow: inset 0 4px 0 var(--cyan-dark);
    color: #515151; text-shadow: 1px 1px 0 #a2e3eb; text-transform: uppercase; white-space: nowrap;
  }
  .file { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .unsaved { color: var(--shiny); white-space: nowrap; }
  .menu { display: flex; align-items: flex-end; gap: 8px; padding: 16px 18px 6px; flex-wrap: wrap; }
  .menu > button {
    min-width: 132px; padding: 16px 18px 7px; text-align: left; text-transform: uppercase; letter-spacing: 1px; --edge: #9a9a9a; --fill: #202020;
  }
  .menu > button::before { clip-path: polygon(0 10px, 10px 0, 48px 0, 58px 10px, 100% 10px, 100% 100%, 0 100%); }
  .menu > button::after { clip-path: polygon(0 9px, 9px 0, 47px 0, 57px 9px, 100% 9px, 100% 100%, 0 100%); inset: 2px; }
  .menu > button.on { --fill: var(--cyan); --edge: #fbfbfb; }
  .tools { gap: 8px; }
  main { padding: 12px 18px; }
  main { flex: 1; }
  .start { display: flex; align-items: center; justify-content: center; }
  .welcome { max-width: 520px; display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; }
  .welcome.over { box-shadow: 0 0 0 2px #fbfbfb, 0 0 0 4px var(--cyan); }
  .banner { margin: 8px 18px 0; }
  footer { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 18px 18px 28px; color: #6d7a8a; text-shadow: none; text-align: center; }
  .promo { position: relative; isolation: isolate; padding: 7px 18px; color: var(--ink); text-shadow: 1px 1px 0 var(--ink-shadow); text-decoration: none; }
  .promo::before, .promo::after {
    content: ''; position: absolute; z-index: -1;
    clip-path: polygon(var(--cut) 0, 100% 0, 100% calc(100% - var(--cut)), calc(100% - var(--cut)) 100%, 0 100%, 0 var(--cut));
  }
  .promo::before { inset: 0; background: var(--cyan); }
  .promo::after { inset: 2px; background: #10303a; }
  .promo:hover::before { background: #fbfbfb; }
  .promo b { color: var(--cyan); }
  .links { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 18px; }
  @media (max-width: 560px) {
    main { padding: 10px 8px; }
    .menu { padding: 12px 8px 6px; gap: 6px; }
    .menu > button { min-width: 86px; padding: 14px 10px 6px; }
    .banner { margin: 8px 8px 0; }
  }
  .notice { position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); width: min(640px, 92vw); z-index: 60; }
</style>
