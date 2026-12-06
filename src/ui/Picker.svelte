<script lang="ts">
  type Option = { value: number; label: string };
  let { options, value, onpick, disabled = false, placeholder = '' }: {
    options: Option[]; value: number; onpick: (value: number) => void; disabled?: boolean; placeholder?: string;
  } = $props();

  const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const current = $derived(options.find((o) => o.value === value)?.label ?? '');
  let query = $state('');
  let open = $state(false);
  let active = $state(0);
  let input: HTMLInputElement;
  let list = $state<HTMLUListElement>();

  const matches = $derived.by(() => {
    if (!open) return [];
    const q = fold(query.trim());
    if (!q || query === current) return options;
    const starts = options.filter((o) => fold(o.label).startsWith(q));
    const contains = options.filter((o) => !fold(o.label).startsWith(q) && fold(o.label).includes(q));
    return [...starts, ...contains];
  });

  $effect(() => list?.children[active]?.scrollIntoView({ block: 'nearest' }));

  function show() {
    query = current;
    open = true;
    active = Math.max(options.findIndex((o) => o.value === value), 0);
    queueMicrotask(() => input.select());
  }

  function choose(option: Option | undefined) {
    open = false;
    if (option && option.value !== value) onpick(option.value);
    query = '';
  }

  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') active = Math.min(active + 1, matches.length - 1);
    else if (e.key === 'ArrowUp') active = Math.max(active - 1, 0);
    else if (e.key === 'Enter') choose(matches[active]);
    else if (e.key === 'Escape') (open = false), input.blur();
    else return;
    e.preventDefault();
  }
</script>

<div class="picker">
  <input
    bind:this={input}
    value={open ? query : current}
    {placeholder}
    {disabled}
    oninput={(e) => ((query = e.currentTarget.value), (active = 0))}
    onfocus={show}
    onblur={() => setTimeout(() => (open = false), 120)}
    onkeydown={key}
  />
  {#if open && matches.length}
    <ul role="listbox" bind:this={list}>
      {#each matches as option, i (option.value)}
        <li role="option" aria-selected={i === active} tabindex="-1" class:active={i === active} onmousedown={(e) => (e.preventDefault(), choose(option))}>{option.label}</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .picker { position: relative; }
  input { width: 100%; }
  ul {
    position: absolute; z-index: 20; left: 0; right: 0; top: 100%; margin: 2px 0 0; padding: 2px 0; list-style: none;
    max-height: 260px; overflow-y: auto; background: #fbfbfb; border: 2px solid #515151; min-width: 200px;
    color: #515151; text-shadow: 1px 1px 0 #c3c3c3; box-shadow: 0 0 0 2px #fbfbfb, 0 0 0 4px #9a9a9a;
  }
  li { padding: 2px 8px; cursor: pointer; white-space: nowrap; }
  li.active, li:hover { background: var(--blue); color: #fbfbfb; text-shadow: 1px 1px 0 var(--blue-dark); }
</style>
