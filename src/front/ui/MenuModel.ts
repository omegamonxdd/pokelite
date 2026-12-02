export type MenuAction =
  | 'newGame'
  | 'continue'
  | 'challenges'
  | 'mods'
  | 'statistics'
  | 'options'
  | 'activeCam'
  | 'foundHud'
  | 'extraHud'
  | 'items'
  | 'audio'
  | 'controls'
  | 'display'
  | 'resume'
  | 'quit'
  | 'back'
  | 'pokedex'
  | 'credits'
  | 'slot1'
  | 'slot2'
  | 'slot3';

export interface MenuOption {
  id: MenuAction;
  label: string;
  enabled: boolean;
}

/**
 * Lógica pura de navegación del menú. No conoce Phaser, DOM ni render.
 * Permite testear el wrap-around y las opciones deshabilitadas en Node.
 */
export class MenuModel {
  private readonly options: MenuOption[];
  private selected = 0;

  constructor(options: MenuOption[]) {
    if (options.length === 0) {
      throw new Error('MenuModel necesita al menos una opción');
    }

    this.options = options.map((option) => ({ ...option }));

    const firstEnabled = this.options.findIndex((option) => option.enabled);
    if (firstEnabled >= 0) {
      this.selected = firstEnabled;
    }
  }

  get index(): number {
    return this.selected;
  }

  get length(): number {
    return this.options.length;
  }

  get current(): MenuOption {
    return this.options[this.selected]!;
  }

  getOptions(): MenuOption[] {
    return this.options.map((option) => ({ ...option }));
  }

  /** Mueve la selección respetando el wrap-around y saltando opciones deshabilitadas. */
  move(delta: number): void {
    if (!this.hasEnabledOption() || delta === 0) {
      return;
    }

    const step = delta > 0 ? 1 : -1;
    const steps = Math.abs(delta);

    for (let i = 0; i < steps; i += 1) {
      let next = this.selected;
      for (let attempt = 0; attempt < this.options.length; attempt += 1) {
        next = (next + step + this.options.length) % this.options.length;
        if (this.options[next]?.enabled) {
          break;
        }
      }
      this.selected = next;
    }
  }

  /** Selección directa (used by pointer hover). Solo aplica si la opción está activa. */
  setIndex(index: number): void {
    if (index < 0 || index >= this.options.length) {
      return;
    }
    if (this.options[index]?.enabled) {
      this.selected = index;
    }
  }

  /** Cambia la etiqueta sin reconstruir la lista ni perder la selección. */
  setLabel(id: MenuAction, label: string): void {
    const option = this.options.find((entry) => entry.id === id);
    if (option) {
      option.label = label;
    }
  }

  setEnabled(id: MenuAction, enabled: boolean): void {
    const index = this.options.findIndex((option) => option.id === id);
    if (index < 0) {
      return;
    }

    this.options[index]!.enabled = enabled;

    if (!enabled && index === this.selected) {
      this.move(1);
    }
  }

  select(): MenuAction | null {
    const option = this.current;
    return option.enabled ? option.id : null;
  }

  private hasEnabledOption(): boolean {
    return this.options.some((option) => option.enabled);
  }
}
