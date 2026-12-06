import * as PIXI from "pixi.js";
import { Viewport } from "pixi-viewport";
import { Loader } from "pixi.js";
import Hammer from "hammerjs";
import { loadAssets } from "./load";
import { GameObject } from "./object";
import {
  FilmLoopData,
  GameData,
  GameMapArea,
  GameMessages,
  GameObjectCond,
  GameObjectMoveCond,
  GameObjectType,
  Key,
  MovableGameObject,
  Pos,
  Rect,
} from "./types";
import { EpisodeScript } from "./script";
import { Episode1 } from "./scripts/episode1";
import { Player, PlayerDirection, PlayerState, PlayerStatus } from "./player";
import { intersect, rectAinRectB } from "./collision";
import { Debugger } from "./debug";
import { GameSign } from "./sign";
import { GameInventory } from "./inventory";
import { CameraMode, GameCamera } from "./camera";
import { GameScene } from "./scene";
import * as hash from "hash.js";
import { Episode2 } from "./scripts/episode2";
import { Episode3 } from "./scripts/episode3";
import { Episode4 } from "./scripts/episode4";
import { GameSound } from "./sound";
import { Intro } from "./intro";
import { Scooby1 } from "./scripts/scooby1";
import { Scooby2 } from "./scripts/scooby2";
import { Dexter } from "./scripts/dexter";

export const MAP_WIDTH = 416;
export const MAP_HEIGHT = 320;

export const UI_WIDTH_PERCENT = 0.6;
export const UI_HEIGHT_PERCENT = 0.6;

export enum EngineType {
  CCSR,
  Scooby,
  Dexter,
}

export class Game {
  public app;
  public viewport: Viewport;

  public engineType: EngineType;

  public player: Player;
  public gameObjects: GameObject[] = [];
  public movingObjects: GameObject[] = [];

  public numMapsX: number = 0;
  public numMapsY: number = 0;
  public worldRect: Rect | undefined;

  private debug: Debugger;

  public camera: GameCamera;

  public worldContainer: PIXI.Container;
  public sceneContainer: PIXI.Container;

  public backgroundTexture: PIXI.RenderTexture;
  public backgroundSprite: PIXI.Sprite;

  public sign: GameSign;
  public inventory: GameInventory;

  private currentMap: string = "";

  public script: EpisodeScript;

  public filmLoopObjects: GameObject[] = [];
  private namedObjects: GameObject[] = [];
  public filmLoopData: FilmLoopData = {};

  private scenes: { name: string; scene: GameScene }[] = [];
  private currentScene: GameScene | undefined;

  // Key input
  public readonly keysPressed = new Set<string>();
  public readonly keysFlag = new Set<string>();

  // frame timing
  private lastUpdate = Date.now();

  // The original game is 12 FPS, but there is some kind of
  // subtle bug with my walking code which makes it slightly slower
  // changing it to 13 fps makes it almost exactly match the original game's speed.
  // This is a hack that I don't care enough to fix at this point.
  public readonly targetFPS = 13;
  public readonly MSperTick = 1000 / this.targetFPS;

  public smoothAnimations = true;

  public gameData: GameData | undefined;

  public sound: GameSound;

  public readonly ratio = 416 / 320;

  public introScreen: Intro;

  constructor(episode: string, language: string) {
    const name = episode.toLowerCase();
    this.engineType = name.includes("scooby")
      ? EngineType.Scooby
      : name.includes("dexter")
      ? EngineType.Dexter
      : EngineType.CCSR;

    const div = document.getElementById("main")!;
    this.app = new PIXI.Application({
      resolution: 1,
      autoDensity: true,
      backgroundColor: 0x000000,
      width: 416,
      height: 320,
      antialias: false,
      resizeTo: div,
    });

    this.introScreen = new Intro(episode);

    PIXI.settings.SCALE_MODE = PIXI.SCALE_MODES.NEAREST;
    PIXI.settings.ROUND_PIXELS = true;

    this.viewport = new Viewport({
      screenWidth: window.innerWidth,
      screenHeight: window.innerHeight,
      worldWidth: 4000,
      worldHeight: 4000,

      interaction: this.app.renderer.plugins.interaction,
      // the interaction module is important for wheel to work properly
      // when renderer.view is placed or scaled
    });

    const manager = new Hammer.Manager(this.app.view);
    manager.add(
      new Hammer.Pan({
        threshold: 100,
      })
    );
    manager.add(
      new Hammer.Tap({
        taps: 2,
      })
    );

    type TouchLogic = (event: HammerInput) => boolean;
    const threshold = 50;
    const verticalCheck = (event: HammerInput) =>
      Math.abs(event.deltaY) > threshold;
    const horizontalCheck = (event: HammerInput) =>
      Math.abs(event.deltaX) > threshold;

    const pans: [string, Key, Key, TouchLogic][] = [
      ["panup", Key.UP, Key.DOWN, verticalCheck],
      ["pandown", Key.DOWN, Key.UP, verticalCheck],
      ["panleft", Key.LEFT, Key.RIGHT, horizontalCheck],
      ["panright", Key.RIGHT, Key.LEFT, horizontalCheck],
    ];

    pans.map((panInfo) => {
      const [eventName, add, remove, check] = panInfo;
      manager.on(eventName, (event) => {
        console.log(event);
        if (check(event)) {
          this.keysPressed.add(add);
          this.keysPressed.delete(remove);
        }
      });
    });

    manager.on("panend", () => {
      this.keysPressed.clear();
    });

    manager.on("tap", () => {
      this.inventory.openInventory();
    });

    this.player = new Player(this);
    this.camera = new GameCamera(this);

    this.viewport.drag().pinch().wheel();
    this.enableDebugControls(import.meta.env.DEV);

    this.worldContainer = new PIXI.Container();
    this.sceneContainer = new PIXI.Container();

    this.app.stage.addChild(this.viewport);
    this.app.stage.addChild(this.sceneContainer);
    this.app.stage.addChild(this.introScreen.container);

    /*
      We need to create a giant map texture to render
      all the static (non-moving) graphics in the map.

      I tried rendering everything as tiling sprites,
      but it is was too resource demanding.
    */
    this.backgroundTexture = this.newRenderTexture();
    this.backgroundSprite = new PIXI.Sprite();

    this.viewport.addChild(this.worldContainer);
    this.debug = new Debugger(this);

    // Load Episode 1 assets/scripts
    this.script = new Episode1(this);

    this.sign = new GameSign(this, this.engineType);
    this.inventory = new GameInventory(this, this.engineType);

    this.sound = new GameSound(this.engineType, episode);

    const assetLanguage =
      this.engineType === EngineType.Dexter ? "en" : language;

    loadAssets(episode, assetLanguage, () => {
      console.log("Done loading assets!");
      this.init(episode);
    });

    // Add our update function to run every browser frame
    this.app.ticker.add((dt) => {
      try {
        this.update(dt);
      } catch (error) {
        this.inventory.closeInventory();
        const message = [
          "Runtime Error! This shouldn't happen! Report this error and what you were doing to GitHub.",
          "",
          "The game might not work as expected from now on.",
          "",
          "Error:",
          (error as Error).message,
        ];
        this.sign.showMessage(message.join("\n"));
        console.log(error);
      }
    });
  }

  public addScene(name: string, scene: GameScene) {
    this.scenes.push({ name, scene });
    this.sceneContainer.addChild(scene.container);
  }

  public closeScene() {
    if (this.currentScene) {
      this.currentScene.exit();
      this.resetMapObjects(this.player.currentMap);
      this.player.setStatus(PlayerStatus.MOVE);
      this.viewport.visible = true;
      this.currentScene.container.visible = false;
      this.currentScene = undefined;
    }
  }

  public playScene(name: string) {
    console.log("Playing scene: ", name);
    const entry = this.scenes.find((s) => s.name == name);

    if (entry) {
      this.player.setStatus(PlayerStatus.STOP);
      this.viewport.visible = false;
      entry.scene.container.visible = true;
      entry.scene.init();
      entry.scene.resize();
      entry.scene.play();
      this.currentScene = entry.scene;
    } else {
      console.log("Scene not found!", name);
    }
  }

  public resize() {
    this.camera.setScale();
    this.camera.snapCameraToMap(this.currentMap);
    this.sign.resize();
    this.inventory.resize();
    if (this.currentScene) {
      this.currentScene.resize();
    }
    this.introScreen.resize(this);
    this.script.resize();
  }

  private newRenderTexture() {
    return PIXI.RenderTexture.create({
      width: 4000,
      height: 4000,
    });
  }

  private update(delta: number) {
    const now = Date.now();
    const scene = this.currentScene;

    if (scene) {
      if (scene.isPlaying()) {
        if (now < scene.lastUpdate + scene.frameRate) {
          scene.tick(now);
        } else {
          scene.nextFrame(now);
        }
      }
      return;
    }

    const moveables: MovableGameObject[] = [this.player, ...this.movingObjects];

    if (now < this.lastUpdate + this.MSperTick) {
      this.camera.tick();
      if (this.smoothAnimations) {
        for (const obj of moveables) {
          if (obj.inWalkingAnimation) {
            const endTime = obj.walkAnimStartMS + this.MSperTick;
            const completed = this.MSperTick - (endTime - now);
            const percentage = completed / this.MSperTick;
            const dx = percentage * (obj.nextPos.x - obj.lastPos.x);
            const dy = percentage * (obj.nextPos.y - obj.lastPos.y);
            obj.setPosition(obj.lastPos.x + dx, obj.lastPos.y + dy);
          }
        }
      }

      if (
        this.camera.getMode() == CameraMode.CENTER_ON_PLAYER &&
        this.player.inWalkingAnimation
      ) {
        this.camera.centerCameraOnPlayer();
      }

      return;
    }

    for (const obj of moveables) {
      if (obj.inWalkingAnimation) {
        obj.endMove();
      }
    }

    // Remove any non auto-walking entities
    this.movingObjects = this.movingObjects.filter(
      (obj) => obj.data.move.COND == GameObjectMoveCond.AUTO
    );

    this.lastUpdate = now;

    // Update film loop objects with next frame texture
    this.updateFilmLoopObjects();

    if (this.player.status == PlayerStatus.MOVE) {
      this.updateAutoMoveObjects();
      this.updateNameChecks();
    }

    if (this.introScreen.inIntro) {
      if (this.keyPressed(Key.ENTER)) {
        this.introScreen.close(this);
      }
      return;
    }

    if (this.sign.isOpen() || this.inventory.isOpen()) {
      if (this.sign.isOpen()) {
        if (this.keyPressed(Key.ENTER)) {
          this.sign.closeMessage();
        }
      }
      if (this.inventory.isOpen()) {
        if (this.keyPressed(Key.ENTER)) {
          this.inventory.closeInventory();
        }
      }
    } else {
      if (
        !this.player.inWalkingAnimation &&
        this.player.status == PlayerStatus.MOVE
      ) {
        const left =
          this.keyPressed(Key.LEFT) || this.keyPressed(Key.A) ? -1 : 0;
        const right =
          this.keyPressed(Key.RIGHT) || this.keyPressed(Key.D) ? 1 : 0;
        const up = this.keyPressed(Key.UP) || this.keyPressed(Key.W) ? -1 : 0;
        const down =
          this.keyPressed(Key.DOWN) || this.keyPressed(Key.S) ? 1 : 0;
        this.movePlayer(left + right, up + down);
      }
      if (this.keyPressed(Key.ENTER)) {
        this.inventory.openInventory();
      }
    }
    this.keysPressed.delete(Key.ENTER);
    this.keysPressed.delete(Key.SPACE);
  }

  public updateAutoMoveObjects() {
    const pp = this.player.getPosition();
    const ps = this.player.sprite;
    const playerRect: Rect = {
      x: pp.x - ps.width / 2,
      y: pp.y - ps.height / 2,
      width: ps.width,
      height: ps.height,
    };

    for (const obj of this.movingObjects) {
      const directions = getAutoMoveDirections(obj);
      if (directions.length === 0) {
        continue;
      }

      obj.speed = 4;
      if (obj.moveDirection < 0 || obj.moveDirection >= directions.length) {
        obj.moveDirection = randBetween(0, directions.length - 1);
      }

      const pickNewDirection = () => {
        obj.moveDirection = (obj.moveDirection + 1) % directions.length;
      };

      if (!obj.isVisible()) {
        pickNewDirection();
        continue;
      }

      const [dx, dy] = directions[obj.moveDirection];
      const nextPos = this.posAfterDeltaMove(obj, dx, dy);
      const nextRect: Rect = {
        x: nextPos.x,
        y: nextPos.y,
        width: obj.width,
        height: obj.height,
      };

      if (
        !rectAinRectB(nextRect, obj.getMoveBounds()) ||
        !this.canMoveGameObject(obj, nextPos)
      ) {
        pickNewDirection();
        continue;
      }

      const inPlayer = intersect(obj.getRect(), playerRect);
      if (!inPlayer && intersect(nextRect, playerRect)) {
        pickNewDirection();
        continue;
      }

      obj.initMove({ x: obj.posX, y: obj.posY }, nextPos);

      if (randBetween(1, 20) === 1) {
        pickNewDirection();
      }
    }
  }

  private updateNameChecks() {
    for (const obj of this.namedObjects) {
      if (!obj.isVisible()) {
        continue;
      }
      const name = obj.data.item.name;
      if (this.inventory.has(name)) {
        continue;
      }
      const objRect = obj.getRect();
      const objLoc = getObjectLoc(obj);
      for (const other of this.namedObjects) {
        if (
          other === obj ||
          !other.isVisible() ||
          other.mapName !== obj.mapName ||
          other.data.item.name !== name ||
          this.inventory.has("got" + name)
        ) {
          continue;
        }
        const otherRect = other.getRect();
        const otherCompare = isShapeObject(other)
          ? {
              x: otherRect.x + Math.trunc(otherRect.width / 2),
              y: otherRect.y + Math.trunc(otherRect.height / 2),
            }
          : getObjectLoc(other);
        const otherLoc = getObjectLoc(other);
        const sameLoc =
          otherCompare.x === objLoc.x && otherCompare.y === objLoc.y;
        const insideRect =
          otherLoc.x >= objRect.x &&
          otherLoc.x < objRect.x + objRect.width &&
          otherLoc.y >= objRect.y &&
          otherLoc.y < objRect.y + objRect.height;
        if (sameLoc || insideRect) {
          this.inventory.names.push(name);
          this.inventory.addAct("got" + name);
          break;
        }
      }
    }
  }

  public setFilmLoopObjects() {
    this.gameObjects.map((obj) => {
      if (obj.member in this.filmLoopData) {
        obj.isFrameObject = true;
        this.filmLoopObjects.push(obj);
      }
    });
  }

  private updateFilmLoopObjects() {
    this.filmLoopObjects.map((obj) => {
      const filmLoop = this.filmLoopData[obj.member];
      // handle texture
      if (filmLoop.texture) {
        //console.log("texture", obj)
        const textures = filmLoop.texture.loopTextures;
        if (obj.frame % filmLoop.texture.delay === 0) {
          const tex = getMemberTexture(
            textures[obj.frameIndex++ % textures.length]
          );
          obj.sprite.texture = tex!;
          if (obj.frameIndex > textures.length) {
            obj.frameIndex = 0;
          }
        }
        obj.frame++;
      }
      // handle callback film loops
      else if (filmLoop.callback) {
        filmLoop.callback(obj);
        obj.frame++;
      }
    });
  }

  private posAfterDeltaMove(obj: GameObject, dx: number, dy: number): Pos {
    const pos = obj.getRect();
    const newX = pos.x + dx * obj.speed;
    const newY = pos.y + dy * obj.speed;
    return { x: newX, y: newY };
  }

  /*
    Move a game object in x, y direction.
    This is affected by the collision bug with FLORs.
    That being, if a FLOR tile comes before a pushable WALL,
    the floor tile gets preference and everything below it
    is treated like it is a walkable surface, even if it
    is a pushabale wall.

    It probably never appeared in the original game
    becuase objects weren't allowed to be pushed
    outside of the maps that they reside in
  */
  private canMoveGameObject(gameObj: GameObject, toPos: Pos): boolean {
    const newRect: Rect = {
      x: toPos.x,
      y: toPos.y,
      width: gameObj.width,
      height: gameObj.height,
    };

    const mapRect = getMapRect(gameObj.mapName);

    // If the new position is outside of the current map, disallow pushing
    if (rectAinRectB(newRect, mapRect) == false) {
      return false;
    }

    const testRect: Rect =
      gameObj.data.item.type == GameObjectType.CHAR
        ? {
            x: newRect.x + 2,
            y: newRect.y + 2,
            width: newRect.width - 4,
            height: newRect.height - 4,
          }
        : newRect;

    const collisionObject = this.gameObjects.find(
      (obj) =>
        obj !== gameObj &&
        obj.isVisible() &&
        obj.mapName === gameObj.mapName &&
        (obj.data.item.type == GameObjectType.WALL ||
          obj.data.item.type == GameObjectType.CHAR) &&
        intersect(testRect, obj.getRect())
    );

    // If we aren't going to hit anything, return true
    return collisionObject === undefined;
  }

  private movePlayer(dx: number, dy: number) {
    this.debug.updateItemText();

    // player isn't moving, stop the walking sound
    if (dx == 0 && dy == 0) {
      // TODO
      return;
    }

    const pos = this.player.getPosition();
    const newX = pos.x + dx * this.player.speed;
    const newY = pos.y + dy * this.player.speed;

    // TODO

    // Check to see if we need to scroll the map
    // This should be a toggleable setting in the future

    // Check interaction with game objects
    // Search through objects in reverse order
    // Get the first object that we collide with

    // This could be a tiny bug if the player's texture is
    //  supposed to change and it's not a 32x32 size
    const newPlayerRect = this.player.getCollisionRectAtPoint(newX, newY);

    if (!rectAinRectB(newPlayerRect, this.worldRect!)) {
      return;
    }

    const collisionObject = this.gameObjects.find(
      (obj) => obj.isVisible() && intersect(newPlayerRect, obj.getRect())
    );

    if (collisionObject === undefined) {
      console.log("No game object was found where you tried to walk!");
      return;
    }

    // Determine if this object has a message to show.
    const messages = collisionObject.data.message;

    // TODO: possibly try to clean up this mess in the future
    // It just looks sloppy, but I wrote it this way to match
    // the logic of the original game.
    let message = "";

    if (messages.length > 0) {
      console.log(collisionObject);
      // Find the message which is relavant to our player's state
      for (const m of messages) {
        if (!m.plrAct && !m.plrObj) {
          message = m.text;
          continue;
        }
        if (!m.plrObj && m.plrAct) {
          if (this.inventory.has(m.plrAct)) {
            message = m.text;
            break;
          }
          continue;
        }
        if (m.plrObj && !m.plrAct) {
          if (this.inventory.has(m.plrObj)) {
            message = m.text;
            break;
          }
          continue;
        }
        if (m.plrObj && m.plrAct) {
          if (this.inventory.has(m.plrObj) && this.inventory.has(m.plrAct)) {
            message = m.text;
            break;
          }
        }
      }
    }

    if (message) {
      if (
        this.engineType !== EngineType.Dexter &&
        (collisionObject.data.item.type == GameObjectType.CHAR ||
          collisionObject.data.item.type == GameObjectType.ITEM)
      ) {
        this.sign.showCharacterMessage(collisionObject.member, message);
      } else {
        this.sign.showMessage(message);
      }
    }

    const conds = collisionObject.data.item.COND.filter(
      (c): c is GameObjectCond => c !== null
    );

    let getItem = false;
    let condIndex = -1;
    let itemSoundName = "";

    if (conds.length > 0) {
      for (const c of conds) {
        condIndex++;
        itemSoundName = c.giveObj;
        if (!c.hasObj && !c.hasAct) {
          // console.log("!hasObj && !hasAct");
          getItem = true;
          continue;
        }
        if (!c.hasObj && c.hasAct) {
          // console.log("!hasObj && hasAct");
          if (this.inventory.has(c.hasAct)) {
            getItem = true;
          }
          break;
          // Possible bug? Check this if there are problems in game
          // continue;
        }
        if (c.hasObj && !c.hasAct) {
          // console.log("hasObj && !hasAct");
          if (this.inventory.has(c.hasObj)) {
            getItem = true;
            this.inventory.removeItem(c.hasObj);
          }
          break;
        }
        if (c.hasObj && c.hasAct) {
          // console.log("hasObj && hasAct");
          if (this.inventory.has(c.hasObj) && this.inventory.has(c.hasAct)) {
            getItem = true;
            this.inventory.removeItem(c.hasObj);
          }
          break;
        }
      }
    }

    if (getItem) {
      const c = conds[condIndex];
      const canStack =
        this.engineType === EngineType.Dexter &&
        collisionObject.data.item.type === GameObjectType.ITEM;
      if (
        c.giveObj &&
        (canStack || !this.inventory.has(c.giveObj)) &&
        !this.inventory.has("got" + c.giveObj)
      ) {
        this.inventory.addItem(c.giveObj);

        if (this.engineType === EngineType.Dexter) {
          this.inventory.displayBarItem(c.giveObj);
        }

        if (this.engineType === EngineType.Scooby && c.giveObj === "nobats") {
          this.stopScoobyItemSounds();
        }

        if (!this.inventory.banned.has(c.giveObj)) {
          this.sign.setOnClose(() => {
            // for some reason I have to wrap this in a timeout
            // or else the inventory won't display...
            // stupid bugs, but who cares at this point
            // I'm not going to be the one who figures out
            // why it doesn't work the normal way
            setTimeout(() => {
              this.inventory.openInventory(c.giveObj);
            }, 1);
          });
        }
      }
      if (c.giveAct && !this.inventory.has(c.giveAct)) {
        this.inventory.addAct(c.giveAct);
      }
    }

    if (this.engineType === EngineType.Scooby && message) {
      this.sign.setOnClose(() => this.playScoobyItemSound(itemSoundName));
    }

    let inWater = false;

    // Switch over object type and handle each case differently
    switch (collisionObject.data.item.type) {
      case GameObjectType.FLOR:
        break;
      case GameObjectType.CHAR:
      case GameObjectType.WALL: {
        if (collisionObject.data.move.COND == GameObjectMoveCond.PUSH) {
          const toPos = this.posAfterDeltaMove(collisionObject, dx, dy);
          if (this.canMoveGameObject(collisionObject, toPos)) {
            // Make sure the player doesn't collide with something
            // in his new coordinates that isn't the push object
            const futureCollision = this.gameObjects.find(
              (obj) =>
                obj.isVisible() &&
                intersect(newPlayerRect, obj.getRect()) &&
                obj.data.item.type == GameObjectType.WALL &&
                obj != collisionObject
            );

            if (futureCollision) {
              return;
            }

            const lastPos = {
              x: collisionObject.posX,
              y: collisionObject.posY,
            };
            collisionObject.initMove(lastPos, toPos);
            this.movingObjects.push(collisionObject);
            this.sound.once(this.sound.push);
            break;
          }
          return;
        }
        if (collisionObject.data.item.type == GameObjectType.WALL && !message) {
          if (this.engineType !== EngineType.Scooby) {
            this.sound.once(this.sound.bump);
          } else {
            const bumpSounds = ["bump", "ruh_oh", undefined, undefined];
            const randIndex = Math.floor(Math.random() * bumpSounds.length);
            // console.log(randIndex)
            const randSound = bumpSounds[randIndex];
            if (randSound !== undefined) {
              if (
                !this.sound.soundBank["bump"].playing() &&
                !this.sound.soundBank["ruh_oh"].playing()
              ) {
                this.sound.dynamicSoundOnce(randSound);
              }
            }
            this.sound.dynamicSoundOnce("bloop");
          }
        }
        return;
      }
      case GameObjectType.ITEM: {
        this.removeGameObject(collisionObject);
        break;
      }
      case GameObjectType.WATER: {
        // only allow water travel if you have a boat
        if (!this.inventory.has("scuba")) {
          this.sign.showMessage(this.gameData!.walkIntoWater);
          return;
        }
        inWater = true;
        break;
      }
      case GameObjectType.DOOR: {
        const data = collisionObject.data.item.name.split("=");
        const action = data[0].toUpperCase();

        this.sound.chimes.play();

        switch (action) {
          case "FRAME": {
            this.playScene(data[1]);
            return;
          }
          case "ROOM": {
            const coords = data[1].split(".").map((x) => parseInt(x));
            const mapX = coords[0].toString().padStart(2, "0");
            const mapY = coords[1].toString().padStart(2, "0");
            const map = mapX + mapY;
            const x = coords[2];
            const y = coords[3];
            this.script.onNewMap(map);
            this.setMap(map);
            this.resetMapObjects(map);
            this.player.setMapAndPosition(map, x, y);
            this.camera.snapCameraToMap(map);

            return;
          }
        }

        console.log(data);
        break;
      }
      default:
        console.log(collisionObject);
        break;
    }

    const newState = inWater ? PlayerState.BOAT : PlayerState.NORMAL;
    this.player.state = newState;

    // Update map and do bookkeeping when leaving a zone
    const nextMap = this.gameObjects.find(
      (obj) =>
        obj.mapName !== this.player.currentMap &&
        obj.isVisible() &&
        intersect(newPlayerRect, obj.getRect())
    );

    const fullyInMap = rectAinRectB(
      newPlayerRect,
      getMapRect(this.player.currentMap)
    );

    if (nextMap && !fullyInMap) {
      //console.log("from", this.player.currentMap, "to:", nextMap.mapName);
      const pos = this.player.getPosition();
      const bounds = getMapRect(nextMap.mapName);

      let nextX = pos.x;
      let nextY = pos.y;

      if (nextX < bounds.x) {
        nextX = bounds.x + 16;
      }

      if (nextY < bounds.y) {
        nextY = bounds.y + 16;
      }

      if (nextX > bounds.x + bounds.width) {
        nextX = bounds.x + bounds.width - 16;
      }

      if (nextY > bounds.y + bounds.height) {
        nextY = bounds.y + bounds.height - 16;
      }

      let nextPos: Pos;

      if (this.camera.getMode() == CameraMode.PAN_BETWEEN_MAPS) {
        nextPos = { x: nextX, y: nextY };

        // pan scooby as well
        if (this.engineType === EngineType.Scooby) {
          const delta = { ...nextPos };
          delta.x -= pos.x;
          delta.y -= pos.y;

          // ugly hack to fix camera panning when moving north
          // Idk why it's so broken but I don't care at all to understand it
          // we're just gonna hotfix it
          if (delta.y === 0 && delta.x === 0) {
            nextPos.y -= 32;
            this.player.scooby.y -= 32;
          }

          this.player.scooby.x += delta.x;
          this.player.scooby.y += delta.y;
        }
      } else {
        nextPos = { x: newX, y: newY };
      }
      this.player.initMove(pos, nextPos);

      this.script.onNewMap(nextMap.mapName);

      if (this.engineType === EngineType.Scooby) {
        this.stopScoobyItemSounds();
        this.player.skipScoobyStep = true;
      }

      this.player.lastMap = this.player.currentMap;
      this.player.currentMap = nextMap.mapName;
      this.resetMapObjects(this.player.currentMap);
      this.camera.panToMap(this.player.currentMap);
    } else {
      const lastPos = this.player.getPosition();
      const nextPos = { x: newX, y: newY };
      this.player.initMove(lastPos, nextPos);
    }

    const nextFrame = this.player.frameOfAnimation + 1;
    this.player.frameOfAnimation =
      nextFrame > this.player.getAnimationFrameCount() ? 1 : nextFrame;

    if (dx > 0) this.player.characterDirection = PlayerDirection.RIGHT;
    if (dx < 0) this.player.characterDirection = PlayerDirection.LEFT;
    if (dx == 0)
      this.player.characterDirection = this.player.horizontalDirection;

    if (this.player.state == PlayerState.NORMAL)
      this.player.horizontalDirection = this.player.characterDirection;

    if (dy > 0) this.player.characterDirection = PlayerDirection.DOWN;
    if (dy < 0) this.player.characterDirection = PlayerDirection.UP;

    this.player.refreshTexture();
  }

  public updateAllVisibility() {
    this.gameObjects.map((obj) => this.updateVisibility(obj));
  }

  private updateVisibility(object: GameObject) {
    let showObj = false;
    let secret = false;
    const v = object.data.item.visi;

    if (v.visiObj || v.visiAct) {
      if (this.inventory.has(v.visiObj) || this.inventory.has(v.visiAct)) {
        showObj = true;
        secret = true;
      } else {
        showObj = false;
      }
    } else {
      const hasItem = this.inventory.has(v.inviObj);
      const hasAct = this.inventory.has(v.inviAct);
      showObj = hasItem || hasAct ? false : true;
    }

    if (
      secret &&
      !object.isVisible() &&
      object.mapName === this.player.currentMap
    ) {
      this.sound.once(this.sound.secret);
    }

    if (showObj && !object.isVisible()) {
      this.resetObjectPosition(object);
    }

    object.setVisible(showObj);
  }

  private removeGameObject(object: GameObject) {
    object.sprite.parent.removeChild(object.sprite);
    const index = this.gameObjects.findIndex((o) => o === object);
    this.gameObjects.splice(index, 1);
  }

  private playScoobyItemSound(itemName: string) {
    const sound = SCOOBY_ITEM_SOUNDS[itemName];
    if (sound) {
      this.sound.soundBank[sound]?.play();
    }
  }

  private stopScoobyItemSounds() {
    Object.values(SCOOBY_ITEM_SOUNDS).forEach((sound) =>
      this.sound.soundBank[sound]?.stop()
    );
  }

  private resetObjectPosition(obj: GameObject) {
    const pos = { x: obj.originalPosX, y: obj.originalPosY };
    obj.inWalkingAnimation = false;
    obj.lastPos = pos;
    obj.nextPos = pos;
    obj.movePos = pos;
    obj.setPosition(pos.x, pos.y);
  }

  private resetMapObjects(mapName: string) {
    this.gameObjects
      .filter(
        (obj) =>
          obj.mapName == mapName &&
          obj.data.move.COND != GameObjectMoveCond.NONE &&
          (obj.posX != obj.originalPosX || obj.posY != obj.originalPosY)
      )
      .forEach((obj) => this.resetObjectPosition(obj));
  }

  public keyPressed(key: Key): boolean {
    const result = this.keysPressed.has(key);
    if (key == Key.ENTER) {
      return result || this.keyPressed(Key.SPACE);
    }
    return result;
  }

  private init(episode: string) {
    if (!import.meta.env.DEV) {
      window.onbeforeunload = () => {
        return "Are you sure you want to leave?";
      };
    }

    this.player.init();
    this.initObjects();
    this.initWorldInfo();

    switch (episode) {
      case "2":
        this.script = new Episode2(this);
        break;
      case "3":
        this.script = new Episode3(this);
        break;
      case "4":
        this.script = new Episode4(this);
        break;
      case "scooby-1":
        this.script = new Scooby1(this);
        break;
      case "scooby-2":
        this.script = new Scooby2(this);
        break;
      case "dexter":
        this.script = new Dexter(this);
        break;
      default:
        this.script = new Episode1(this);
        break;
    }
    this.script.init();
    this.initRenderObjects();

    if (this.engineType === EngineType.Scooby) {
      this.viewport.addChild(this.player.scooby);
    }

    this.viewport.addChild(this.player.sprite);

    this.debug.init();
    this.sign.init();
    this.inventory.init();

    this.gameData = Loader.shared.resources["game"].data;

    if (this.engineType === EngineType.CCSR)
      this.inventory.initItems(this.gameData!.inventory);

    this.app.renderer.addListener("resize", () => {
      this.resize();
    });

    document.getElementById("game-container")!.appendChild(this.app.view);

    this.introScreen.init(this);
  }

  private initObjects() {
    this.backgroundTexture = this.newRenderTexture();
    this.viewport.removeChild(this.worldContainer);
    this.worldContainer = new PIXI.Container();
    this.viewport.addChild(this.worldContainer);
    this.gameObjects = [];
    const data: GameMapArea[] = Loader.shared.resources["map"].data;
    const messages: GameMessages = Loader.shared.resources["messages"].data;

    // Convert all objects in map data to GameObjects
    for (const area of data) {
      // Do not load unused maps.
      // They have a suffix and are longer than 4 characters
      if (area.name.length > 4) {
        continue;
      }

      for (const obj of area.data) {
        // Either the parser is bugged or there is a bug in the map data
        // for episode 2, there's an object which is bad. Skip past it.
        if (obj.member === undefined) {
          continue;
        }

        // Replace the message text with the translation for the chosen language
        if (messages) {
          for (const msg of obj.data.message) {
            const msgHash = hash
              .sha256()
              .update(msg.text)
              .digest("hex")
              .slice(0, Object.keys(messages)[0].length);
            if (msgHash in messages) {
              msg.text = messages[msgHash];
            }
          }
        }

        const gameObject = new GameObject(obj, area.name);
        this.gameObjects.push(gameObject);
      }
    }
  }

  private initRenderObjects() {
    // Loop through all static objects and render them to the background
    // We must sort them by objects that use tiles first to render it properly,
    // but we don't want to actually mess up the order of the original data.
    this.gameObjects
      .filter((x) => x.isStatic())
      .map((obj) => {
        this.drawObjectToBackground(obj);
      });

    // Update background sprite texture and add it to scene
    this.backgroundSprite.texture = this.backgroundTexture;
    this.backgroundSprite.texture.update();
    this.worldContainer.addChild(this.backgroundSprite);

    // Now add all of the dyanmic sprites to the scene.
    this.gameObjects
      .filter((x) => !x.isStatic())
      .map((obj) => {
        this.worldContainer.addChild(obj.sprite);
      });

    // Reverse the order of game objects from bottom to top
    // THIS IS IMPORTANT FOR HOW THE COLLISION IS DETERMINED
    this.gameObjects.reverse();

    this.updateAllVisibility();

    // Get a collection of movable objects to update each frame
    this.movingObjects = this.gameObjects.filter((obj) => {
      return obj.data.move.COND === GameObjectMoveCond.AUTO;
    });

    this.namedObjects = this.gameObjects.filter((obj) => {
      const name = obj.data.item.name;
      return name && !name.includes("=");
    });

    console.log("Game objects: " + this.gameObjects.length);
    console.log("Scene objects: " + this.worldContainer.children.length);
  }

  private drawObjectToBackground(object: GameObject) {
    this.app.renderer.render(object.sprite, {
      clear: false,
      renderTexture: this.backgroundTexture,
    });
  }

  public setMap(mapName: string) {
    this.currentMap = mapName;
  }

  public getMap(): string {
    return this.currentMap;
  }

  private initWorldInfo() {
    const mapSet = new Set<string>();
    this.gameObjects.map((obj) => mapSet.add(obj.mapName));
    const xMax = Math.max(
      ...Array.from(mapSet).map((s) => parseInt(s.slice(0, 2)))
    );
    const yMax = Math.max(
      ...Array.from(mapSet).map((s) => parseInt(s.slice(2, 4)))
    );
    this.numMapsX = xMax;
    this.numMapsY = yMax;
    this.worldRect = {
      x: 0,
      y: 0,
      width: this.numMapsX * MAP_WIDTH,
      height: this.numMapsY * MAP_HEIGHT,
    };
  }

  private enableDebugControls(enabled: boolean) {
    const cb = enabled
      ? (x: string) => this.viewport.plugins.resume(x)
      : (x: string) => this.viewport.plugins.pause(x);
    cb("drag");
    cb("pinch");
    cb("wheel");
  }
}

export function getMemberTexture(
  memberName: string,
  resource: string = "textures"
) {
  let name = memberName.toLowerCase();
  name = name + ".png";
  name = name.replace(".x.", ".");

  const translated = PIXI.Loader.shared.resources["translated"];
  if (translated) {
    if (translated.spritesheet?.textures[name]) {
      return translated.spritesheet.textures[name];
    }
  }

  return PIXI.Loader.shared.resources[resource].spritesheet?.textures[name];
}

export function getMapsRect(topLeft: string, bottomRight: string): Rect {
  const TL = getMapRect(topLeft);
  const BR = getMapRect(bottomRight);

  const xs =
    parseInt(bottomRight.slice(0, 2)) - parseInt(topLeft.slice(0, 2)) + 1;
  const ys =
    parseInt(bottomRight.slice(2, 4)) - parseInt(topLeft.slice(2, 4)) + 1;

  const width = xs * TL.width;
  const height = ys * TL.height;

  const result = {
    x: TL.x,
    y: TL.y,
    width,
    height,
  };
  console.log(topLeft, TL, bottomRight, BR, result);
  return result;
}

export function getMapRect(mapName: string): Rect {
  const offset = getMapOffset(mapName);
  return {
    x: offset.x * MAP_WIDTH,
    y: offset.y * MAP_HEIGHT,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
  };
}

/*
    Maps are laid out in a grid pattern, and named XXYY
    X increases left to right, starting at 01
    Y increases top to bottom, starting at 01.
*/
export function getMapOffset(mapName: string) {
  const xIndex = mapName.substring(0, 2);
  const yIndex = mapName.substring(2, 4);

  // Subtract 1 to convert to zero based indexing.
  return {
    x: parseInt(xIndex) - 1,
    y: parseInt(yIndex) - 1,
  };
}

const SCOOBY_ITEM_SOUNDS: { [item: string]: string } = {
  seebats: "bunch_o_bats",
  max: "ghost_02",
};

function getAutoMoveDirections(obj: GameObject): [number, number][] {
  const move = obj.data.move;
  const directions: [number, number][] = [];
  if (move.U) directions.push([0, -1]);
  if (move.L) directions.push([-1, 0]);
  if (move.D) directions.push([0, 1]);
  if (move.R) directions.push([1, 0]);
  return directions;
}

function isShapeObject(obj: GameObject) {
  return obj.member.toLowerCase().includes("tile");
}

function getObjectLoc(obj: GameObject): Pos {
  if (isShapeObject(obj)) {
    return { x: obj.posX, y: obj.posY };
  }
  return {
    x: obj.posX + Math.round(obj.width / 2),
    y: obj.posY + Math.round(obj.height / 2),
  };
}

export function randBetween(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1) + min);
}

/*
  GPU PROFILING TESTS

  EMPTY            = 14% GPU
  25 TilingSprites = 33% GPU
  34 TilingSprites = 37% GPU
  34 Sprites       = 14% GPU
  1345 Sprites     = 19% GPU
*/
