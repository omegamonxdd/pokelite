import Phaser from 'phaser';
import { getAllCharacters, getCharacter, type CharacterData } from '@back/core/characters/characterCatalog';
import type { DungeonDifficulty } from '@back/core/dungeon/types';
import { parseSeedText } from '@back/core/save/RunSave';
import { statPips } from '@back/core/stats/PlayerStats';
import { SCENE_KEYS } from '@front/config/keys';
import { FINAL_BOSS_MARKS } from '@back/core/progress/RunMarks';
import { addPmdSprite } from '@front/config/pmdSprites';
import { UnlockProgressService } from '@back/services/UnlockProgressService';
import { WinStreakService } from '@back/services/WinStreakService';
import { drawRoom } from '@front/ui/theme';
import { drawPixelText, PixelLabel } from '@front/ui/PixelText';
import { PAPER, drawPaperNote } from '@front/ui/paper';

const BOX = { x: 118, y: 34, width: 404, height: 282 };
const CAROUSEL = { x: 320, y: 148, big: 84, side: 48, smallY: 76, step: 46 };

/** Selector Repentance adaptado: caja PC, carrusel y notas en las esquinas. */
export class CharacterSelectScene extends Phaser.Scene {
  private readonly streakService = new WinStreakService();
  private readonly unlocks = new UnlockProgressService();
  private characters: CharacterData[] = [];
  private selected = 0;
  private slot = 1;
  private difficulty: DungeonDifficulty = 'normal';
  private nameText!: PixelLabel;
  private seedLabel!: PixelLabel;
  private difficultyLabel!: PixelLabel;
  private carouselGraphics?: Phaser.GameObjects.Graphics;
  private detailGraphics?: Phaser.GameObjects.Graphics;
  private carouselImages: Phaser.GameObjects.Sprite[] = [];
  private seedText = '';
  private seedActive = false;
  private readyAt = 0;
  private busy = false;

  constructor() {
    super(SCENE_KEYS.CharacterSelect);
  }

  init(data: { slot?: number; difficulty?: DungeonDifficulty } = {}): void {
    this.slot = data.slot ?? 1;
    this.difficulty = data.difficulty ?? 'normal';
  }

  create(): void {
    this.readyAt = this.time.now + 250;
    this.busy = false;
    this.characters = getAllCharacters();
    this.selected = Math.max(
      0,
      this.characters.findIndex((character) => character.id === 'pichu'),
    );
    this.seedText = '';
    this.seedActive = false;
    this.carouselImages = [];

    drawRoom(this);
    this.drawSheet();
    this.drawMarks();
    this.drawSeedNote();
    this.drawDifficultyNote();
    this.drawStreakNote();
    this.drawCarousel();
    this.drawDetails();

    this.input.keyboard?.on('keydown-ENTER', () => this.choose());
    this.input.keyboard?.on('keydown-SPACE', () => this.choose());
    this.input.keyboard?.on('keydown-LEFT', () => this.cycleCharacter(-1));
    this.input.keyboard?.on('keydown-A', () => this.cycleCharacter(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.cycleCharacter(1));
    this.input.keyboard?.on('keydown-D', () => this.cycleCharacter(1));
    this.input.keyboard?.on('keydown-UP', () => this.toggleDifficulty());
    this.input.keyboard?.on('keydown-W', () => this.toggleDifficulty());
    this.input.keyboard?.on('keydown-DOWN', () => this.toggleDifficulty());
    this.input.keyboard?.on('keydown-S', () => this.toggleDifficulty());
    this.input.keyboard?.on('keydown-TAB', (event: KeyboardEvent) => {
      event.preventDefault();
      this.seedActive = !this.seedActive;
      this.updateSeedText();
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => this.typeSeed(event));
    this.input.keyboard?.on('keydown-ESC', () => {
      this.scene.start(SCENE_KEYS.MainMenu, { slot: this.slot, difficulty: this.difficulty });
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.keyboard?.removeAllListeners();
    });
  }

  /** Hoja de papel "WHO AM I?" de la referencia, con chinchetas Pokéball. */
  private drawSheet(): void {
    const g = drawPaperNote(this, BOX.x - 4, BOX.y - 4, BOX.width + 8, BOX.height + 8, {
      pinColor: 0xe04b3a,
    });
    drawPixelText(g, 'WHO AM I?', BOX.x + BOX.width / 2, BOX.y + 2, {
      font: 'display',
      scale: 3,
      color: PAPER.ink,
      outline: PAPER.fillLight,
      align: 'center',
    });
    g.lineStyle(1, PAPER.edge, 0.6);
    g.lineBetween(BOX.x + 16, BOX.y + 24, BOX.x + BOX.width - 16, BOX.y + 24);
  }

  private drawMarks(): void {
    const g = drawPaperNote(this, 14, 42, 104, 68, { pinned: false });
    drawPixelText(g, 'MARCAS', 66, 48, {
      font: 'body',
      scale: 1,
      color: PAPER.accent,
      align: 'center',
    });
    const unlocked = this.unlocks.getUnlockedMarks();
    FINAL_BOSS_MARKS.forEach((mark, index) => {
      const x = 24 + index * 30;
      const done = unlocked.includes(mark.id);
      g.fillStyle(done ? 0xb32634 : PAPER.muted, 1);
      g.fillRect(x, 64, 20, 20);
      g.lineStyle(done ? 2 : 1, done ? 0x8b1a24 : PAPER.edge, 1);
      g.strokeRect(x, 64, 20, 20);
      g.fillStyle(done ? 0xffe9e9 : PAPER.fill, 1);
      g.fillRect(x + 7, 68, 6, 12);
    });
  }

  private drawSeedNote(): void {
    const g = drawPaperNote(this, 470, 42, 156, 48, { pinned: false });
    drawPixelText(g, 'TAB: SEMILLA', 548, 48, {
      font: 'body',
      scale: 1,
      color: PAPER.accent,
      align: 'center',
    });
    this.seedLabel = new PixelLabel(this, 548, 66, '', {
      font: 'counter',
      scale: 1,
      color: PAPER.ink,
      outline: PAPER.fillLight,
      align: 'center',
    });
    this.updateSeedText();
  }

  private drawDifficultyNote(): void {
    const g = drawPaperNote(this, 14, 288, 150, 52, { pinned: false });
    drawPixelText(g, 'UP/DOWN', 89, 292, {
      font: 'body',
      scale: 1,
      color: PAPER.muted,
      align: 'center',
    });
    this.difficultyLabel = new PixelLabel(this, 89, 308, '', {
      font: 'body',
      scale: 1,
      color: PAPER.ink,
      outline: PAPER.fillLight,
      align: 'center',
    });
    drawPixelText(g, 'GREED: PROX', 89, 324, {
      font: 'body',
      scale: 1,
      color: PAPER.muted,
      align: 'center',
    });
    this.updateDifficultyText();
  }

  private drawStreakNote(): void {
    const g = drawPaperNote(this, 470, 288, 156, 48, { pinned: false });
    drawPixelText(g, 'WIN STREAK', 548, 296, {
      font: 'body',
      scale: 1,
      color: PAPER.accent,
      align: 'center',
    });
    drawPixelText(g, `${this.streakService.get()} VICTORIAS`, 548, 312, {
      font: 'body',
      scale: 1,
      color: PAPER.ink,
      align: 'center',
    });
  }

  private drawCarousel(): void {
    this.carouselGraphics = this.add.graphics();
    this.renderCarousel();
  }

  private renderCarousel(): void {
    const g = this.carouselGraphics;
    if (!g) {
      return;
    }
    g.clear();
    g.fillStyle(0xdcd2b6, 0.9);
    g.fillRect(150, 64, 340, 132);
    g.lineStyle(1, PAPER.edge, 0.9);
    g.strokeRect(150, 64, 340, 132);
    drawPixelText(g, '<', 196, 140, { scale: 2, color: PAPER.accent, align: 'center' });
    drawPixelText(g, '>', 444, 140, { scale: 2, color: PAPER.accent, align: 'center' });

    this.carouselImages.forEach((image) => image.destroy());
    this.carouselImages = [];
    const total = this.characters.length;
    const selected = this.characters[this.selected];
    const previous = this.characters[(this.selected - 1 + total) % total];
    const next = this.characters[(this.selected + 1) % total];

    this.characters.forEach((character, index) => {
      const x = CAROUSEL.x + (index - (total - 1) / 2) * CAROUSEL.step;
      g.fillStyle(index === this.selected ? 0xf0c85a : 0xe8e0c8, 0.95);
      g.fillRect(x - 18, CAROUSEL.smallY - 12, 36, 32);
      g.lineStyle(
        index === this.selected ? 2 : 1,
        index === this.selected ? PAPER.accent : PAPER.edge,
        1,
      );
      g.strokeRect(x - 18, CAROUSEL.smallY - 12, 36, 32);
      this.drawPortrait(g, character, x, CAROUSEL.smallY, 28);
    });

    if (previous) {
      this.drawPortrait(g, previous, CAROUSEL.x - 78, CAROUSEL.y, CAROUSEL.side);
    }
    if (next) {
      this.drawPortrait(g, next, CAROUSEL.x + 78, CAROUSEL.y, CAROUSEL.side);
    }
    if (selected) {
      this.drawPortrait(g, selected, CAROUSEL.x, CAROUSEL.y, CAROUSEL.big);
    }
  }

  private drawPortrait(
    g: Phaser.GameObjects.Graphics,
    character: CharacterData,
    x: number,
    y: number,
    size: number,
  ): void {
    // Retrato animado: el Idle PMD mirando al frente, también en las miniaturas.
    const sprite = character.spriteFolder
      ? addPmdSprite(this, 'personajes', character.spriteFolder, 'idle', x, y, size)
      : null;
    if (sprite) {
      this.carouselImages.push(sprite);
      return;
    }
    const tint = 0xf8d030;
    g.fillStyle(0x0a0f0a, 1);
    g.fillCircle(x, y, size / 2 + 2);
    g.fillStyle(tint, 1);
    g.fillCircle(x, y, size / 2);
    g.fillStyle(0x101018, 1);
    g.fillCircle(x - size * 0.15, y - size * 0.06, 2);
    g.fillCircle(x + size * 0.15, y - size * 0.06, 2);
    void g;
  }

  /** Nombre, corazones iniciales, cuatro stats y consumibles sobre el papel. */
  private drawDetails(): void {
    const g = this.add.graphics();
    g.fillStyle(0xdcd2b6, 0.9);
    g.fillRect(150, 200, 340, 76);
    g.lineStyle(1, PAPER.edge, 0.9);
    g.strokeRect(150, 200, 340, 76);
    this.detailGraphics = g;
    this.nameText = new PixelLabel(this, CAROUSEL.x, 204, '', {
      font: 'body',
      scale: 1,
      color: PAPER.accent,
      outline: PAPER.fillLight,
      align: 'center',
    });
    this.updateName();
    this.updateDetails();
  }

  private updateDetails(): void {
    const g = this.detailGraphics;
    if (!g) {
      return;
    }
    g.clear();
    const character = this.characters[this.selected];
    if (!character) {
      return;
    }

    g.fillStyle(0xe04b3a, 1);
    for (let heart = 0; heart < Math.min(4, character.hearts ?? 3); heart += 1) {
      const x = 164 + heart * 12;
      g.fillCircle(x + 3, 234, 3);
      g.fillCircle(x + 7, 234, 3);
      g.fillTriangle(x + 1, 235, x + 9, 235, x + 5, 241);
    }
    const stats = [
      { label: 'VEL', key: 'speed' as const, color: 0x4f8f2a },
      { label: 'CADENCIA', key: 'tears' as const, color: 0x2b6f9e },
      { label: 'DANO', key: 'damage' as const, color: 0xa32d2d },
      { label: 'RANGO', key: 'range' as const, color: 0xa96a1f },
    ];
    stats.forEach((stat, index) => {
      drawPixelText(g, `${stat.label} ${statPips(stat.key, character.stats)}/7`, 216, 226 + index * 12, {
        font: 'stat',
        scale: 1,
        color: stat.color,
        outline: PAPER.fillLight,
      });
    });

    const slots = [
      `A ${(character.startingItems ?? []).length}`,
      `B ${character.bombs ?? 3}`,
      `C ${character.coins ?? 0}`,
      `L ${character.keys ?? 0}`,
      `Q ${character.cards ?? 0}`,
    ];
    slots.forEach((slot, index) => {
      const x = 300 + (index % 3) * 60;
      const y = index < 3 ? 226 : 244;
      g.fillStyle(PAPER.fillLight, 1);
      g.fillRect(x, y, 52, 14);
      g.lineStyle(1, PAPER.edge, 0.9);
      g.strokeRect(x, y, 52, 14);
      drawPixelText(g, slot, x + 4, y + 3, { font: 'counter', scale: 1, color: PAPER.ink });
    });
  }

  private updateName(): void {
    const character = getCharacter(this.characters[this.selected]?.id ?? 'pichu');
    this.nameText.setText(character.name.toUpperCase());
  }

  private updateSeedText(): void {
    const value = this.seedText.length > 0 ? this.seedText : 'AUTO';
    this.seedLabel.setText(`${this.seedActive ? '>' : ' '}${value}${this.seedActive ? '_' : ''}`);
  }

  private typeSeed(event: KeyboardEvent): void {
    if (!this.seedActive) {
      return;
    }
    if (/^\d$/.test(event.key)) {
      if (this.seedText.length < 6) {
        this.seedText += event.key;
      }
    } else if (event.key === 'Backspace') {
      this.seedText = this.seedText.slice(0, -1);
    } else if (event.key === 'Enter') {
      this.seedActive = false;
    } else if (event.key === 'Escape') {
      this.seedText = '';
      this.seedActive = false;
    } else {
      return;
    }
    event.preventDefault();
    this.updateSeedText();
  }

  private updateDifficultyText(): void {
    const label = this.difficulty === 'hard' ? 'HARD' : 'NORMAL';
    this.difficultyLabel.setText(`> ${label} <`);
  }

  private cycleCharacter(delta: number): void {
    if (this.seedActive || this.characters.length === 0) {
      return;
    }
    this.selected = (this.selected + delta + this.characters.length) % this.characters.length;
    this.updateName();
    this.updateDetails();
    this.renderCarousel();
  }

  private toggleDifficulty(): void {
    if (this.seedActive) {
      return;
    }
    this.difficulty = this.difficulty === 'normal' ? 'hard' : 'normal';
    this.updateDifficultyText();
  }

  private choose(): void {
    if (this.busy || this.seedActive || this.time.now < this.readyAt) {
      return;
    }
    this.busy = true;

    this.cameras.main.flash(120, 255, 230, 160);
    this.time.delayedCall(140, () => {
      this.scene.start(SCENE_KEYS.Game, {
        mode: 'newGame',
        slot: this.slot,
        character: this.characters[this.selected]?.id ?? 'pichu',
        difficulty: this.difficulty,
        seed: parseSeedText(this.seedText),
      });
    });
  }
}
