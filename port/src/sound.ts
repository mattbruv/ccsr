import { Howl } from "howler";
import { EngineType } from "./game";
const DEXTER_THEMES = [
  "wwf_intro_screen",
  "wwf_theme_01",
  "wwf_asian_01",
  "wwf_latin_01",
];

const DEXTER_SOUNDS = [
  "bloop",
  "chimes",
  "discover",
  "message",
  "push",
  "walk",
  ...DEXTER_THEMES,
];

export class GameSound {
  public walk: Howl;
  public boat: Howl;
  public bump: Howl;
  public push: Howl;
  public chimes: Howl;
  public message: Howl;
  public secret: Howl;
  public correct: Howl;
  public incorrect: Howl;
  public click: Howl;
  public win: Howl;
  public lose: Howl;

  // Episode 1:
  public pop?: Howl;
  public water?: Howl;
  public squeak?: Howl;

  // Episode 2:
  public robot?: Howl;
  public headPop?: Howl;
  public headBounce?: Howl;
  public alarm?: Howl;

  // Episode 3:
  public rumble?: Howl;
  public volcano?: Howl;

  // Episode 4:
  public crowd?: Howl;
  public disco?: Howl;

  private theme: Howl;
  private theme1: Howl;
  private theme2: Howl;
  private themeSelect = 1;
  private numTimesMain = 1;
  private currentTheme: Howl;

  private engine: EngineType;
  private root: string;

  public soundBank: { [key: string]: Howl } = {};

  constructor(engine: EngineType, episode: string) {
    this.engine = engine;
    const root = `./assets/${episode}/sound/`;
    this.root = root;

    this.walk = new Howl({
      src: this.src("walk.wav"),
      preload: this.canLoad("walk.wav"),
      loop: true,
    });
    this.push = new Howl({
      src: this.src("push.wav"),
      preload: this.canLoad("push.wav"),
    });
    this.boat = new Howl({
      src: this.src("boat.wav"),
      preload: this.canLoad("boat.wav"),
      loop: true,
    });
    this.bump = new Howl({
      src: this.src("bump.wav"),
      preload: this.canLoad("bump.wav"),
    });
    this.chimes = new Howl({
      src: this.src("chimes.wav"),
      preload: this.canLoad("chimes.wav"),
    });
    this.message = new Howl({
      src: this.src("message.wav"),
      preload: this.canLoad("message.wav"),
    });
    this.secret = new Howl({
      src: this.src("discover.wav"),
      preload: this.canLoad("discover.wav"),
    });
    this.correct = new Howl({
      src: this.src("correct.wav"),
      preload: this.canLoad("correct.wav"),
    });
    this.incorrect = new Howl({
      src: this.src("incorrect.wav"),
      preload: this.canLoad("incorrect.wav"),
    });
    this.click = new Howl({
      src: this.src("click.wav"),
      preload: this.canLoad("click.wav"),
    });
    this.win = new Howl({
      src: this.src("win.wav"),
      preload: this.canLoad("win.wav"),
    });
    this.lose = new Howl({
      src: this.src("lose.wav"),
      preload: this.canLoad("lose.wav"),
    });
    this.theme = new Howl({
      src: this.src("theme.main.wav"),
      preload: this.canLoad("theme.main.wav"),
    });
    this.theme1 = new Howl({
      src: this.src("theme.change.1.wav"),
      preload: this.canLoad("theme.change.1.wav"),
    });
    this.theme2 = new Howl({
      src: this.src("theme.change.2.wav"),
      preload: this.canLoad("theme.change.2.wav"),
    });

    // Episode 1
    if (episode === "1") {
      this.pop = new Howl({
        src: root + "pop.wav",
      });
      this.water = new Howl({
        src: root + "water.wav",
        loop: true,
      });
      this.squeak = new Howl({
        src: root + "squeak.wav",
        loop: true,
      });
    }

    // Episode 2
    if (episode === "2") {
      this.robot = new Howl({
        src: root + "robot.wav",
        loop: true,
      });

      this.headBounce = new Howl({
        src: root + "headBounce.wav",
      });

      this.headPop = new Howl({
        src: root + "headPop.wav",
      });

      this.alarm = new Howl({
        src: root + "alarm.wav",
        loop: true,
      });
    }

    // Episode 3
    if (episode === "3") {
      this.rumble = new Howl({
        src: root + "rumble.wav",
        loop: true,
      });

      this.volcano = new Howl({
        src: root + "volcano.wav",
      });
    }

    // Episode 4
    if (episode === "4") {
      this.crowd = new Howl({
        src: root + "crowd.wav",
        loop: true,
      });

      this.disco = new Howl({
        src: root + "disco.wav",
        loop: true,
      });
    }

    // ghetto as hell but who cares
    if (episode.toLowerCase().includes("scooby")) {
      const sounds = [
        "bloop", "bump", "bunch_o_bats",
        "chimes", "discover", "door_creak",
        "ghost_02", "howl", "message",
        "music_haunted_loop_01",
        "music_haunted_loop_02",
        "scooby dooby doo",
        "pipe.organ",
        "push", "ruh_oh"
      ];

      const loops = ["bunch_o_bats"]

      for (const sound of sounds) {
        this.soundBank[sound] = new Howl({
          src: root + sound + ".wav",
          loop: loops.includes(sound)
        });
      }

      // hack in the theme music
      this.theme = this.soundBank["music_haunted_loop_01"];
      this.theme1 = this.soundBank["music_haunted_loop_02"];
    }

    if (engine === EngineType.Dexter) {
      for (const sound of DEXTER_SOUNDS) {
        this.soundBank[sound] = new Howl({
          src: root + sound + ".wav",
          loop: DEXTER_THEMES.includes(sound),
        });
      }
      this.theme = this.soundBank["wwf_intro_screen"];
    }

    this.currentTheme = this.theme;

    this.initTheme();
  }

  private src(file: string) {
    if (this.engine === EngineType.Dexter && file === "bump.wav") {
      return this.root + "bloop.wav";
    }
    return this.root + file;
  }

  private canLoad(file: string) {
    if (this.engine !== EngineType.Dexter) {
      return true;
    }
    const name = file.replace(".wav", "");
    return DEXTER_SOUNDS.includes(name) || file === "bump.wav";
  }

  public setTheme(sound: string) {
    const next = this.soundBank[sound];
    if (!next) {
      return;
    }
    if (next !== this.currentTheme) {
      this.currentTheme.stop();
      this.currentTheme = next;
    }
    if (!next.playing()) {
      next.play();
    }
  }

  public stopTheme() {
    this.currentTheme.stop();
  }

  public dynamicSoundOnce(sound: string) {
    const howl = this.soundBank[sound];
    if (howl) {
      if (howl.playing() == false) {
        howl.play();
      }
    }
  }

  public once(sound: Howl) {
    if (sound.playing() == false) {
      sound.play();
    }
  }

  public setVolumeTheme(level: number) {
    this.theme.volume(level);
    this.theme1.volume(level);
    this.theme2.volume(level);
    DEXTER_THEMES.forEach((t) => this.soundBank[t]?.volume(level));
  }

  public setVolumeMaster(level: number) {
    const sounds = [
      this.walk,
      this.boat,
      this.bump,
      this.push,
      this.chimes,
      this.message,
      this.secret,
      this.correct,
      this.incorrect,
      this.click,
      this.win,
      this.lose,

      // Ep 1
      this.pop,
      this.water,
      this.squeak,

      // Ep 2
      this.alarm,
      this.robot,
      this.headBounce,
      this.headPop,

      // Ep 3
      this.rumble,
      this.volcano,

      // Ep 4
      this.crowd,
      this.disco,
    ];

    Object.entries(this.soundBank)
      .filter(
        (sound) =>
          !sound[0].includes("music_haunted_loop") &&
          !DEXTER_THEMES.includes(sound[0])
      )
      .forEach(sound => sounds.push(sound[1]));

    sounds.map((s) => s?.volume(level));
  }

  private initTheme() {
    this.theme.stop();
    this.theme1.stop();
    this.theme2.stop();
    //this.theme.play();

    const playMain = () => {
      this.theme.play();
      this.currentTheme = this.theme;
    };

    if (this.engine === EngineType.CCSR) {
      this.theme.on("end", () => {
        const choice = Math.floor(Math.random() * 3);
        if (choice === 0) {
          this.playMainTheme();
        } else {
          this.playChangeTheme(choice === 1 ? this.theme1 : this.theme2);
        }
      });

      this.theme1.on("end", () => this.playMainTheme());
      this.theme2.on("end", () => this.playMainTheme());
    }
    else if (this.engine === EngineType.Scooby) {
      this.theme.on("end", () => {
        //console.log("ON END", this.themeSelect)
        if (this.themeSelect++ >= 2) {
          // console.log("ON END")
          this.themeSelect = 1;
          this.currentTheme = this.theme1;
          this.theme1.play();
        }
        else {
          this.theme.play()
        }
      });
      this.theme1.on("end", playMain);
    }
  }

  private playMainTheme() {
    this.numTimesMain++;
    if (this.numTimesMain > 2) {
      this.playChangeTheme(Math.random() < 0.5 ? this.theme1 : this.theme2);
      return;
    }
    this.currentTheme = this.theme;
    this.theme.play();
  }

  private playChangeTheme(theme: Howl) {
    this.numTimesMain = 0;
    this.currentTheme = theme;
    theme.play();
  }

  public playTheme() {
    this.currentTheme.play();
  }

  public isThemePlaying() {
    return (
      this.currentTheme.playing() ||
      this.theme.playing() ||
      this.theme1.playing() ||
      this.theme2.playing()
    );
  }

  public pauseTheme() {
    this.currentTheme.pause();
  }
}
