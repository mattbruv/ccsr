import * as React from "react";
import { Box, Container } from "@mui/system";
import { Alert, Card, CardMedia, Grid } from "@mui/material";

interface EpisodeCardProps {
  t: any;
  img: string;
  fallbackImg: string;
  language: string;
  episode: string;
  playEpisodeCB: (episode: string) => void;
}

function needsTranslation(lang: string, episode: string): boolean {
  const key = `${lang}-${episode}`;
  const help: string[] = [
    "pt-scooby-1",
    "pt-scooby-2",
    "pt-dexter",
    "es-dexter",
  ];
  return help.includes(key);
}

function EpisodeCard(props: EpisodeCardProps) {
  return (
    <div>
      <Card sx={{ maxWidth: 345, backgroundColor: "transparent" }}>
        <CardMedia
          onClick={() => props.playEpisodeCB(props.episode)}
          component="img"
          className="episode"
          image={props.img}
          onError={(event: React.SyntheticEvent<HTMLImageElement>) => {
            const image = event.currentTarget;
            if (!image.src.endsWith(props.fallbackImg)) {
              image.src = props.fallbackImg;
            }
          }}
          alt=""
        />
      </Card>
      {needsTranslation(props.language, props.episode) && (
        <Alert severity="error">{props.t.needsTranslation}</Alert>
      )}
    </div>
  );
}

interface SelectProps {
  t: any;
  playCB: (episode: string) => void;
  languageString: string;
}

export function SelectEpisode(props: SelectProps) {
  const img = (episode: string, lang?: string) => {
    const language = lang ? lang : "en";
    const str = `assets/${episode}/${language}/title.png`;
    return str;
  };

  return (
    <Box display="flex" justifyContent="center" alignItems="center">
      <Container maxWidth={false}>
        <Grid container spacing={1}>
          <Grid container justifyContent="center" item xs={12} md={12} lg={3}>
            <EpisodeCard
              t={props.t}
              playEpisodeCB={props.playCB}
              episode={"1"}
              language={props.languageString}
              img={img("1", props.languageString)}
              fallbackImg={img("1")}
            />
          </Grid>
          <Grid container justifyContent="center" item xs={12} md={12} lg={3}>
            <EpisodeCard
              t={props.t}
              playEpisodeCB={props.playCB}
              episode={"2"}
              language={props.languageString}
              img={img("2", props.languageString)}
              fallbackImg={img("2")}
            />
          </Grid>
          <Grid container justifyContent="center" item xs={12} md={12} lg={3}>
            <EpisodeCard
              t={props.t}
              playEpisodeCB={props.playCB}
              episode={"3"}
              language={props.languageString}
              img={img("3", props.languageString)}
              fallbackImg={img("3")}
            />
          </Grid>
          <Grid container justifyContent="center" item xs={12} md={12} lg={3}>
            <EpisodeCard
              t={props.t}
              playEpisodeCB={props.playCB}
              episode={"4"}
              language={props.languageString}
              img={img("4", props.languageString)}
              fallbackImg={img("4")}
            />
          </Grid>
        </Grid>
        <Grid
          container
          spacing={1}
          justifyContent="center"
          style={{ marginTop: "3rem" }}
        >
          {["scooby-1", "scooby-2", "dexter"].map((episode) => (
            <Grid
              container
              justifyContent="center"
              item
              xs={12}
              md={12}
              lg={3}
              key={episode}
            >
              <EpisodeCard
                t={props.t}
                playEpisodeCB={props.playCB}
                episode={episode}
                language={props.languageString}
                img={img(episode, props.languageString)}
                fallbackImg={img(episode)}
              />
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
}
