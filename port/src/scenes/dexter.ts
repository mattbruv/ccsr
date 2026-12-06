import * as PIXI from "pixi.js";
import { Game, getMemberTexture } from "../game";
import { GameScene } from "../scene";
import { Key } from "../types";
import { INTERSTITIAL_LAYOUTS } from "./dexterLayout";

export enum InterstitialMode {
  START,
  END,
}

export interface InterstitialContent {
  layout: string;
  floor: string;
  head: string;
  blurb: string;
}

const TEXT_LEFT = 88;
const TEXT_WIDTH = 268;
const HEAD_Y = 70;
const BLURB_Y = 102;

function tile(
  member: string,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const texture = getMemberTexture(member)!;
  const container = new PIXI.Container();
  container.position.set(x, y);
  for (let ty = 0; ty < height; ty += texture.height) {
    for (let tx = 0; tx < width; tx += texture.width) {
      const sprite = new PIXI.Sprite(texture);
      sprite.position.set(tx, ty);
      container.addChild(sprite);
    }
  }
  const mask = new PIXI.Graphics();
  mask.beginFill(0xffffff);
  mask.drawRect(0, 0, width, height);
  mask.endFill();
  container.addChild(mask);
  container.mask = mask;
  return container;
}

export class SceneDexter extends GameScene {
  public mode = InterstitialMode.END;
  public onContinue: (mode: InterstitialMode) => void = () => {};
  public getContent: (mode: InterstitialMode) => InterstitialContent = () => ({
    layout: "africa",
    floor: "tile.1",
    head: "",
    blurb: "",
  });

  private background: PIXI.Sprite;
  private backgroundTexture: PIXI.RenderTexture;
  private head: PIXI.Text;
  private blurb: PIXI.Text;

  constructor(game: Game) {
    super(game);

    this.backgroundTexture = PIXI.RenderTexture.create({
      width: 416,
      height: 320,
    });
    this.background = new PIXI.Sprite(this.backgroundTexture);

    this.head = new PIXI.Text("", {
      fontFamily: "arial",
      fontSize: 20,
      fill: 0x00ff00,
      align: "center",
    });
    this.head.anchor.set(0.5, 0);
    this.head.position.set(TEXT_LEFT + TEXT_WIDTH / 2, HEAD_Y);

    this.blurb = new PIXI.Text("", {
      fontFamily: "arial",
      fontSize: 13,
      fill: 0x00ff00,
      wordWrap: true,
      wordWrapWidth: TEXT_WIDTH,
      lineHeight: 16,
    });
    this.blurb.position.set(TEXT_LEFT, BLURB_Y);

    this.container.addChild(this.background);
    this.container.addChild(this.head);
    this.container.addChild(this.blurb);

    this.container.interactive = true;
    this.container.on("pointerdown", () => this.continue());

    this.resize();
  }

  public init(): void {
    this.game.inventory.setBarVisible(false);
    this.render();
    this.game.sound.setTheme("wwf_intro_screen");
    this.game.sound.message.play();
  }

  public play(): void {
    this.game.keysPressed.delete(Key.ENTER);
    this.game.keysPressed.delete(Key.SPACE);
    this.playing = true;
  }

  public exit(): void {
    this.playing = false;
    this.mode = InterstitialMode.END;
  }

  protected onFrame(): void {
    if (this.game.keyPressed(Key.ENTER)) {
      this.game.keysPressed.delete(Key.ENTER);
      this.game.keysPressed.delete(Key.SPACE);
      this.continue();
    }
  }

  public show(mode: InterstitialMode) {
    this.mode = mode;
    this.render();
    this.game.sound.message.play();
  }

  public resize() {
    super.resize();
    if (!this.head) {
      return;
    }
    const resolution = Math.max(1, this.container.scale.x);
    for (const text of [this.head, this.blurb]) {
      text.resolution = resolution;
      text.updateText(true);
    }
  }

  private continue() {
    if (this.playing) {
      this.onContinue(this.mode);
    }
  }

  private render() {
    const content = this.getContent(this.mode);

    const scene = new PIXI.Container();
    scene.addChild(tile(content.floor, 0, 0, 416, 320));

    for (const piece of INTERSTITIAL_LAYOUTS[content.layout]) {
      if (piece.tiled) {
        scene.addChild(
          tile(piece.member, piece.x, piece.y, piece.width, piece.height)
        );
        continue;
      }
      const sprite = new PIXI.Sprite(getMemberTexture(piece.member)!);
      sprite.position.set(piece.x, piece.y);
      sprite.width = piece.width;
      sprite.height = piece.height;
      scene.addChild(sprite);
    }

    const dialog = new PIXI.Sprite(getMemberTexture("dialog_big"));
    dialog.position.set(24, 50);
    scene.addChild(dialog);

    this.game.app.renderer.render(scene, {
      renderTexture: this.backgroundTexture,
      clear: true,
    });
    scene.destroy({ children: true });

    this.head.text = content.head;
    this.blurb.text = content.blurb;
  }
}
