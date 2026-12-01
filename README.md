# Starry & Midnight for Samsung TV

A home theater app for **Samsung smart TVs**. It connects to a media server you already have and shows your movies, shows, anime and music in its own hand-made designs.

Works with **Plex**, **Jellyfin**, **Emby** and **Starry & Midnight** servers.

I named it after my two boy cats, **Starrynight** and **Midnight**. They're the ones sitting in front of the moon. 🐾

**[☕ Support Starry & Midnight on Ko-fi](https://ko-fi.com/starrymidnightcinema)**

![Home: tonight's pick in the moon](docs/home.png)

> **Free for personal use.** You may look at the code, change it and share it. You may not sell it or use it for a business, and if you share it or the designs, **please credit Starry & Midnight**. The details are in [LICENSE.md](LICENSE.md). Because of the personal-use rule this is *source-available* rather than open source in the strict sense.

## What it looks like

| | |
|---|---|
| **Movies: Quiet lobby.** Big posters under the film you are on. | **TV shows: Box sets.** Your shows as cases on wooden shelves. |
| ![Movies](docs/movies.png) | ![TV shows](docs/tv.png) |
| **Anime: Manga.** Laid out like comic pages. | **Music: Record shelves.** Every album, single and song in order. |
| ![Anime](docs/anime.png) | ![Music](docs/music.png) |
| **Playing music: Record player.** The needle drops, and the record flips. | **Settings.** Choose a look for each part. |
| ![Record player](docs/record.png) | ![Settings](docs/settings.png) |

The pictures use an invented library with drawn posters. Every look also has a Classic version.

## What you need

- A Samsung smart TV (Tizen 3 from 2017, or newer).
- A Plex, Jellyfin, Emby or Starry & Midnight server on your home network.
- A computer with [Tizen Studio](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html), including the Samsung certificate and TV extensions. It is free.

Samsung doesn't allow ready-made app files from outside its store, so each person signs the app with their own free Samsung certificate.

## Put it on your TV

1. **Turn on Developer Mode on the TV.** Open Apps, press 1 2 3 4 5 on the remote, switch Developer Mode on, and type your computer's IP address. Restart the TV by holding the power button.
2. **Make a certificate.** In Tizen Studio open Certificate Manager, choose Samsung, then TV, and sign in with your Samsung account.
3. **Build it** (Windows PowerShell):
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\Build.ps1 -CertificateProfile YourProfileName
   ```
4. **Install it:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File tools\Install.ps1 -TvIP 192.168.1.50
   ```

On other systems, the same steps work with Tizen's `tizen build-web`, `tizen package` and `tizen install`.

## Connect your server

The app asks what kind of server you have the first time it opens.

| Server | How you sign in |
|---|---|
| **Plex** | The TV shows a code. Type it at plex.tv/link on your phone. |
| **Jellyfin** | Type the address (or let the TV find it), then use a Quick Connect code or your password. |
| **Emby** | Type the address, then your name and password. |
| **Starry & Midnight** | Type the address (or let the TV find it), then choose who is watching. |

A library with "Anime" in its name gets the manga look. You can change server in **Settings > Server and about**.

## Add-ons (off unless you turn them on)

**Settings > Add-ons** can play from the internet. It is off at first, and nothing about it shows until you switch it on.

- **Debrid accounts:** Real-Debrid, AllDebrid, Premiumize, Debrid-Link and TorBox. You type in your own key, and **My cloud** plays video files already in your account.
- **Add-on links:** addresses of add-ons you choose yourself.

This app comes with **no sources, no links and no accounts**. Only watch things you have the right to watch. Keys stay on your TV and are sent only to the service they belong to. They are saved in the TV's app storage without extra encryption, so use a key you can cancel.

Discover pages use the public Cinemeta and Kitsu catalogs for titles and posters. Trailers come from YouTube.

## What has been tested

- Every part was checked in a desktop browser under the TV's own security rules, against pretend Plex, Jellyfin, Emby and debrid servers (`tools/mock-servers.cjs`).
- The designs run on a 2017 and a 2020 Samsung TV with a Starry & Midnight server.
- **Not yet tested:** real Plex, Jellyfin and Emby servers, real debrid accounts, and TVs from other years. Reports are welcome in Issues.

Known limits: Plex Home PINs aren't asked for, My List for Plex is kept on the TV, and picture-based subtitles aren't shown.

## Try it without a TV

```sh
node tools/mock-servers.cjs
```

Open http://127.0.0.1:7468 and choose Jellyfin. The address is `127.0.0.1:7461`, the name `sam` and the password `popcorn`. Playing needs [ffmpeg](https://ffmpeg.org) installed.

Run the checks with `npm install playwright` and then `node tests/servers-check.cjs`.

## How it is put together

| File | What it does |
|---|---|
| `app/servers.js` | Talks to Plex, Jellyfin, Emby and Starry in one way |
| `app/tv.js` | Pages, remote control, settings and sign-in |
| `app/player.js` | The video player (Samsung AVPlay) |
| `app/sky.js` | Night sky home and Settings |
| `app/palace.js`, `boxsets.js`, `manga.js`, `vinyl.js` | The Movies, TV, Anime and Music designs |
| `app/debrid.js` | The optional add-ons |
| `src/tv.src.css` | The styles. After a change run `node tools/compat-css.cjs src/tv.src.css app/tv.css` |

TVs use old browsers, so the app sticks to plain JavaScript from before 2016: no frameworks and no build step.

## Support

The app is free. If you enjoy it, you can leave a tip on **[Ko-fi](https://ko-fi.com/starrymidnightcinema)**. Tips are optional and nothing is locked behind them.

## Credit

Designed by **Starry & Midnight** ([zmaya13](https://github.com/zmaya13)). If you share the app, a changed version, or any of the designs, please keep this line:

> Designs by Starry & Midnight, https://github.com/zmaya13/starry-midnight-tv

Not made by, or connected to, Samsung, Plex, Jellyfin, Emby or any debrid service. Those names belong to their owners.
