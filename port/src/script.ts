import { Game } from "./game";

export abstract class EpisodeScript {
  public game: Game;

  abstract init(): void;
  abstract onNewMap(nextMap: string): void;

  public onIntroClose(): void {
    this.game.sound.playTheme();
  }

  public resize(): void {}

  constructor(game: Game) {
    this.game = game;
  }
}
