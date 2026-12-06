import * as PIXI from "pixi.js";
import { EpisodeScript } from "../script";
import { PlayerDirection } from "../player";
import {
  InterstitialContent,
  InterstitialMode,
  SceneDexter,
} from "../scenes/dexter";

interface DexterWorld {
  name: string;
  startMap: string;
  startX: number;
  startY: number;
  theme: string;
  barItem: string;
  barMember: string;
  floor: string;
}

const WORLDS: DexterWorld[] = [
  {
    name: "africa",
    startMap: "0101",
    startX: 7,
    startY: 7,
    theme: "wwf_theme_01",
    barItem: "trap",
    barMember: "block.27",
    floor: "tile.1",
  },
  {
    name: "china",
    startMap: "0301",
    startX: 4,
    startY: 4,
    theme: "wwf_asian_01",
    barItem: "bamboo",
    barMember: "block.37",
    floor: "tile.6",
  },
  {
    name: "forest",
    startMap: "0103",
    startX: 3,
    startY: 5,
    theme: "wwf_latin_01",
    barItem: "extinguisher",
    barMember: "block.104",
    floor: "tile.7",
  },
];

export class Dexter extends EpisodeScript {
  private worldIndex = -1;
  private mask = new PIXI.Graphics();
  private scene!: SceneDexter;

  onNewMap(): void {}

  public init(): void {
    const first = WORLDS[0];
    this.game.setMap(first.startMap);
    this.game.player.setMapAndPosition(
      first.startMap,
      first.startX,
      first.startY
    );
    this.game.camera.setScale();
    this.game.camera.snapCameraToMap(first.startMap);

    this.game.filmLoopData = {
      "block.103": {
        texture: {
          loopTextures: ["fire1", "fire2", "fire3", "fire3", "fire3"],
          delay: 1,
        },
      },
    };
    this.game.setFilmLoopObjects();

    this.game.app.stage.addChild(this.mask);
    this.game.viewport.mask = this.mask;
    this.resize();

    this.scene = new SceneDexter(this.game);
    this.scene.getContent = (mode) => this.getContent(mode);
    this.scene.onContinue = (mode) => this.onContinue(mode);
    this.game.addScene("endround", this.scene);
  }

  public onIntroClose(): void {
    this.showInterstitial(InterstitialMode.START);
  }

  public resize(): void {
    const rect = this.game.camera.getScreenMapRect();
    this.mask.clear();
    this.mask.beginFill(0xffffff);
    this.mask.drawRect(rect.x, rect.y, rect.width, rect.height);
    this.mask.endFill();
  }

  private showInterstitial(mode: InterstitialMode) {
    this.scene.mode = mode;
    this.game.playScene("endround");
  }

  private onContinue(mode: InterstitialMode) {
    switch (mode) {
      case InterstitialMode.START:
        this.startWorld(this.worldIndex + 1);
        break;
      case InterstitialMode.END:
        if (this.worldIndex + 1 < WORLDS.length) {
          this.scene.show(InterstitialMode.START);
        } else {
          window.onbeforeunload = null;
          location.reload();
        }
        break;
    }
  }

  private getContent(mode: InterstitialMode): InterstitialContent {
    const text = this.game.gameData?.scene ?? {};
    const index =
      mode === InterstitialMode.START ? this.worldIndex + 1 : this.worldIndex;
    const world = WORLDS[Math.max(0, Math.min(index, WORLDS.length - 1))];
    const type = mode === InterstitialMode.START ? "start" : "end";
    return {
      layout: world.name,
      floor: world.floor,
      head: text[`${world.name}.${type}.head`] ?? "",
      blurb: text[`${world.name}.${type}.blurb`] ?? "",
    };
  }

  private startWorld(index: number) {
    this.worldIndex = index;
    const world = WORLDS[index];
    const { game } = this;

    game.inventory.items = [];
    game.inventory.acts = [];
    game.inventory.names = [];
    game.inventory.resetBar();
    game.inventory.setBarItem(world.barItem, world.barMember);

    game.closeScene();

    game.setMap(world.startMap);
    game.player.setMapAndPosition(world.startMap, world.startX, world.startY);
    game.player.characterDirection = PlayerDirection.RIGHT;
    game.player.horizontalDirection = PlayerDirection.RIGHT;
    game.player.frameOfAnimation = 1;
    game.player.refreshTexture();
    game.camera.snapCameraToMap(world.startMap);
    game.updateAllVisibility();

    game.inventory.setBarVisible(true);
    game.sound.setTheme(world.theme);
  }
}
