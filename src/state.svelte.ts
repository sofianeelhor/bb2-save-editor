import { Save, type Place } from './lib/save';

type Handle = { name: string; getFile(): Promise<File>; createWritable?(): Promise<{ write(data: Uint8Array): Promise<void>; close(): Promise<void> }>; requestPermission?(o: object): Promise<string> };
type Picker = (options: object) => Promise<Handle[]>;
export type Tab = 'boxes' | 'bag' | 'trainer' | 'dex' | 'daycare';
export type Dialog = 'create' | 'evolve' | 'import' | 'batch' | 'livingdex' | 'sort' | null;

const FILE_TYPES = [{ description: 'Nintendo DS save', accept: { 'application/octet-stream': ['.sav', '.dsv'] } }];

class App {
  save = $state.raw<Save | null>(null);
  rev = $state(0);
  tab = $state<Tab>('boxes');
  box = $state(0);
  selected = $state<Place | null>(null);
  moving = $state<Place | null>(null);
  dialog = $state<Dialog>(null);
  notice = $state<{ text: string; error: boolean } | null>(null);
  busy = $state(false);
  private handle: Handle | null = null;
  private timer = 0;

  get canWriteInPlace() { return !!this.handle?.createWritable; }

  say(text: string, error = false) {
    this.notice = { text, error };
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => (this.notice = null), error ? 9000 : 5000);
  }

  fail(error: unknown) {
    this.say(error instanceof Error ? error.message : String(error), true);
  }

  run<T>(action: (save: Save) => T, done?: string | ((result: T) => string)): T | undefined {
    if (!this.save) return undefined;
    try {
      const result = action(this.save);
      this.rev++;
      if (done) this.say(typeof done === 'function' ? done(result) : done);
      return result;
    } catch (error) {
      this.rev++;
      this.fail(error);
      return undefined;
    }
  }

  undo() {
    if (this.save?.undo()) {
      this.rev++;
      this.say('Undone.');
    }
  }

  async pick() {
    const picker = (window as unknown as { showOpenFilePicker?: Picker }).showOpenFilePicker;
    if (!picker) return false;
    try {
      const [handle] = await picker({ types: FILE_TYPES });
      await this.load(await handle.getFile(), handle);
    } catch (error) {
      if ((error as Error).name !== 'AbortError') this.fail(error);
    }
    return true;
  }

  async load(file: File, handle: Handle | null = null) {
    if (this.save?.dirty && !confirm('Unsaved changes will be lost.')) return;
    this.busy = true;
    try {
      this.save = await Save.open(new Uint8Array(await file.arrayBuffer()), file.name);
      this.handle = handle;
      this.box = 0;
      this.selected = null;
      this.moving = null;
      this.rev++;
      if (this.save.readOnly) this.say(`Read-only: ${this.save.readOnly}`, true);
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy = false;
    }
  }

  async write() {
    const save = this.save;
    if (!save || save.readOnly) return;
    this.busy = true;
    try {
      const bytes = await save.serialize();
      let inPlace = false;
      if (this.handle?.createWritable) {
        const allowed = !this.handle.requestPermission || (await this.handle.requestPermission({ mode: 'readwrite' })) === 'granted';
        if (allowed) {
          const writable = await this.handle.createWritable();
          await writable.write(bytes);
          await writable.close();
          inPlace = true;
        }
      }
      if (!inPlace) download(bytes, save.name);
      this.save = await Save.open(bytes, save.name);
      this.rev++;
      this.say(inPlace ? `${save.name} saved.` : `${save.name} downloaded. Put it in place of the old save.`);
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy = false;
    }
  }
}

export function download(bytes: Uint8Array, name: string, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const app = new App();
