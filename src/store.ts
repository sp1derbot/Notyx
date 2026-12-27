import type { Assets, Board, Items } from "./model";

const LIMIT = 300;

/**
 * Estado del tablero. `items` es lo que se ve (incluida una acción a medias);
 * solo `commit` crea un paso de deshacer. Al ser inmutables, los pasos comparten memoria.
 */
export class Store {
  items: Items = [];
  assets: Assets = {};
  private base: Items = [];
  private saved: Items = this.base;
  private past: Items[] = [];
  private future: Items[] = [];

  constructor(private onChange: (committed: boolean) => void) {}

  get committed(): Items { return this.base; }
  get dirty(): boolean { return this.saved !== this.base; }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }

  preview(items: Items): void {
    this.items = items;
    this.onChange(false);
  }

  commit(items: Items = this.items): void {
    if (items === this.base) return this.cancel();
    this.past.push(this.base);
    if (this.past.length > LIMIT) this.past.shift();
    this.future = [];
    this.set(items);
  }

  cancel(): void {
    this.items = this.base;
    this.onChange(false);
  }

  undo(): void {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(this.base);
    this.set(prev);
  }

  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.base);
    this.set(next);
  }

  load(board: Board): void {
    this.past = [];
    this.future = [];
    this.assets = board.assets;
    this.saved = board.items;
    this.set(board.items);
  }

  /** Marca como guardada la versión que se escribió, que puede no ser ya la actual. */
  markSaved(items: Items): void {
    this.saved = items;
    this.onChange(false);
  }

  private set(items: Items): void {
    this.base = this.items = items;
    this.onChange(true);
  }
}
