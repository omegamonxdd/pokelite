import Phaser from 'phaser';
import { GAME_WIDTH } from '@back/config/constants';
import { MenuModel, type MenuAction, type MenuOption } from '@front/ui/MenuModel';
import { drawPixelText, PixelLabel } from '@front/ui/PixelText';
import { PAPER, drawPaperNote } from '@front/ui/paper';
import { createCursor, createPanelHeader, drawMenuPanel } from '@front/ui/theme';

const INK = 0xf6e3b4;
const GOLD = 0xffd75e;

export interface MenuListConfig {
  options: MenuOption[];
  /** Borde superior del panel, en píxeles lógicos. */
  panelTop: number;
  gap?: number;
  panelWidth?: number;
  /** Encabezado opcional, dibujado dentro del panel. */
  header?: string;
  fontSize?: string;
  /** Nota de papel (referencias de Isaac) o panel oscuro (estilo anterior). */
  style?: 'dark' | 'paper';
  onConfirm: (action: MenuAction) => void;
}

const PANEL_WIDTH = 300;
const HEADER_SPACE = 30;
const BOTTOM_PADDING = 16;

/** Lista seleccionable reutilizable: panel, texto y cursor siempre centrados. */
export class MenuList {
  readonly model: MenuModel;

  private readonly gap: number;
  private readonly startY: number;
  private readonly texts: PixelLabel[] = [];
  private readonly cursor: Phaser.GameObjects.Container;
  private busy = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly config: MenuListConfig,
  ) {
    this.model = new MenuModel(config.options);
    this.gap = config.gap ?? 38;

    const panelWidth = config.panelWidth ?? PANEL_WIDTH;
    const panelLeft = (GAME_WIDTH - panelWidth) / 2;
    const headerSpace = config.header ? HEADER_SPACE : 0;
    const panelHeight = headerSpace + config.options.length * this.gap + BOTTOM_PADDING;

    const paper = config.style === 'paper';
    if (paper) {
      drawPaperNote(scene, panelLeft, config.panelTop, panelWidth, panelHeight);
    } else {
      drawMenuPanel(scene, panelLeft, config.panelTop, panelWidth, panelHeight);
    }

    if (config.header) {
      if (paper) {
        const g = scene.add.graphics();
        drawPixelText(g, config.header, GAME_WIDTH / 2, config.panelTop + 17, {
          font: 'body',
          scale: 1,
          color: PAPER.ink,
          align: 'center',
        });
      } else {
        createPanelHeader(scene, config.panelTop + 17, config.header);
      }
    }

    // Primera opción centrada dentro del área reservada del panel.
    this.startY = config.panelTop + headerSpace + this.gap / 2;

    this.texts = config.options.map((option, index) => {
      const y = this.startY + index * this.gap;
      const label = new PixelLabel(scene, GAME_WIDTH / 2, y - 7, option.label, {
        font: 'body',
        scale: 1,
        color: INK,
        outline: 0x120d10,
        align: 'center',
      });

      // Zona clicable invisible: las etiquetas bitmap son Graphics, no Text.
      const hit = scene.add
        .rectangle(GAME_WIDTH / 2, y, Math.max(80, label.width + 24), 22, 0x000000, 0)
        .setInteractive({ useHandCursor: option.enabled });
      hit.on('pointerover', () => {
        if (option.enabled && !this.busy) {
          this.model.setIndex(index);
          this.refresh();
        }
      });
      hit.on('pointerdown', () => {
        if (!option.enabled || this.busy) {
          return;
        }
        this.model.setIndex(index);
        this.refresh();
        this.confirm();
      });

      return label;
    });

    this.cursor = createCursor(scene, this.cursorXFor(0), this.startY + this.model.index * this.gap);
    this.refresh();
  }

  /** El cursor se pega al borde izquierdo del texto seleccionado. */
  private cursorXFor(index: number): number {
    const text = this.texts[index];
    return GAME_WIDTH / 2 - (text?.width ?? 0) / 2 - 18;
  }

  /** Actualiza una opción y su Text existente (para toggles sin restart). */
  setLabel(id: MenuAction, label: string): void {
    const index = this.config.options.findIndex((option) => option.id === id);
    if (index < 0) {
      return;
    }
    this.config.options[index]!.label = label;
    this.model.setLabel(id, label);
    this.texts[index]?.setText(label);
    this.refresh();
  }

  move(delta: number): void {
    if (this.busy) {
      return;
    }
    this.model.move(delta);
    this.refresh();
  }

  confirm(): void {
    if (this.busy) {
      return;
    }
    const action = this.model.select();
    if (!action) {
      return;
    }
    this.busy = true;
    this.config.onConfirm(action);
  }

  release(): void {
    this.busy = false;
  }

  refresh(): void {
    const options = this.model.getOptions();

    this.texts.forEach((text, index) => {
      const enabled = options[index]?.enabled ?? false;
      const selected = index === this.model.index;
      text.setColor(
        this.config.style === 'paper'
          ? !enabled
            ? PAPER.muted
            : selected
              ? PAPER.accent
              : PAPER.ink
          : !enabled
            ? 0xa89a80
            : selected
              ? GOLD
              : INK,
      );
    });

    const selected = this.model.index;
    this.scene.tweens.add({
      targets: this.cursor,
      x: this.cursorXFor(selected),
      y: this.startY + selected * this.gap,
      duration: 140,
      ease: 'Quad.easeOut',
      overwrite: true,
    });
  }
}
