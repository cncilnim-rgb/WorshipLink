# WorshipLink — User Guide (version 1.0.2)

A worship presentation app for songs and scripture, in the spirit of EasyWorship, ProPresenter and FreeShow.

It comes two ways, and both are the same app:
- a **desktop app** for Windows, Mac and Linux, installed on each computer with one installer file (1.1.0). Use it on the computers that drive the projector.
- a **website** (hosted on Cloudflare) that runs in Chrome or Edge on any computer, and in the browser of phones, tablets and TVs.

The library — songs, Bibles, backgrounds (pictures and moving backgrounds), schedules, presentations (announcements, with their pictures and videos) and the slide style — is kept online: on the church website on **Cloudflare** (recommended; no Google account, section 2) or in the **church's Google Drive**. (Where this guide says Google Drive, a library on Cloudflare works the same way unless it says otherwise: a computer or phone then uses the church password instead of a Google sign-in.) Every computer and phone uses that one library and keeps its own saved copy, so presenting never depends on the internet. Changes can only be made while online; when a device is offline it is **read-only**, so two computers can never make changes that clash. (The desktop app can also be switched to **Offline mode**, to change its own copy on that computer only — section 6.)

---

## Contents
1. [How it fits together](#1-how-it-fits-together)
2. [Google Drive setup (one time)](#2-google-drive-setup-one-time)
3. [Put the website online (Cloudflare)](#3-put-the-website-online-cloudflare)
    - [The library on Cloudflare instead of Google Drive (0.0.1)](#the-library-on-cloudflare-instead-of-google-drive-001)
4. [The desktop app (Windows, Mac, Linux)](#4-the-desktop-app-windows-mac-linux)
5. [First time: your library in Google Drive](#5-first-time-your-library-in-google-drive)
6. [The library: sign-in, sync and read-only mode](#6-the-library-sign-in-sync-and-read-only-mode)
    - [Online and Offline mode (desktop app)](#online-and-offline-mode-desktop-app)
    - [Library folder on this computer](#library-folder-on-this-computer)
7. [The screen at a glance](#7-the-screen-at-a-glance)
8. [Songs](#8-songs)
9. [Scripture and Bible translations](#9-scripture-and-bible-translations)
    - [Two translations side by side, Tithes, History](#two-translations-side-by-side-tithes-history)
10. [Backgrounds](#10-backgrounds)
11. [Presentations (Custom tab): announcements, pictures and videos](#11-presentations-custom-tab-announcements-pictures-and-videos)
12. [Schedule (service order)](#12-schedule-service-order)
    - [Templates](#templates)
13. [Presenting: projector, second screen, TV](#13-presenting-projector-second-screen-tv)
    - [Stage Screen (for the people on stage)](#stage-screen-for-the-people-on-stage)
    - [Message and countdown timer (Function tab)](#message-and-countdown-timer-function-tab)
    - [Live stream: Set up streaming, the Stream Screen and the Zoom/OBS window](#live-stream-set-up-streaming-the-stream-screen-and-the-zoomobs-window)
    - [Cameras: phones and computer cameras for the stream](#cameras-phones-and-computer-cameras-for-the-stream)
    - [Lower third link for OBS, vMix or Streamlabs](#lower-third-link-for-obs-vmix-or-streamlabs)
    - [Notes during the message (computers only)](#notes-during-the-message-computers-only)
14. [Phone / tablet remote](#14-phone--tablet-remote)
    - [On a tablet](#on-a-tablet)
    - [The remote as an app on the phone](#the-remote-as-an-app-on-the-phone)
15. [Keyboard shortcuts](#15-keyboard-shortcuts)
16. [Settings and slide style](#16-settings-and-slide-style)
17. [Offline use, backups and computer requirements](#17-offline-use-backups-and-computer-requirements)
18. [Troubleshooting](#18-troubleshooting)

---

## 1. How it fits together

```
                        Google Drive (the church's Google account)
                        folder "WorshipLink": Songs, Bibles, Backgrounds, Schedules, Custom, Videos, settings.json
                              ▲ changes (only while online)         │ every device syncs about once a minute
                              │                                     │ (the open schedule about every 15 seconds)
                              │                                     ▼
   Desktop app (Windows, Mac, Linux)                         Website on Cloudflare
   on the projector computers                                Chrome / Edge on a computer, phones, tablets
        └── each device keeps a saved copy of the whole library: it presents without internet (read-only)
```

**What you received** (WorshipLink 1.0.2)

| Folder | What it is |
|---|---|
| `Web/church-app/` | The website, for the optional syncing (Setup Guide). `js/config.js` holds your Google settings; it comes empty. |
| `Windows Desktop/` | Desktop app for Windows 10 / 11 (64-bit): `WorshipLink-Setup-1.0.2.exe`, the setup program |
| `Linux Desktop/` | Desktop app for Linux (64-bit) with `.deb` packages (Ubuntu, Linux Mint, Debian…): `worshiplink_1.0.2_amd64.deb` |
| `Apple Desktop/` | Desktop app for Mac: `WorshipLink-1.0.2-Mac-Apple-chip.dmg` for M1 and later, `WorshipLink-1.0.2-Mac-Intel.dmg` for Intel Macs |
| `Starter Library/` | *WorshipLink Starter Library*: 8 public-domain hymns and two public-domain Bibles (Young's Literal Translation, Ang Dating Biblia 1905) to import with **Import a library folder…** (section 5). KJV is built into the app. |
| `Developer/` | The source code (website and Electron desktop project, with `DEVELOPER-GUIDE.md`) and the automated tests |
| `Documents/` | *START HERE*, the *WorshipLink Setup Guide*, the user's manual (.docx and .pdf), this guide, the release notes (`RELEASE-NOTES.md`) and the licence |

**1.0.0 is the first stable release of the new WorshipLink** (19 December 2026). It is test release 0.0.1 with the fixes found while testing it; where this guide says *0.0.1*, the feature arrived with that test release. The version numbers started again for the new WorshipLink: it follows the earlier WorshipLink, whose versions ran from 1.0.0 to 1.4.x (where this guide says *before 1.0.0*, *since 1.4.2* and the like in older notes, it means those). A computer on 0.0.1 updates itself to 1.0.0 from GitHub; a computer with the earlier WorshipLink gets 1.0.0 installed by hand once (its library and settings stay).

**On its own or synced.** With nothing set up, the desktop app starts in **Offline mode**: the library is kept in the library folder on that computer (Documents ▸ WorshipLink Library) and everything — projector, stage, live stream, and over the church Wi-Fi the phone remote, TVs, phone cameras and the links for OBS (Connect) — works without internet. The optional one-time setup (*WorshipLink Setup Guide*: your own free Cloudflare website and your own Google Drive) adds the shared library for every computer, phone and tablet, the website, and the phone remote, TV and phone cameras over the internet for devices on another network. When the first computer switches to Online and Google Drive is still empty, its library is copied into Google Drive.

**Three rules worth remembering**
1. **Everyone signs in with the same church Google account** (with the library in Google Drive). The app can only see the files it created in that account's Drive. With the library on Cloudflare, computers join with the website name and the church password instead.
2. **Add and change things in the app**, not by uploading files into the Drive folder by hand (the app can't see files it didn't put there).
3. **Changes need internet.** Offline, a device shows its saved copy and everything still presents, but nothing can be changed until it's back online.

**New in 1.0.2** (24 December 2026: WorshipLink says the right thing about where the library is, and what you just saved stays on the screen; nothing has to be set up again)
- **The loading screen says *Syncing online*** and *Synced online* (desktop app). It named Google Drive, also when the library is on Cloudflare: it shows before the app knows which.
- **Fixed: a closed library on Cloudflare asked for the Google sign-in** on the loading screen and in the first steps card. It asks for the church password.
- **Fixed: the schedule said *Read-only · offline*** to anyone online who hadn't entered the church password, and its tip said to sign in to Google. It says *Read-only* and to enter the church password.
- **Fixed: Google Drive was named in other messages** with the library on Cloudflare, or in Offline mode: the schedule's name and tip, deleting, importing, restoring, videos added, *Delete all songs*, and the answer a phone remote gets when an item can't be added.
- **Fixed: a presentation, picture or video just saved could vanish from its list for up to a minute** when WorshipLink was syncing at that very moment (nothing was lost; it came back with the next check). It stays.
- **Fixed: a Bible just added, a library folder just imported or a backup just restored could take up to a minute to show**, for the same reason. It shows at once.
- **Help and the manual tell both ways**, Cloudflare and Google Drive.

**New in 1.0.1** (23 December 2026: quicker, and seven things put right; nothing looks different and nothing has to be set up again)
- **Big song libraries are lighter.** The Songs list draws the rows on the screen and the rest as you scroll to them, instead of every song of the library at each start and at each key typed in the search. With 3,000 songs the page holds a seventh of what it did, typing in the search is about twice as quick and a start does a third less work. With a few hundred songs, typing in the search is about a fifth quicker.
- **A new phone or computer gets the songs from Cloudflare 40 at a time** instead of one request for each song: the first look at a library of 406 songs is 36 requests where it was 431. (Both the website and the desktop app need 1.0.1 for this; a 1.0.1 desktop app with a 1.0.0 website works as before.)
- **Smaller downloads.** The Windows setup is 7 MB smaller (100 MB) and WorshipLink takes 47 MB less on the computer (318 MB); on a Mac and on Linux it is about 2 MB and 10 MB less. The app carried 55 languages of the browser inside it, and WorshipLink is in English.
- **Fixed: the website's Desktop app button said "Version … isn't on GitHub yet"** when the release on GitHub was named `1.0.0` instead of `v1.0.0`. Either name is found now (the desktop app's own update check always took both).
- **Fixed: a new song search began where the list had been scrolled to**, so the best matches could be out of sight above. It starts at the top.
- **Fixed: the Songs list jumped back up** when a song was saved or a sync brought a change. It stays where you were.
- **Fixed: the Songs list's scroll bar** was a third too long and shifted as rows came into view. It is the length of the list.
- **Fixed: without an answer from GitHub** (no internet, or its hourly limit) the Desktop app button used a link that only worked for a release named with a "v". It uses the newest release's link.
- **Fixed (desktop app): a setting changed just before the computer was switched off was forgotten** — the colours, which screen shows what, the slide shape and the like, when the power went, or the system ended the app, within about a minute of the change. They are written to disk half a second after they change.
- **Fixed (desktop app): *What's new* mangled a first line** in the update bar and its window: one that began in bold kept a star, and one that began with a version number lost its first figure.

**New in 1.0.0** (first in test release 0.0.1)
- **Activate screen** (top bar): the **Main Screen**, **Stage** and **Stream** buttons are now one. Its **▾** opens one panel for every screen of this computer: under **Assign screen**, each screen connected to the computer has its number and a list — **Not used**, **Main Screen**, **Stage Screen** or **Stream Screen** — with **Identify**. Choosing turns that screen on at once; an output goes on one screen only (greyed out on the others until its screen is set to **Not used**). Then **one click on Activate screen** turns them all on, each on its own screen; with one of them off (its window closed), a click turns that one back on and leaves the others; with all of them on, a click turns them all off, after a question. The panel scrolls when it is taller than the window. Each output keeps its own **Slide shape** in it.
- **The Stream Screen:** the livestream picture — the camera with the lower third — full screen on a screen of its own, for a **TV in the kids room**, with its own Slide shape and its own **Sound**: the camera's sound on a speaker chosen for it (Off at first). The stream window stays, renamed the **Zoom/OBS window** (its title, *Zoom/OBS — WorshipLink*, is the name Zoom and OBS list), for Zoom, Teams, Meet or OBS on this computer: **Open Zoom/OBS window** in the same panel. Both can be on at once; Activate screen leaves the Zoom/OBS window alone, so turning the screens off never cuts the stream.
- **Standard and Expert mode** (Settings → **Mode on this computer**): **Standard** shows what most weeks need — songs, schedules and running the service; **Expert** adds the tools for setting up the screens, streaming and the library (Fullscreen here — phones and tablets keep it in Standard mode too —, Share screen, Desktop app, Export all, CCLI report, the schedule's Export and Import, the panel's **More settings**, and Settings' Keyboard shortcuts, Slide style, Bible, Tithes, Data, Switch to Offline and the Google form), with an **Expert** tag beside the version. A new computer starts in Standard; a computer that used WorshipLink before starts in Expert. Each computer keeps its own (section 16).
- **The first steps list** in the empty Preview, on computers: **Songs and Bibles**, **Your screens**, **Phones and TVs** (optional), each ticking itself off; **Hide this list**, and **Help → First steps → Show the list again** (section 4).
- **The library on Cloudflare, no Google** (desktop app: **Settings → Library → Set up syncing… → Cloudflare**): the library can live on the church website itself, in the church's own Cloudflare account (its D1 database, free up to 500 MB). Nobody signs in to Google: computers join with the **website name** and the **church password**; without the password the library is **read-only** (or **Closed**, if you choose). Settings → Library lists the computers and devices (**Remove**), **Change password…**, **Without the password: Read-only / Closed**, and the space used. **Move to Cloudflare…** copies a Google Drive library across once. On Cloudflare a video can be up to **20 MB** (section 3).
- **Progress cards** for long jobs: a restore, a backup, Switch to Online or Offline, a video upload, an import or a schedule zip shows a card at the bottom with what it is doing, a bar, files and MB done and about how long is left; **Hide** puts it in a button at the top, **Cancel** is there when stopping is safe (section 6).
- **Set up syncing…** (desktop app, Settings → Library): first asks where the library is kept, **Cloudflare** (recommended) or **Google Drive**; for Google Drive, the one-time Google setup in seven steps, each ticking itself off. WorshipLink saves the website as a zip for Cloudflare (and again with **js/config.js filled in**), checks the website's address and its Google setting, gives the addresses to copy into Google and checks the values pasted back. A second computer only pastes the website's address (section 2).
- **Set up streaming…** (the Activate screen panel, and Connect → Stream): where the stream goes — Zoom, Teams or Meet; YouTube or Facebook with OBS; OBS on another computer; a TV in another room — then only its steps, each ticking itself off, and **Show a test slide** (8 seconds, on the stream only) (section 13).
- **Going back Online** first saves a copy of what was made or changed in Offline mode, as a zip in Downloads (**First save a copy of this computer's library**, ticked at first) (section 6).
- **Easier to read:** the top bar shows the buttons' names from **1180 px** wide (1280 and 1366 laptops), the symbols alone below; the Activate screen panel shows its settings under **More settings** (about 120 words instead of 500 in Standard mode); the phone remote's **Clear**, **Logo**, **Black** and **Background** are 48 px tall, with no text under 12 px.
- **Everything outside this computer is in Connect:** the **cameras** (they were in **Stream → Cameras…**) are under its parts, and the **lower third links for OBS** (they were in the Stream window) are under **Stream**. A camera of this computer runs while its card can be seen, so opening Connect for its QR code doesn't turn the computer's camera on.
- **The desktop app updates itself from GitHub:** when it opens and a newer release is out, a bar says so; **Update now…** installs it on Windows (on a Mac or Linux it opens the installer in the browser), and **Settings → Updates** shows both versions. It needs only the internet, so it works in Offline mode too. When the church website is older than the desktop app, a bar says that as well (*Updating to a new version*, below).
- **A new library on Cloudflare opens with the password 1234**, so a church can start on the website alone; every device says so until the church chooses its own password.
- **Videos:** 19 short videos and a tour come with WorshipLink; 18 (*The library on Cloudflare*) and 19 (*Updating WorshipLink*) are new.
- 1.4.2 and 1.4.3 were not published on their own: their changes below come with 1.0.0.

**New in 1.4.3**
- **Import songs from other programs** (Songs tab → **Import…**): drop files or a folder on the window, or choose them. WorshipLink reads its own files and the *Export all* zip, CCLI SongSelect (.txt, .usr), OpenLP (OpenLyrics .xml), OpenSong, ChordPro (the chords are left out), ProPresenter (text export and .pro6) and EasyWorship 6 and 7 (its Data folder), and plain text. Before anything is saved, a list shows each song with **New** or **Cancel**, or **Keep existing** or **Keep both** when the library already has it (section 8).
- **The CCLI report** (Songs tab → **CCLI report…**): the songs shown on the screens, counted once a day as CCLI counts them, from every computer, with the days on the live stream; **Copy** or **Download for a spreadsheet (.csv)** (section 8).
- **The CCLI licence number** in **Settings → Church info**, and **Song credits** on a song's first slide now as CCLI asks for them: the title, the writers, the copyright, the CCLI song number and the licence number (section 16).
- **A schedule to another computer** (beside **Open**): **Export…** makes one zip with the schedule and the songs, presentations and videos it uses; **Import…** on the other computer adds what it lacks, with **New**, **Cancel**, **Keep existing**, **Replace** or **Keep both** for each, and names a translation it lacks (section 12).

**Fixed in 1.4.3** (found by a full test of 1.4.2)
- **Song titles stay as typed.** A title or artist with **?**, **:**, **"**, **/** or **\***, a title with the word *by* and no artist (*Day by Day*), and a second song of the same name came back changed after a reload and on the other devices (*Who Am I?* as *Who Am I*). The file's name still can't hold them, so the title and artist are now also kept inside the file, on `Title:` and `Artist:` lines. Songs saved before keep the title they show now: open one, correct the title and save.
- **A damaged schedule no longer stops the schedule from showing.** An item that can't be anything (a passage with no translation) is left out when a schedule is opened, and a phone can't add one.
- **The Main Screen and Stage panel with the keyboard:** opened with **▾**, **Tab** goes through its screens and shapes, and **Esc** gives the focus back.
- **A long church name** is cut with … (hover shows it whole) instead of pushing **Help** and **Settings** off the top bar at some widths.
- **Long notes are whole after a restart.** A paragraph of more than 2,000 characters (a chapter from **Insert verse**, a pasted page), more than 200 slides or more than 200 lines in a slide came back cut short when the app was opened again, and **Show selection** showed only the first 2,000 characters of such a paragraph.
- **A renamed schedule takes its notes with it.** A copy used to stay under the old name, so a new schedule made the same day (it takes the old name, *date* Service) opened with the other schedule's notes.
- **The stage timer** is at most 600 minutes, as its box says; **Restore backup…** with a wrong file says so in plain words; a damaged list of recent messages no longer leaves the Function tab empty.

**New in 1.4.2**
- **WorshipLink Connect: one QR code for every phone, tablet and TV** (the **Connect** button; it replaces the **TV** button — *Cast to TV* before it —, the **Phone remote** button and the Cameras window's code). Scanning it asks what the device is for: **Main Screen** or **Stage** (a TV the church watches; the musicians' tablet or TV), **Remote**, the stream **Window**, or a phone **Camera**. Connect lists every part with its own link and **Copy link**, and the devices using it with how fast they answer (*2 devices connected · 10 ms*); the button says how many are connected (**Connect · 3**). A smart TV's browser opens this computer's short address once (desktop app, for example `192.168.1.20:8765/main`, no code needed). In the desktop app the **Wi-Fi** tab comes first: everything goes straight from the computer over the church Wi-Fi, with no internet — about 5 ms from **Next** to the TV in the tests — and its code is a secure link, so a phone camera keeps its permission. Screens reconnect by themselves, and **Turn off** stops them all. The TV page also installs as an app (**WorshipLink TV**) that opens on the QR scanner. The 6-digit TV code and Chromecast casting are gone. See section 13.
- **Main Screen** (was *Output window*) **and Stage are split buttons:** the name turns the screen on or off in one click (it asks before turning off), a green dot shows it is on, and **▾** opens a panel with **Assign screen** (the screens, numbered up to 6), **Identify** and **Slide shape**. It stays open while you choose, and closes with Esc, its ▾ or a click outside. Settings no longer has *Choose output screen* and *Choose stage screen*.
- **Slide shape** (in the same panels): **Match screen**, at first, gives the slides the shape of the screen they are on — a 4:3 projector or a 16:10 screen is filled with no black bars, the words fitted to it — or **16:9**, **16:10** or **4:3** on any screen. The Main Screen and the Stage each have their own, kept on each computer; the Live monitor and Fullscreen here show the Main Screen's, and phones, tablets and TVs through Connect follow their part's (with Match screen each fills its own screen). The live stream stays 16:9.
- **The top bar, alike at every size:** all its buttons change together with the width of the window — symbol and name on a wide one (1680 px and more, a 1920×1080 screen at 100%), the names alone on a medium one (1440–1679 px: a 1440×900 laptop, a 1920×1080 screen at 125%), the symbols alone on a narrow one (a 1366×768 laptop, a 1920×1080 screen at 150%, a tablet; the name on hover). **Help** and **Settings** have names too; the green dot on Main Screen and Stage shows at every size.
- **A message for the Stage of its own** (Function tab): the Main Screen's message no longer shows on the Stage, and **Show on the Stage** puts a separate message on the Stage window and Stage screens only, for the musicians.
- **Tithes on the Stage:** the Stage shows only the verse, without the giving details.
- **Settings, rearranged** (*WorshipLink Settings*): Theme, Keyboard shortcuts (**Enable the letter keys**, and the keys listed one per row), Library, Slide style, Bible, Church info, Tithes, Data.
- **The Bible table** (Settings → Bible): tick the translations in use — the others stay in the library but leave the lists — each with its abbreviation, description and **language**, which can be typed. The translation lists are **grouped by language**.
- **Backgrounds while read-only:** choosing a background works offline or signed out, and is saved for every device once back online. Adding and deleting backgrounds still need the library online.
- **Share screen has its own icon:** a screen with an arrow, so it isn't mistaken for the **Main Screen**.
- **Everything but the sync over the church Wi-Fi, with no internet** (desktop app): new **Wi-Fi** links for **OBS on another computer on the same network** — the camera links (**Copy camera link ▾**) and the lower third link (**Stream**) — next to the ones for OBS on this computer and the internet ones.
- **The home-screen apps and Connect's Wi-Fi code:** the Remote and TV apps open the computer's own Wi-Fi page, with no internet needed. The Camera app can't on an iPhone (it refuses the computer's own certificate there: "Visit Website" did nothing), so it now uses the same code through the internet, says so, and says to scan with the phone's own Camera app when there is no internet.
- **The Desktop app button downloads from GitHub:** with your GitHub repository as `desktopLink` in `js/config.js`, each computer downloads its own installer straight from the release named after the website's version (`v1.4.3`). A Google Drive folder still works. *WorshipLink Setup Guide*, step 4.
- **`js/config.js` is shorter:** no `siteUrl` (the website knows its own address; each desktop computer is given it in **Settings → Library**) and no `castAppId`. A config.js from 1.4.1 or before keeps working.
- **Camera type: Phone (QR), Computer camera or Off.** *USB camera* and *Built-in camera* are now one choice, **Computer camera**, with a list to pick which camera of the computer: built-in, USB, an HDMI capture dongle. A camera that another one already uses is marked in the list and isn't taken by itself; with none left, the camera says *No other camera on this computer*. Cameras already set up keep the camera they had.
- **Which microphone:** with **Sound** ticked, each camera has a microphone choice. A phone: **Automatic** (the phone's own choice — a microphone plugged into it takes over by itself) or one of its microphones, picked in the Cameras window or with the **🎤** button next to **Front / back** on the phone. A computer camera: the computer's microphones, for example a USB audio interface. See section 13, *Cameras*.
- **Publisher:** WorshipLink is the publisher wherever an installer can say so — Windows' list of installed apps and the program's file details, the Mac app and the Linux package. Windows' own security questions (*Windows protected your PC*, and the administrator's question when installing for everyone) still say *Unknown publisher*: only a paid code-signing certificate changes that.
- Fixes: a camera on the computer set to a USB camera could show the built-in camera's picture although its list named the USB one (it started before the computer had listed its cameras): it now switches to the right one by itself. A second computer camera, with no other camera plugged in, showed the same camera as Camera 1: it now says so. Changing a phone camera's size, frame rate, front / back or microphone made it connect again, so its picture dropped for a moment on the stream and in OBS: it now switches with no gap. On an iPhone or iPad used as a TV or stage screen, a slide's words could wrap after two or three words and run off the bottom: they now wrap as on the computer. A screen joining before anything had changed since WorshipLink started waited for the next slide: it now shows the output at once.

**New in 1.4.1**
- **Phone cameras over the Wi-Fi, with no internet** (desktop app, as iVCam): **Stream → Cameras…** now shows a **Wi-Fi** code first. The phone opens the camera page straight from the computer, and the page, the connection and the picture all stay on the church Wi-Fi — no website and no internet needed, and Wi-Fi cameras carry on if the internet drops. The first time, each phone warns that the connection isn't private (the computer made its own certificate): Android, **Advanced → Proceed**; iPhone, **Show Details → visit this website → Visit Website**. The **Internet** code is still there for phones on mobile data or a guest Wi-Fi. See *Cameras* in section 13, and the manual, section 19.
- Fixes: when the connection service refused the computer's link at the start (it was still in use, for example right after restarting WorshipLink), the phone remote and the phone cameras' internet link waited for ever ("Reconnecting…") until their window was opened again: they now try again by themselves. Two starts of the Wi-Fi server at the same moment could leave a second one running unseen. On the church Wi-Fi, the phone remote, phone cameras and links now need the whole code from the QR code or link (not only the 4-digit PIN): someone else on the Wi-Fi could otherwise find the PIN by trying every number.

**New in 1.4.0**
- **Cameras for the live stream** (**Stream → Cameras…**): five cameras. **Camera 1** is the computer's own camera and is always there; phones join as Cameras 2–5 by scanning one QR code, with no app to install. Each camera has its own settings (resolution, frames a second, front or back, mirror, sound, name) and its own **camera link** for OBS, vMix or Streamlabs, with the lower third on top. The Cameras window shows how each phone's picture arrives (Wi-Fi direct, or round through the internet) and its delay. See *Cameras* in section 13, and the manual, section 19.
- **Links for OBS on this computer** (desktop app): the camera links and the lower third link at `http://localhost:8765/…` — the fastest, no internet and no PIN. Set them up once in OBS: they keep working after restarts and a New PIN.
- **Replace a phone without touching OBS:** when a phone gives out, another phone scans the QR code and **takes over** its camera, with the same name, settings and camera link.
- **Create shortcut** on the phone remote and the phone camera page: the app on the home screen opens on the QR scanner, with **Reconnect to …** for the last computer.
- **Share a screen** (computers only): show another program live — PowerPoint in a window, a PDF, a video — with its animations, on the screens you tick (Projector, Stage, Live stream). Clear, Logo and Black work over it; TVs keep the slides. See the manual, section 18.
- **Countdown on screen** (Function tab): Fixed time (5, 10 or 15 minutes) or Count to a time (for example 10:00, or 00:00 for a New Year's Eve countdown), with your words above it, in the top left corner of the main output and the TVs (not the stage screen or the stream).
- **Lighter:** only the Bible translations in use stay loaded; another one opens in a moment when chosen.
- Fixes: Scripture's Classic Book / Chapter / Verse fit a phone and a narrow window; on a phone, one tap on a full-screen slide shows a ✕ to leave, and a double-tap leaves too. **Sign out** (Settings → Library) signs out only that computer or phone: before, it took WorshipLink's access away at Google, which signed out every device.

**New in 1.3.0**
- **The website's Desktop app button** (on computers): names the installer each computer needs and downloads it. From 0.0.1 it uses WorshipLink's own releases on GitHub (github.com/cncilnim-rgb/WorshipLink) when the website's `js/config.js` has no `desktopLink`; set one only to send people somewhere else.
- **Smaller screens** (a laptop, or a 1920×1080 screen at 150%): the top bar, the library tabs and Scripture's **Find**, **Auto show** and **Compress** show symbols (hover for the name), so the reference box keeps its room.
- **Two phones, no laptop:** phone 1 opens the website, starts **Phone remote** and taps **Fullscreen** (it stays awake) and is mirrored to the TV; phone 2 is the remote. Both buttons are now on phones too.
- The phone remote says **Connect to WorshipLink**.
- **Messages at the bottom of the screen** take the theme's own colours, so they read in every theme (warnings were unreadable in Light); a warning has an amber edge and a **!**.

**Updating to a new version**
1. **Website:** upload the new `Web/church-app` folder to Cloudflare as before, but **keep your own `js/config.js`** (copy yours over the new, empty one). From 1.4.2 its `siteUrl` and `castAppId` are no longer used (they can stay or be deleted).
2. **Desktop apps (0.0.1): they update themselves from GitHub.** When WorshipLink opens and the latest **GitHub release** of the WorshipLink repository (github.com/cncilnim-rgb/WorshipLink) is newer (its name is the version, `1.0.1` or `v1.0.1`; its notes are *What's new*), a bar says so: **Update now…** downloads the Windows installer with a progress card (**Cancel** is safe), closes WorshipLink and opens the installer (Windows may say *Windows protected your PC*: **More info → Run anyway**). On a Mac or Linux the file opens in the browser. **Later** waits for a still newer version. **Settings → Updates** has **Check now**, the check at start (on or off), and the repository's address. It works in Offline mode too; it only needs the internet. **The church website doesn't update itself:** when it is older than the desktop app, a bar says so with **Save the website zip** (upload it to Cloudflare; a website from GitHub: **Sync fork**). For a release: on GitHub, **Releases → Draft a new release**, tag `v` and the version, paste the release notes, attach `WorshipLink-Setup-<version>.exe` (and the Mac and Linux files), **Publish release**. Or install the new version on each computer by hand, over the old one (section 4). They keep their library, settings and sign-in. (Before 1.1.0 the desktop app was a folder or a single file, nothing installed: after installing 1.1.0, delete the old one and its shortcuts.)
3. Phones, tablets and laptops that use the website switch to the new version by themselves (or reload the page).
Update every computer around the same time.

---

## 2. Google Drive setup (one time)

**Rather not use Google?** Since 0.0.1 the library can be kept on the church website on Cloudflare instead: skip this section and see [The library on Cloudflare](#the-library-on-cloudflare-instead-of-google-drive-001) in section 3.


**The easy way (desktop app, 0.0.1): Set up syncing.** **Settings → Library → Set up syncing…** takes you through this section and section 3 in seven steps, each ticking itself off: what you need; the website (WorshipLink saves it as *WorshipLink website.zip* in Downloads, for Cloudflare's *Drag and drop your files*, and checks the address); the Google project and Drive; the consent screen; the two sign-in clients (the addresses to copy into Google, and the three values to paste back, checked as they are pasted); the website again, with **js/config.js filled in for you** (and checked); then **Switch to Online**. Progress is kept. Another computer of the church only needs **Already done on another computer?** → the website's address → **Use it**. The steps below are the same by hand.
Google needs to know about the app before it lets it store the library in the church's Drive. This takes about 15 minutes, is free, and is done once. Use the **church's Google account** — the one that will hold the library — for every step.

1. **Project.** Go to **console.cloud.google.com** and sign in with the church account (accept the terms if asked). In the project picker at the top, choose **New project**, name it `WorshipLink`, click **Create**, and make sure it is selected.
2. **Turn on Google Drive.** Menu ☰ → **APIs & Services → Library** → search for **Google Drive API** → **Enable**.
3. **Consent screen.** Menu ☰ → **Google Auth Platform** (older screens: *APIs & Services → OAuth consent screen*) → **Get started**:
   - App name: `WorshipLink`. User support email: the church account. **Next**.
   - Audience: **External**. **Next**. *(If the church uses Google Workspace and everyone who signs in is in it, choose **Internal** instead and skip step 5.)*
   - Contact information: the church account. **Next**, tick the agreement, **Create**.
4. **Permission.** **Data Access** → **Add or remove scopes** → tick the Google Drive API line `.../auth/drive.file` (*See, edit, create and delete only the specific Google Drive files you use with this app*) → **Update** → **Save**.
   This is the only permission the app asks for: it can see the files it made itself, and nothing else in the church's Drive.
5. **Publish.** **Audience** → under *Publishing status*, click **Publish app** → **Confirm**. It should now say **In production**.
   *Why:* while it says *Testing*, only the accounts listed as test users can sign in, and Google signs the desktop apps out every 7 days. The app only asks for access to its own files, which Google classes as a non-sensitive permission, so it doesn't need a Google review. (To stay in Testing, add the church account under **Test users** and expect to sign in again on the desktop apps every week.)
6. **Client for the website.** **Clients** → **Create client**:
   - Application type: **Web application**. Name: `WorshipLink website`.
   - **Authorized JavaScript origins** → **Add URI**: the website's address without a slash at the end, e.g. `https://worshiplink.pages.dev`
   - **Authorized redirect URIs** → **Add URI** twice: `https://worshiplink.pages.dev/` and `https://worshiplink.pages.dev/index.html` (used by iPhones and by the website installed as an app).
   - **Create**, and copy the **Client ID**.
7. **Client for the desktop apps.** **Create client** again:
   - Application type: **Desktop app**. Name: `WorshipLink desktop`. **Create**.
   - Copy the **Client ID** and the **Client secret**. Google shows the secret only now, so also click **Download JSON** and keep the file somewhere safe.
8. **Put the values in the website.** Open `church-app/js/config.js` in Notepad (Windows) or TextEdit (Mac) and paste the three values between the quotes:
   ```js
   googleClientId: '1234567890-abcd….apps.googleusercontent.com',          // from step 6
   googleDesktopClientId: '1234567890-efgh….apps.googleusercontent.com',   // from step 7
   googleDesktopClientSecret: 'GOCSPX-…',                                   // from step 7
   ```
   Save the file and upload the website (section 3). (There is no website address to fill in: since 1.4.2 the website knows its own, and each desktop computer is given it once, below.)
   The desktop apps read the two desktop values from the website by themselves: on each computer, paste the website's address once in **Settings → Library** and click **Save**. (Google treats a desktop app's client secret as not secret, so it's fine for it to be on the website.)

Google says changes to these settings can take from 5 minutes to a few hours to take effect. If signing in reports `redirect_uri_mismatch` or `origin_mismatch`, check the addresses in step 6 and try again a little later.

**Looking at the files:** in **drive.google.com** (church account) there is now a folder called **WorshipLink** with `Songs`, `Bibles`, `Backgrounds`, `Schedules` and `settings.json`. You can open and download them (a good backup), but add things through the app. Deleting a file there removes it from the app on every device at the next sync; deleted files stay in Drive's **Bin** for 30 days.

---

## 3. Put the website online (Cloudflare)

1. Log in to the **Cloudflare dashboard** → **Workers & Pages** → **Create application** → the link to **Pages** (**Get started**) → upload your files (drag and drop) → name it (e.g. `worshiplink`) → drag the whole **church-app** folder into the upload area → **Deploy site** (or **Save and Deploy**).
2. The address (for example `https://worshiplink.pages.dev`) must be the one entered in Google (section 2, step 6), and the one each desktop computer is given in **Settings → Library**.
3. **To update the app later**, open the project → **Create a new deployment** → **Production** → drag the whole `church-app` folder in again (with your own `js/config.js`). With the website from GitHub (see *The library on Cloudflare* below), replace the files in the repository instead; Cloudflare publishes them by itself. Songs and other library changes don't need an upload — they go through Google Drive (or, with the library on Cloudflare, the website's database).

**Nothing private on the website.** With the library in Google Drive, the website holds only the app: someone who opens the address without your Google account sees an empty app (only the public-domain KJV). With the library on Cloudflare, the website holds the library too: without the church password it is read-only, or not shown at all when **Settings → Library → Without the password** is **Closed**.

**Install it like a program (phones, tablets, computers without the desktop app):** open the site in Chrome or Edge and click the install icon (⊕) in the address bar. On an iPhone: **Share → Add to Home Screen**. It then opens in its own window, starts faster and works offline.

---

### The library on Cloudflare instead of Google Drive (0.0.1)

The library can live on the church website itself, in the church's own Cloudflare account, instead of Google Drive. Nobody signs in to Google, and there is no Google setup: computers join with the **website name** and the **church password**, and the website's `js/config.js` stays as it comes (no Google values, no secret, no download link). Without the password the library is read-only. It is free for a library of up to 500 MB (Cloudflare's D1 database, which comes with the free plan).

**Only the desktop app chooses** where the library is kept. The website follows by itself: on Cloudflare it opens the library there; on Google Drive it shows the Google sign-in, as before. Phones used as remotes, TVs and stage screens still join with **Connect**, without the password.

**Setting it up (the first computer, once).** **Settings → Library → Set up syncing… → Cloudflare → Next.** Type the website name (for example `worshiplink.hillside.workers.dev`) and click **Check**; each step ticks itself off when WorshipLink sees it done:
1. **Put the website online.** No website yet? Choose one of the two ways above the steps (**From GitHub** or **Upload the files**):
   - **From GitHub (the easiest):** your own copy of the WorshipLink website in a GitHub repository (see the tip below), then **Workers & Pages → Create application → From Git repository → GitHub** → the repository → **Save and Deploy** (no build command). The website's `wrangler.jsonc` tells Cloudflare to run its library server and to make the database `worshiplink` and link it as `LIBRARY` by itself (or to use a `worshiplink` database you already made), so steps 2 and 3 tick themselves off.
   - **Or upload it:** **Save the website zip** saves it to Downloads, with the library's server (`_worker.js` and `_routes.json`, which must stay at the top of the upload). Upload it to a **Pages** project (Cloudflare's **Create application** offers Workers first: use the link to **Pages**, **Get started**), then steps 2 and 3. Not **Upload your static files**: that makes a Worker from the files alone, which (like a website from before 0.0.1) can't be linked to the database; it is fine for a website on Google Drive.
2. **Make the library's database** (uploaded to Pages only): Cloudflare → **Storage & databases → D1 → Create**, named `worshiplink`.
3. **Link it to the website** (uploaded to Pages only): your website → **Settings → Bindings → Add → D1 database**, variable name `LIBRARY`, database `worshiplink`. Then upload the website again (a new deployment), so the link takes effect.
4. **The church password.** A new library opens with **1234**: choose the church's own password here (at least 10 characters, twice), or leave the fields empty to keep 1234 for now. Leave **Copy this computer's library into Cloudflare** ticked and click **Finish**. Write the password in the church's password list.

**The first password, 1234.** The website or any computer can start with it, so a church without the desktop app can begin on the website (Enter password → 1234). While it is 1234, anyone who finds the website address can change the library: every device with the password says so, in a message and in Settings → Library, until someone chooses the church's own with **Change password…** (on the website too).

**Tip: the website from GitHub (no uploads for new versions).** Put the files of `church-app` (with `wrangler.jsonc` and `.assetsignore`, which come with it) at the top of a GitHub repository of your own, or make a copy of the WorshipLink repository with GitHub's **Fork**. Then **Workers & Pages → Create application → From Git repository → GitHub** → the repository → **Save and Deploy** (no build command; Cloudflare reads `wrangler.jsonc`). Cloudflare then publishes the website by itself whenever the files in GitHub change (a fork: **Sync fork** on GitHub for a new WorshipLink version). A project made by drag and drop can't be switched to GitHub later, so choose before setting up. With Google Drive, the repository holds your filled-in `js/config.js`, so keep it **private** (a private repository of your own, not a fork); Cloudflare makes the library's database anyway, but the website keeps to Google Drive while that database is unused. (A Pages project can take the website from GitHub too: the link to **Pages** under **Create application** → **Import an existing Git repository**; then link the database in its Settings → Bindings.)

**Another computer joins:** **Set up syncing… → Cloudflare**, the website name, **Check**, then the church password and **Connect** (empty: read-only). **Remember on this computer** keeps it connected after a restart, until it is removed or the password changes. The church's library then replaces what was on that computer. After 5 wrong passwords, wait 10 minutes.

**On the website** the library opens read-only (**Read-only · Enter password** at the top): click it and type the password to make changes on that device. With the password, the website's **Settings → Library** has the devices, **Change password…** and **Read-only / Closed** too; **Sign out of this device** makes it read-only again.

**Settings → Library** (desktop app): **Computers and devices** (**Remove** a lost or old one), **Change password…** (every other device then asks for the new one, once), **Without the password: Read-only / Closed**, the space used, **Weekly backup** (in Cloudflare and on this computer). Cloudflare can also take the library back to any moment in the last 7 days: **D1 → worshiplink → Time Travel**.

**From Google Drive:** **Settings → Library → Move to Cloudflare…** copies the whole library across once; then every computer joins with the website name and password. Back to Google Drive: **Set up syncing… → Google Drive** (the library on Cloudflare stays as it is).

**Limits.** A video (moving background, or a video on a presentation slide) can be up to **20 MB** on Cloudflare — a 20–30 second loop in 1080p, or about a minute in 720p; a bigger one is refused before anything is sent, with a message. When a library is copied in, bigger videos are left out and named; a presentation whose video was left out can't play it on any device (a computer that joins or moves to Cloudflare loses its copy too), and the app says so once, naming the video and the presentation. Make the video smaller, then open the presentation and use **Change video…** on the slide; copying the library in again won't bring it in. The library can be up to 500 MB. Cloudflare's free plan answers 100,000 requests a day; a device that is open uses about 300 an hour (one request a minute when nothing changed, and the open schedule every 15 seconds).

## 4. The desktop app (Windows, Mac, Linux)

The desktop app is the website's app with a few things a browser can't do as well:
- it **stays signed in to Google** (a website has to sign in again every hour or so);
- **Activate screen** puts the slides **full screen on the projector** straight away (and the Stage Screen and Stream Screen on theirs), without browser permission prompts or pop-up blockers;
- it keeps working the same way whatever the browser settings are.

The phone remote, the TV, phone cameras, slides, schedule and library work as on the website — and over the church Wi-Fi with no internet at all (the **Wi-Fi** codes), which the website can't do: only the library sync needs the internet.

Each computer installs it once, with the installer for its system (1.1.0; before, it was a folder or a single file and nothing was installed).

**Getting it onto a computer:** on that computer, open your WorshipLink website and click **Desktop app** at the top. With the installers in a GitHub release (1.4.2), it downloads the file this computer needs straight away; with a Google Drive folder, it names the file and opens the folder. Without a `desktopLink` in `js/config.js` (0.0.1), it uses WorshipLink's own releases on GitHub (github.com/cncilnim-rgb/WorshipLink); set one only to send people somewhere else — the *WorshipLink Setup Guide*, step 4 and *The desktop app on GitHub*. Or download the file from the page where you got WorshipLink (Windows, Mac or Linux, below). Later versions: the desktop app offers them itself (Update now…).

### Windows 10 / 11
1. Open `WorshipLink-Setup-1.0.2.exe`. If the browser says it isn't commonly downloaded, choose **Keep**.
2. The first time, Windows may say **"Windows protected your PC"**: click **More info → Run anyway**. (The app isn't signed with a paid code-signing certificate.)
3. Choose **Only for me** (it goes in your own folder; no administrator needed) or **Anyone who uses this computer** (asks for an administrator), click **Next**, keep the folder it offers, and click **Install**.
4. **WorshipLink Desktop** is added to the **Start menu** and the **desktop**. Leave **Run WorshipLink** ticked and click **Finish** to open it.
5. **A new version:** open its setup the same way; it replaces the installed one (if WorshipLink is open, it asks to close it first). The library, settings and sign-in stay.
6. **To remove it:** **Settings → Apps → Installed apps → WorshipLink Desktop → ⋯ → Uninstall**. The library and settings stay on the computer.

*A computer with WorshipLink from before 1.1.0* (a WorshipLink folder or a single `WorshipLink.exe`, nothing installed): install 1.1.0, then delete the old folder or file and any shortcut to it. Nothing else moves.

### Mac
1. Choose the right file: **Apple menu → About This Mac**. *Chip: Apple M…* → `WorshipLink-1.0.2-Mac-Apple-chip.dmg`; *Processor: Intel…* → `WorshipLink-1.0.2-Mac-Intel.dmg`.
2. Double-click it. In the window that opens, drag **WorshipLink** onto **Applications**. Then eject the WorshipLink disk (⏏ next to it in Finder's sidebar).
3. The first time, macOS blocks it because it isn't signed by an Apple-registered developer:
   - **macOS 15 (Sequoia) and later:** open WorshipLink from Applications → **Done** → **System Settings → Privacy & Security** → scroll down to **Security** → *"WorshipLink" was blocked…* → **Open Anyway** → **Open Anyway** → enter your Mac password.
   - **macOS 14 and earlier:** Control-click (right-click) the app → **Open** → **Open**.
   - If macOS says the app **is damaged** or there is no *Open Anyway* button, open **Terminal** and run
     `xattr -dr com.apple.quarantine "/Applications/WorshipLink.app"`, then open the app again.
4. After that it opens normally. Keep it in the Dock: right-click its Dock icon → **Options → Keep in Dock**.
5. **A new version:** drag it onto Applications the same way and choose **Replace**. The library, settings and sign-in stay.

### Linux (64-bit, .deb)
For Ubuntu, Linux Mint, Debian, Zorin OS, Pop!_OS and the other Linux systems that install `.deb` packages.
1. Install `worshiplink_1.0.2_amd64.deb`: right-click it → **Open With → App Center** (Ubuntu; elsewhere, the system's software installer) → **Install**, and type your password. Or in a terminal, in the folder with the file: `sudo apt install ./worshiplink_1.0.2_amd64.deb`.
2. Open **WorshipLink Desktop** from the applications menu (or type `worshiplink` in a terminal).
3. **A new version:** install its `.deb` the same way; it replaces the old one. The library, settings and sign-in stay.
4. **To remove it:** `sudo apt remove worshiplink` (the library and settings stay in your home folder).

The package puts the app in `/opt/WorshipLink` and sets up the browser sandbox it uses (on Ubuntu 24.04 and later with an AppArmor profile), so it starts without extra steps.

*A computer with WorshipLink from before 1.1.0* (a WorshipLink folder or `WorshipLink.AppImage`): install 1.1.0, then delete the old folder or file. If `add-to-menu.sh` made a menu entry for it, delete that too — `rm ~/.local/share/applications/worshiplink.desktop` — or the menu keeps opening the old copy.

### First start
**Nothing set up yet:** the app opens in **Offline mode** and in **Standard mode** (section 16), ready to use on that computer (the library is kept in Documents ▸ WorshipLink Library). The empty Preview shows **Welcome to WorshipLink** (0.0.1): three steps to the first Sunday — **Songs and Bibles** (Import songs…), **Your screens** (Activate screen) and **Phones and TVs** (Open Connect, optional) — each ticking itself off when it is done. **Hide this list** hides it on that computer; **Help → First steps → Show the list again** brings it back. To share the library with other devices later: **Set up syncing…** under the list, or in Settings → Library (section 2), or the *WorshipLink Setup Guide*.

**After the setup** (or when your website's `js/config.js` already has the Google values): in **Settings → Library → Set up syncing…**, under **Already done on another computer?**, paste your website's address once and click **Use it** (in Expert mode, the Google setup form's **Save** does the same), then:
1. Click the gold **Sign in to Google** button at the top (or **Sign in with Google** in the Songs panel).
2. Your web browser opens Google's page: sign in with the **church account** and click **Continue** / **Allow**. If Google warns *"Google hasn't verified this app"*, click **Continue** (or **Advanced → Go to WorshipLink**: the name given to the app in Google Cloud) — it is the church's own app.
3. The browser tab says **Signed in ✓**. Close it and go back to WorshipLink. The library downloads, and the app stays signed in from now on, also after a restart.

Google may ask a new computer to confirm it's you (a 2-step check, or a phone number). With 2-Step Verification and **Google prompts** on a phone that is signed in to the church's account, that is one tap; tick **Don't ask again on this computer**.

**The loading screen (1.0.0).** Every time the desktop app opens, a small window shows what it is doing: **Starting**, the **library on this computer** (how many songs, Bibles and backgrounds), **Syncing online** (with Cloudflare or Google Drive; *Downloading songs — 12 of 40* when songs changed elsewhere), then **Ready**. It closes by itself — usually within a few seconds — and the app appears. Without internet it says **No connection** and opens with the copy on the computer (read-only); on a new computer it says **Sign in to Google** and opens to the sign-in. If syncing takes longer than about 8 seconds (for example the first download), the app opens anyway and the sync carries on, shown in the library button. It never waits longer than 30 seconds.

If the app says **the Google setting could not be read** from the website, the website's `js/config.js` doesn't have the desktop values yet (section 2, step 8), or the computer couldn't reach the website. Upload `config.js` and click **Save** again — or paste the *Desktop app* client ID and secret into **Settings → Library** on that computer (they're then kept on that computer).

### Good to know
- **Where it keeps its data:** Windows `%APPDATA%\WorshipLink`, Mac `~/Library/Application Support/WorshipLink`, Linux `~/.config/WorshipLink` (since 1.2.0). That holds the saved copy of the library, the Google sign-in (encrypted) and the chosen output screen. Deleting that folder resets the app on that computer.
- **Where the program is:** Windows `%LOCALAPPDATA%\Programs\WorshipLink` (installed for everyone: `C:\Program Files\WorshipLink`), Mac `/Applications/WorshipLink.app`, Linux `/opt/WorshipLink`. Uninstalling removes only the program; the library, settings and sign-in stay.
- **New version:** install it over the old one (section 4). The saved library and the sign-in stay. On a **Mac**, the first start of a new version may ask for your Mac password so that it can use the saved sign-in (*"WorshipLink wants to use … 'WorshipLink Safe Storage' in your keychain"*): type it and click **Always Allow**. (Each version is a new unsigned app to macOS. If you click *Deny*, just sign in to Google again.)
- **Settings file (advanced):** a file `worshiplink-config.json` next to the program (`WorshipLink.exe`, `WorshipLink.app`, `/opt/WorshipLink/worshiplink`) can change settings without a new build, e.g. `{"siteUrl": "https://new-address.example/"}` if the website moves.

---

## 5. First time: your library in Google Drive

**If a computer already has your library in Offline mode** (the usual way to start): do the setup on that computer first (*WorshipLink Setup Guide*, step 5). When it switches to Online and Google Drive is still empty, its library is copied into Google Drive, and every device gets it when it signs in. A safety copy is saved first, in a folder named *Before Google Drive* and the date inside the library folder on this computer; if the copy is interrupted, WorshipLink says so, and **Import a library folder…** with that folder adds the rest.

**To start from nothing:** import the *WorshipLink Starter Library* (8 public-domain hymns and two Bibles) the same way, then add your church's own songs.

**If your library is in folders** (for example `Songs`, `Bibles`, `Backgrounds` from another computer or a backup): sign in, then click **Import a library folder…** (in the Songs panel, or **Settings → Library**) and choose the folder that contains them. Progress shows at the bottom of the window. If it stops half-way (for example the internet drops), do the same again: songs that are already there are updated, and Bibles and backgrounds that are already there are skipped, so nothing is doubled.

**Don't drag files into drive.google.com yourself** — the app can only see the files it put there.

**Import a library folder…** also works later, for adding many files at once: choose any folder that contains a `Songs`, `Bibles`, `Backgrounds`, `Schedules`, `Custom` and/or `Videos` folder — for example a copy of the *WorshipLink* folder downloaded from Google Drive, or the *WorshipLink Restore* backup. For a few files, use **Import** in the Songs tab, **Settings → Bible → Add a Bible (XML)…** and **Backgrounds → Add pictures or videos**.

---

## 6. The library: sign-in, sync and read-only mode

The button at the top of the window, next to the church name, shows where the device stands:

| Button | Meaning |
|---|---|
| **Google Drive** | Signed in and online. Changes are allowed and go straight to Google Drive. Click it to sync now. |
| **Sign in to Google** (gold) | Not signed in, or the sign-in ran out. The saved copy is shown, **read-only**. Click to sign in. |
| **No connection · read-only** | No connection to Google. The saved copy is used; changes are possible again when the internet is back. (Since 1.0.0 also when the desktop app starts without a connection — before, it said *Sign in to Google*. It reconnects by itself; clicking tries at once, no sign-in needed.) |
| **Offline mode** (amber, desktop app) | Switched to Offline mode on purpose: the library folder on this computer is used and changed, and nothing is synced. Click it to open Settings → Library. See [Online and Offline mode](#online-and-offline-mode-desktop-app). |
| **Cloudflare** (0.0.1) | The library is on the church website on Cloudflare and this device has the church password. Changes go straight to Cloudflare. Click it to sync now. |
| **Read-only · Enter password** (0.0.1) | The library is on Cloudflare, without the church password on this device: everything can be searched, previewed and presented, nothing changed. Click it to type the password. (**Enter the church password**: the library is Closed without it.) |

**Sync status (1.0.0).** While a sync downloads anything — and during the first sync after the app starts, or when you click the button — the library button shows a spinner and how far it is: **Syncing songs 120/389** (on smaller screens *Syncing 120/389*, on the narrowest just the spinner; then the Bibles, backgrounds and videos the same way). Afterwards it shows **✓ Up to date** for a few seconds. The quiet checks every minute show nothing unless they download something. Hover over the button to see when it last synced.

**Syncing.** Every device checks the library online about once a minute and whenever its window comes to the front, and downloads only what changed. A change made on one computer shows up on the others within about a minute — the open schedule within about 15 seconds. Videos download in the background (progress at the bottom of the window).

**Progress cards for long jobs (0.0.1).** A restore, a backup, Switch to Online or Offline, a video upload, an import or a schedule zip that takes more than a moment shows a card at the bottom of the screen, where the messages appear: what it is doing, a bar, how many files and MB are done, and about how long is left. A job with several steps (Switch to Online, for example) ticks each step off. The card is only on this computer's screen — never on the projector, the stream or the phones.
- **Hide** puts the card away while the job goes on, in a button at the top (*1 job · 41%*); click that button for the list of jobs, where **Show card** brings a card back.
- **Cancel** is there when stopping halfway is safe: uploads, downloads, the schedule zip and backups (the last complete backup is kept). A restore and Switch to Online or Offline have no Cancel — keep WorshipLink open until they are done.
- Done: the card turns green and closes by itself after 15 seconds (a hidden job just shows a message). Stopped (the internet went away, for example): the card stays, and opens again if it was hidden, with where it stopped and what to do, often with a button to try again.
- Jobs done in a second or two only show a message. What WorshipLink does by itself — the weekly backup, downloading moving backgrounds, copying the library onto this computer — only shows in the button at the top.

**What goes into the shared library** (for every device): songs, Bibles, backgrounds (pictures and moving backgrounds), schedules, presentations with their pictures and videos, and the slide style with the church name, logo and chosen background (`settings.json`).
**What stays on each device:** which schedule is open, the screens chosen in Activate screen (with their slide shapes and the Stream Screen's sound), panel sizes, the Connect code (link and PIN), and the *Auto show* and song-search choices.

**Read-only mode** (offline or signed out): Import, New song, Edit, Delete, Add pictures or videos, Add a Bible, changing the schedule or presentations and the shared slide-style settings are dimmed or hidden, and clicking them explains why. Presenting, searching and previewing all work as usual, from the saved copy (videos included, once downloaded). **Choosing a background still works** (1.4.2): see section 10.

**On the website** Google's sign-in lasts about an hour. When it runs out, the button turns gold: click it and sign in again (usually a single click). Presenting isn't affected. The desktop app stays signed in.

**Signing out:** Settings → Library → **Sign out**. It signs out only that computer or phone: the others stay signed in (1.4.0; before, it signed out every device). The saved copy stays on the device (read-only) until someone signs in again. To take WorshipLink's access away from every computer and phone at once, for example when a computer is lost or stolen, remove it in the church's Google account: **myaccount.google.com → Security → Your connections to third-party apps & services → WorshipLink → Delete all connections** (or **Remove access**). Then sign in again on the computers you still use.
**A different account:** if someone signs in with another Google account, the app asks before replacing the device's saved copy with that account's (empty) library. Choose **Cancel** to stay with the church library.

**Two people editing the same song:** if a song was changed on another computer after you opened it, **Save** asks before saving your version over it.

**Deleting** a song, schedule, template, presentation, Bible or background asks you to **type the word Delete** first (capitals don't matter): the Delete button only works once it is typed. **Cancel** keeps everything as it was. Online, a deleted file goes to the Google Drive Bin, where it can be restored for 30 days.

### Online and Offline mode (desktop app)
The desktop app normally works **Online**: the library is on Cloudflare or in Google Drive, as described above, and without internet the computer's copy is read-only.
**Offline mode** is for working on one computer apart from the others, for example somewhere without internet: the **library folder on this computer** (below) becomes the library. Songs, schedules, presentations, Bibles, backgrounds and the slide style can all be changed, and they are saved in that folder only. Nothing is sent to Google Drive, and other devices don't see these changes.

- **Switch to Offline** (Expert mode): Settings → Library → **Switch to Offline…**, then type **Offline** and click **Switch to Offline**. When the computer is online and signed in, the whole library is first copied into the folder (this can take a while the first time; the progress card shows how far it is). Without internet, the copy already in the folder is used.
- **While in Offline mode** the top button says **Offline mode** (amber). It stays in Offline mode after the app is closed and opened again. The folder's **Choose another folder…** and **Stop using it** are hidden meanwhile.
- **Switch back to Online:** click **Offline mode** at the top (or Settings → Library) → **Switch to Online…**. **First save a copy of this computer's library** is ticked (0.0.1): what was made or changed in Offline mode goes to Downloads first, as a zip laid out like a library folder (*WorshipLink offline library 2026-12-16.zip*); unzip it and use **Import a library folder…** to bring back what you need. Type **Online** and click **Save the copy and switch** (**Switch to Online** when unticked). This needs the internet and the Google sign-in. On a computer where Google isn't set up yet, Settings → Library offers **Set up syncing…** instead, whose last step switches to Online (0.0.1; in Expert mode the **One-time Google setup** form is there too: paste the website's address, or the client ID and secret, and **Save**). **Everything changed or deleted in Offline mode is wiped** and the library is loaded from Google Drive again: new songs and schedules made offline go, songs changed or deleted offline come back as they are in Google Drive, and the slide style too. This is on purpose, so changes made apart from the other devices can't slip into the church's library by accident. The progress card ticks off each step (the copy, checking Google Drive, opening the library, downloading it onto this computer); the library can be used as soon as it is open, and the card stays until the download is done. If Google Drive can't be reached, the app stays in Offline mode and nothing is wiped.
- **To keep something made in Offline mode,** leave **First save a copy** ticked when switching back, or save it yourself first: **Export all** (songs) or **Settings → Download backup** (Expert mode). Then switch to Online and import or re-enter it.
- **Only the desktop app** has Offline mode. The website on the same computer leaves the library folder alone while the desktop app is in Offline mode (Settings → Data says so), and keeps its own copy meanwhile.

### Library folder on this computer
A copy of the library in an ordinary folder on the computer: `Songs`, `Bibles`, `Backgrounds`, `Custom`, `Videos`, `Schedules` and `settings.json`, as in Google Drive. It is updated **one way, from Google Drive to the folder**. The desktop app and the website (Chrome or Edge) on the same computer share it, so the computer downloads the library **only once**. Whichever opens first downloads it, and the other reads the same files. The folder also survives clearing the browser's data.

- **Desktop app:** in use from the start, in **Documents ▸ WorshipLink Library**. **Settings → Data** shows it, with **Open folder**, **Choose another folder…** and **Stop using it**. On a Mac, the first time, macOS asks to let WorshipLink use the Documents folder: click **OK**.
- **Website (Chrome or Edge on a computer):** **Settings → Data → Choose the folder…**, and pick the desktop app's folder, **Documents ▸ WorshipLink Library**. Create it there if it doesn't exist yet. Chrome asks *"Let site edit files?"*: click **Edit files**. On later visits Chrome may ask again (**Settings → Data → Allow**). Choose **Allow on every visit** so it stops asking.
- **After someone clears the browser's data:** the empty library shows **Use the library folder on this computer…**. Choose the same folder, and the whole library loads from it in seconds, even without internet (read-only until you sign in). Signing in then downloads nothing again; only what changed in Google Drive since then.
- **The first time** a computer uses the folder, the app copies the whole library into it once (progress at the bottom). Videos the computer already has are copied, not downloaded.
- **Don't change files in the folder.** Make changes in the app: they go to Google Drive and come back down. A file changed or deleted in the folder by hand is replaced from Google Drive.
- **Don't put it inside a Google Drive folder** on the computer (Google Drive for desktop), or it would be uploaded again. A Documents folder kept by OneDrive is fine.
- **Not available** in Safari, Firefox, or on phones and tablets. They keep their own copy as before.
- **As a backup:** the folder can be loaded into a Google account with **Import a library folder…**.

---

## 7. The screen at a glance

| Area | What it does |
|---|---|
| **Top bar** | Library status (Cloudflare or Google Drive) · **Activate screen** · **Connect** · Fullscreen here · Share screen (computers) · **Desktop app** (website on a computer) · **Help** (the user's manual) · **Settings**. **Activate screen** (0.0.1; was Main Screen, Stage and Stream) is a split button: click its name to turn on the screens of this computer (a green dot shows they are on); **▾** opens its panel with **Assign screen**, **Identify**, each output's **Slide shape** and the livestream's settings (section 13). **Connect** is one QR code for every phone, tablet and TV (1.4.2), with the cameras and the lower third links for OBS (0.0.1). |
| **Schedule** (left) | The service order, with its name and *Saved* above it and **Add section** below. Click an item to preview it; double-click to send it live. Drag to reorder. |
| **Preview** (centre) | All slides of the selected song or passage, on plain black (only Live and the screens use the background). **Click a slide to put it on screen.** |
| **Live** (right) | What the congregation sees now, with ‹ › and **Clear / Logo / Black / Background** (another background at random), video controls when a video plays, the loop bar when a looping presentation is live, the live slide list and *Up next*. |
| **Library** (bottom) | Tabs **Songs**, **Scripture**, **Custom** (presentations), **Backgrounds**, **Function** (message, countdown timer and countdown on screen). Drag the bar above it to resize. |

Section labels are colour-coded: **Verse** blue · **Chorus** red · **Pre-Chorus** teal · **Bridge** purple · **Intro/Ending** amber · **Scripture** green. A section that takes more than one slide is numbered: **Verse 2 (1/2)**, **Verse 2 (2/2)**.

### On a phone or tablet
The control screen also works on phones and tablets (website). In portrait, it shows one panel at a time, with tabs at the bottom (**Library · Schedule · Preview · Live**) and a live bar with **‹ › Black** that is always visible.
Tapping a song or schedule item opens its slides in **Preview**; tap a slide to put it on screen. Use **▲ ▼** to reorder the schedule.
In Scripture, tap a verse, then tap a later verse to select a range.
A phone that runs the full control screen signs in with the church account like a computer. (To only *control* a computer that is presenting, use the **phone remote** in section 14 — that needs no sign-in.)

**Library size on a phone or tablet:** the full control screen keeps its own copy of the whole library in the browser, videos included, about as large as the library in Google Drive. A 200 MB library takes about 220 MB on the phone. Browsers allow a site far more than that (Chrome and Safari: up to about 60% of the phone's storage), as long as the phone has the free space.
- **The first time:** sign in on Wi-Fi, because the whole library is downloaded once. After that, only what changed is downloaded.
- **Memory:** in a test with a 200 MB library (Chrome in phone mode), the app used about 230 MB with a song on screen and about 300–400 MB while playing a 1080p video or showing photos. That's only about 20 MB more than with the church's current library. The rest depends on what is on screen, not on the size of the library. A phone or tablet with 4 GB of memory or more (most from the last few years) handles this easily. On an older one with 2–3 GB, close other apps first.
- **iPhone and iPad:** open the app from the Home Screen (**Share → Add to Home Screen**). In Safari itself, a site's saved data can be cleared after about a week of using Safari without visiting it, and the library then has to be downloaded again. Opened from the Home Screen, this doesn't happen.
- **The phone remote** (section 14) keeps no library at all, so the size of the library doesn't matter for it.

---

## 8. Songs

**Adding songs:** click **Import…** in the Songs tab (1.4.3). Drop song files or a whole folder on the window, or click **Choose files…** or **Choose a folder…** (dragging files onto the WorshipLink window opens the same). The files are read on this computer; nothing is saved until the songs have been checked. WorshipLink looks inside each file, so its name and folder don't matter:
- **WorshipLink**: its own `.txt` song files, or the `.zip` from **Export all**.
- **CCLI SongSelect**: the lyrics download (`.txt`, `.usr` or `.bin`; older and newer downloads), with the writers, the copyright and the CCLI number (the SongSelect footer is left out of the words).
- **OpenLP**: songs exported as OpenLyrics (`.xml`; in OpenLP, File ▸ Export ▸ Song).
- **OpenSong**: the files in its Songs folder (they have no extension).
- **ChordPro** (`.cho`, `.chopro`, `.chordpro`): SongSelect chord sheets, OnSong and others. The chords are left out.
- **ProPresenter**: songs exported as plain text (File ▸ Export), or ProPresenter 6 (`.pro6`) and 5 (`.pro5`) files. ProPresenter 7's `.pro` files are a format of its own: export the songs as text first (the list says so).
- **EasyWorship 6 and 7**: choose its **Data** folder (Public Documents ▸ Softouch ▸ EasyWorship ▸ Default ▸ v6.1 ▸ Databases ▸ Data), which holds `Songs.db` and `SongWords.db`. Close EasyWorship first.
- **Any other program**: words saved as plain text (`.txt`). A blank line starts a new slide, a line such as *Verse 1* or *Chorus* becomes a section header, and the file name gives the title (and the artist, as `Title -by- Artist.txt`).

Next, a list shows each song found, where it came from, its CCLI number and how many slides it makes, and an action for each:
- A song the library doesn't have: **New** adds it, **Cancel** leaves it out.
- A song the library already has — the same title and artist, the same CCLI number, or the same title with the library's artist among the file's writers (the list says whether the words are the same): **Keep existing** leaves the library's song as it is, **Keep both** adds the file's song with *(2)* after its title. The same song twice in the chosen files is shown the same way. **For every song already there** sets them all at once.
- Files that can't be read are listed with the reason; pictures and other files are left out; a Bible file among them is added as a Bible.

**Import** saves the songs into the shared library (or this computer's library in Offline mode), and they appear on every device. (For a whole library folder — songs, Bibles and backgrounds at once, songs that exist updated — **Import a library folder…**, section 5.)

**File format**
- File name: `Title -by- Artist.txt` (also accepted: `Title by Artist.txt` or `Title.txt`)
- Contents: section headers in square brackets. Under a header, **a blank line starts the next slide** of that section; the header is written once, not before every slide:

```
[Verse]
First line of the verse
Second line of the verse

Third line of the verse
Fourth line of the verse

[Chorus]
First line of the chorus
Second line of the chorus

[Bridge 2]
...
```

This song has two sections with slides **Verse (1/2)**, **Verse (2/2)** and **Chorus**: a section with more than one slide is numbered in the slide tags, a section with one slide just shows its name. The name is the header itself, so `[Verse 2]` shows as **Verse 2 (1/2)**. Song files that repeat the header before every slide (as copies of the app before 1.0.0 saved them) show the same slides; the editor shows them with one header, and they are saved that way the next time they are edited.

Optional lines at the very top: `Title:`, `Artist:`, `Key:`, `CCLI:` (the song's CCLI number), `Copyright:`. Since 1.4.3 the app writes `Title:` and `Artist:` itself when the file's name can't hold them exactly (a name has no `? : " / \ * < > |`, reads `_` as a space and ` by ` as the start of the artist, and gets ` (2)` when two songs share it), so the song shows as typed on every device; with a `Title:` line, an empty `Artist:` line means no artist. The editor's **Key** and **CCLI #** boxes are saved in these lines, and a `Copyright:` line is kept when the song is edited (since 1.0.0; before, they were lost when a song was saved).

**Working with songs**
- **Search:** the box next to it chooses what to search — **All** (title, artist and lyrics), **Title** (song titles only) or **Lyrics** (the words only). While searching the lyrics, the list shows the line that matches, with the words highlighted, instead of the first line. Each computer remembers its choice.
- **Click** a song to preview it; **double-click** or **+** adds it to the schedule; you can also drag it into the schedule.
- **New song** / **Edit song** opens the editor. The *Insert* buttons add `[Verse]`, `[Chorus]`, `[Bridge 2]` and the other section headers. Below the lyrics the editor counts the sections and slides. **Save song** writes it to the shared library. **Delete** asks you to type **Delete** first.
- **Import…** never changes a song the library has: **Keep existing** or **Keep both** (above). **Import a library folder…** and **Restore backup…** do update a song with the same title and artist.
- **CCLI report…** lists the songs shown in a period: **Last 6 months** (at first), **This year**, **Last year** or **Choose dates**. For each: its CCLI number, the days it was shown, the days it was also on the live stream (for a CCLI Streaming Licence) and when it was last shown, with totals and the church's licence number at the top. A song counts **once a day**, however many times it goes up, as CCLI counts it, and only while a screen is on — the Main Screen, the Stage, **Fullscreen here**, a phone, tablet or TV on Connect, or the live stream: the Preview, Black, Logo and Clear don't count, and neither does a song tried out with no screen on. Songs with the same CCLI number are one song. Each computer keeps what it showed in a small file of its own each month, in the library's **Reports** folder (`Song usage 2026-12 (k3x9q2).json`), so the report covers every computer, and a song shown on two computers on one day still counts once; a computer without a library keeps them in its browser. What a computer showed in Offline mode goes to Google Drive when it is switched back to Online, and **Restore** never takes anything out of Reports. **Add it** opens a song with no CCLI number in the editor. **Copy** copies the table (paste it into a spreadsheet or an e-mail); **Download for a spreadsheet (.csv)** saves it. WorshipLink sends nothing to CCLI. The count starts with 1.4.3.
- **Export all** downloads the whole library as a zip in the same format (also a handy backup).
- Long sections are split automatically into slides of at most *N* lines (Settings → *Max lyric lines per slide*, default 4); those slides are counted in the section's numbering too.

---

## 9. Scripture and Bible translations

**Built in:** King James Version (public domain), always available.

**The church's translations** are in Google Drive: ADB (Tagalog), ESV, HCSB, MSG, NIV, NKJV, NLT, RSV and YLT, after the first-time import (section 5).

**Adding a translation**, in any language: **Settings → Bible → Add a Bible (XML)…** and choose the file (`.xml`, or compressed `.xml.gz`) — or drag it onto the window. The **file name is the short name** shown in the list (`NIV.xml` → NIV); if the name isn't usable, the app asks for one. Adding a file with a short name that already exists asks before replacing it. **Remove** next to a translation deletes it from Google Drive for every device.

**The Bible table** (Settings → Bible, 1.4.2) has one row per translation:

| Column | What it is |
|---|---|
| **Use** | Ticked: the translation is in the translation lists (Scripture tab, the phone and tablet remote). Untick one to leave it out of the lists without deleting it. At least one stays ticked. |
| **Abbreviation** | The short name (from the file name), shown with the reference on the slides |
| **Description** | The translation's full name, with *Built in · public domain* or how many verses the file has |
| **Language** | The language it is listed under. Filled in from the abbreviation (KJV, NIV… English; ADB, MBB… Tagalog; FSV Filipino; an unknown one *Other*); click it to type another. |
| **Remove** | Deletes it for every device (type *Delete* first). The built-in KJV says *Built in*. |

The ticks and languages are shared through Google Drive (`settings.json`), so every device lists the same translations; like the rest of the library they change only while online and signed in.
Most modern translations are copyrighted, so use files your church is licensed to use.

**Supported XML formats:** Zefania, OSIS, OpenSong, Beblia. A minimal Zefania file looks like this:

```xml
<?xml version="1.0" encoding="utf-8"?>
<XMLBIBLE biblename="King James Version">
  <INFORMATION><title>King James Version</title><identifier>KJV</identifier></INFORMATION>
  <BIBLEBOOK bnumber="43" bname="John">
    <CHAPTER cnumber="3">
      <VERS vnumber="16">For God so loved the world, that he gave his only begotten Son, …</VERS>
    </CHAPTER>
  </BIBLEBOOK>
</XMLBIBLE>
```

`bnumber` is the book number (1 Genesis … 66 Revelation). Book names may be in any language.

**Finding verses**
- Type a reference: `John 3:16-18`, `jn 3 16`, `1 Cor 13`, `Ps 23:1-4`, `Romans`. The preview updates as you type. Press **Shift+Enter** to send it live.
- **Auto show** (the button after *Find*): when it is on (red dot), pressing **Enter** (or **Find**) after a reference sends it **live straight away** — no Shift needed. Nothing goes live while you are still typing; Preview just follows what you type. Search words with Enter still search. Each computer remembers whether it is on.
- **Compress** (the button after *Auto show*, 1.0.0): when it is on (red dot), a Bible passage goes on **one slide** instead of being split by *Characters per Bible slide* — Genesis 1:1-5 is one slide instead of two — and the text shrinks to fit. The same for **Tithes** and two translations **side by side**, which otherwise show one verse a slide. A very long passage still goes on as few slides as keep it readable (about four times *Characters per Bible slide* each; Psalm 119:1-40 makes three). Switching it while a passage is on screen keeps the verse that was showing. Songs, presentations and notes are never changed. Each computer remembers it; the phone remote's Compress button switches it too.
- The translation lists are **grouped by language** (1.4.2): the languages in alphabetical order (*Other* last), and the translations in alphabetical order within each — both lists here, Settings → Bible and the phone remote.
- Type words, or a `"quoted phrase"`, then press **Enter** to search the whole Bible, the Old or New Testament, or the current book.
- Click a verse to select it; **shift-click** to select a range; **double-click** to go live.
- Long passages are split into slides by length (Settings → *Max characters per scripture slide*).

**On the screen:** the reference — for example **John 3:16** with the translation's short name beside it — is at the **top in the middle, larger than the verses**, and the verses are centred below it. (Settings → *Show the scripture reference above Bible verses* turns it off.)

### Smart or Classic search

Next to the search box are two small buttons, **Smart** and **Classic**. The app remembers the choice on this device.

- **Smart** is the one box as before: type a reference (`john 3:16-18`, `ps 23`) or some words to search for.
- **Classic** is three boxes, **Book · Chapter · Verse**, as in EasyWorship:
  - Type the first letters of the book: the name completes itself (`ro` → Romans) and a short list of matching books opens — **↑ ↓** pick another, or click one.
  - **Tab** or **→** at the end of a box jumps to the next box (**Enter** in Book does too); **Shift+Tab**, **←** at the start, or **Backspace** in an empty box goes back. Typing **:** or a space after the chapter jumps to Verse.
  - Verse can be one verse, a range (`16-18`) or left empty for the whole chapter.
  - The Preview follows as you type. **Enter** keeps the passage in the Preview (or sends it live when **Auto show** is on) and puts the cursor back in Book, ready for the next passage. **Ctrl+Enter** or **Shift+Enter** sends it live.
  - Clicking a book, chapter or verse in the lists below fills the boxes too.
- Searching for words is only in **Smart**.

### Two translations side by side, Tithes, History
**Two translations:** the second list after the translation (it says **None**) puts a second translation **beside** the first, one verse per slide, with each translation's short name above its column — for example NIV with ADB. Only translations that number every verse on its own can be paired: **MSG** runs verses together, so it isn't offered (with MSG as the first translation, only *Tithes* is). The choice stays until you change it. A schedule item keeps the pair it was added with.

**Tithes** (the last choice in the same list): the slide shows the church's **online tithes details on the left** — Account Name, Account Details, Code and Reference, typed once in **Settings → Tithes** — and **the verse on the right**, with the reference on top, one verse per slide. On the live stream the lower third shows **only the tithes details** (two columns). The **Stage** (window and screens) shows **only the verse**, without the giving details (1.4.2). The list goes back to **None** by itself when you leave the Scripture tab, or when something other than a Bible verse goes live.

**History:** the column on the right lists the **last 100 passages shown** on this computer, newest first, each with its reference, translation, time and text. The small **copy** button on a passage copies its reference (for example "Hebrews 11:8"), ready to paste into the notes or a message. **Click** one to see it again in Preview; **double-click** to show it. **Clear** empties the list. On a phone, the **History** button above the verses shows it.

---

## 10. Backgrounds

The **Backgrounds** tab shows the library's backgrounds: pictures, and **moving backgrounds** (short looping videos, marked **▶ Moving**).
- **Add pictures or videos** saves them into the library. Pictures: JPG or PNG; large photos are resized to 1920×1080. Moving backgrounds: MP4 (or WebM), ideally a short seamless loop in 1080p, at most 300 MB (with the library on Cloudflare, at most **20 MB**). Uploading shows its progress at the bottom of the window.
- **Click** a background to use it behind all slides; **No background** switches it off. The choice is part of the shared slide style, so every device uses it.
- A moving background plays **silently and loops** behind the words, on the projector, on **Fullscreen here** and in the Live preview. It rests while **Black** is on and while a picture or video slide fills the screen, and carries on afterwards.
- Every computer downloads its own copy of a moving background in the background (progress at the bottom). Until then — and on the TV screens, which can't play it — its **first frame** is shown as a still picture.
- **✕** deletes a background for every device.
- **Background** (under Live, beside **Black**): changes to **another background picked at random** from this library — handy between songs. The phone and tablet remote have it too.
- **While read-only** (offline or signed out, 1.4.2): choosing a background still works — clicking one, **No background**, **Background** (**W**) and the remote's button. It shows at once on this computer's screens, and is saved to the shared slide style when the device is online and signed in again. **Add pictures or videos** and **✕** (delete) wait until then: they are hidden while read-only.
- **Settings → Darken background image** keeps text readable on bright pictures and busy videos.

*Tip:* calm, slow loops work best behind lyrics. Free ones are easy to find by searching for "worship motion background loop"; check the licence allows church use.

---

## 11. Presentations (Custom tab): announcements, pictures and videos

The **Custom** tab holds **presentations** you make in the app. A presentation works like a song: it has a **title** (for example *Announcements*, *Welcome*, *Church camp*) and **slides** under it. In the schedule it is one item; in Preview you see its slides, and you click a slide to show it — exactly like a song or a Bible passage. Each presentation is saved in Google Drive and appears on every device.

**Making one:** **New presentation** → the presentation title → its slides → **Save**. Each slide has a layout:

| Layout | Shows |
|---|---|
| **Text** | a heading (optional) and lines of text, in the slide style from Settings (font, colours, background image) |
| **Picture with text over it** | a picture filling the screen, darkened a little, with the heading and text on top |
| **Picture only** | the whole picture (a flyer or poster), with black bars if its shape differs from the screen |
| **Video** | a video, full screen |

- **Text slide**, **Picture slides…** (several pictures at once, one slide each) and **Video…** add slides; **▲ ▼** reorder them and **✕** removes one. Each slide shows a small preview of how it will look.
- Pictures are made smaller (at most 1920×1080) before they are saved.
- **Videos:** use MP4 files (they play everywhere; some iPhone `.mov` clips don't play on Windows or Linux). Each video slide has **Loop** (plays again and again — for example a video running before the service) and **Sound**. The video is uploaded to Google Drive (a **Videos** folder) when you click **Save** — the progress shows at the bottom. Every other computer then downloads its own copy in the background, so videos also play offline. Keep them reasonably small: a few minutes of 1080p is fine; the app asks before using a video over 300 MB and refuses one over 1 GB. With the library on Cloudflare a video can be up to **20 MB** (about a minute in 720p).
- **Click** a presentation to preview its slides; **+**, double-click or dragging adds it to the schedule. The pencil, or **Edit presentation** above the preview, opens it again. **Delete** (in the editor) removes the presentation and its pictures and videos from the library.
- **Live stream** (under each slide): what the Stream Screen, the Zoom/OBS window, the camera links and the OBS lower-third link show for that slide. **Lower third** (the usual) shows the slide's text — or the text typed in the box under it, which is how a **picture or video slide** gets a lower third too (otherwise it has none). **The whole slide** shows the slide itself, full screen, in place of the camera — for a poster you want online viewers to see (a video slide shows as its first picture).
- **Loop** (at the top of the editor): tick it and choose the **seconds per slide**. When the presentation is live, it moves on by itself and **starts again after the last slide** — for announcements before the service. A video slide plays to its end first (unless the video itself loops). **Black**, **Logo** and **Clear** pause it; **Next / Previous** still work, and Next on the last slide moves on to the next schedule item. Under Live, a bar shows when the next slide comes, with **Pause loop**.

**Showing a video:** click its slide. It plays from the start on the projector (Main Screen) and on **Fullscreen here**, and silently in the Live preview. Under Live you get **pause / play**, **⟲** (from the start), a bar to jump within it, and **sound on / off**. **Black**, **Clear** and **Logo** stop the video; showing it again starts it from the beginning. When a video ends, its last picture stays on screen unless it loops.
- On the **website**, Chrome may start the Main Screen window's video without sound until someone has clicked in that window once; the app says so. One click anywhere in the Main Screen window turns the sound on (once per window). The desktop app doesn't have this limit.
- **TVs** (the screens connected with Connect) show a picture from the start of the video instead: a TV can't fetch the video from the church's private Google Drive. To show a video on a TV, connect a computer to it by HDMI.
- The phone remote shows a video slide as *(video)*. The live-stream lower third shows a presentation slide's text (with its heading above it), its own lower-third text if one is typed, and nothing during picture and video slides without one — unless the slide is set to **The whole slide**.

---

## 12. Schedule (service order)

The schedule is kept in the shared library (on Cloudflare or in Google Drive) and syncs by itself: build it on one computer (or at home on the website) and it appears on the others.

- **The name** of the open schedule is shown above it, with *Saved* / *Saving…* / *Read-only*. Every change is saved online about a second later — there is no Save button. **Click the name to rename** the schedule.
- **New** starts a new schedule: give it a name (the date, e.g. *2026-11-15 Service*, is suggested) and choose to start from a **Blank schedule** or a **template** (below).
- **Open** lists the library's schedules, newest first, with **Delete**; the one open now is marked.
- Every computer with the same schedule open gets changes from the others within about 15 seconds. A computer with no schedule open opens the latest one by itself; when a new schedule is made on another computer, the others mention it (use **Open** to switch).
- If two people change the same schedule at the same moment, both changes are kept (items added on both sides, items removed on either side, and so on).
- Offline or signed out, the schedule is read-only (it still presents normally).
- Add items with **double-click**, **+**, **Add to schedule**, or by dragging from the library. Drag items (or use **▲ ▼**) to reorder; **✕** removes one.
- **Dragging Scripture in (1.0.0):** drag the highlighted verses of a passage (or one verse outside them: just that verse), a row of the **History**, or the **Preview title** (anything in Preview that isn't in the schedule yet) and drop it where it should go — a gold line shows the place. The translation, a second translation beside it, or Tithes, come with it.
- **On a touch screen** (no mouse dragging there), **press and hold** a song, presentation, verse or History row for half a second, then drag it onto the schedule and lift your finger. Moving straight away scrolls the list as usual.
- When the last slide of an item is showing, pressing **Next** moves on to the first slide of the next item.

**Sections.** **Add section** (below the schedule) puts in a heading such as *Worship*, *Word* or *Announcements* to group the items. Headings show as a band in the theme colour (gold in Dark, blue in Blue, and so on), and the items under a heading have a thin stripe in the same colour.
- **Click a heading** to choose it: it says *adding here*, and what you add next goes to the end of that section instead of the end of the schedule. Click it again to stop. A new section is chosen straight away, so you can add a section and then its items.
- **Double-click** a heading (or the pencil) to rename it; **✕** removes only the heading (the items under it stay). Headings move like items.
- Headings only organise: **Next** and *Up next* skip them, and nothing shows on screen for them.

On a device that has never signed in to Google, the schedule stays on that device: **Save** downloads it as a file and **Open** opens such a file.

### Templates
A **template** is a schedule to start from: its sections, and the songs, readings and presentations used every week (for example *Sunday service* or *Communion Sunday*).
- **Make one:** build the schedule, then **New → Save the open schedule as a template…** and give it a name. Saving under a name that exists asks before replacing it.
- **Use one:** **New** → choose the template (it shows what is in it) → the name becomes the date and the template's name → **Create**. The new schedule is a copy: changing it never changes the template.
- **✕** next to a template deletes it. Templates are kept in the library (folder **Templates**), so every computer has them; they need the internet, like making a new schedule.

### A schedule to another computer (1.4.3)
For a computer that uses another library (another Google account, or Offline mode), or a church that borrows a service:
- **Export…** (the arrow pointing down, beside **Open**; in a wide schedule panel, and on a phone, it shows its name; in a narrow panel the word *Schedule* steps aside for the buttons) lists what goes into the zip — the songs, the presentations (their pictures are inside them) and the videos they play, with their sizes — and what doesn't: the scripture (a passage only names its translation; the other computer uses its own Bibles) and items not found in the library. **Save zip** downloads `<schedule name>.worshiplink.zip`, with the folders `Schedules`, `Songs`, `Custom` and `Videos`, as in the library.
- **Import…** (the arrow pointing up) on the other computer opens that zip and lists what is in it, each with an action:
  - not on that computer: **New** adds it, **Cancel** leaves it out of the library and of the schedule;
  - already there (a song with the same title and artist; the same presentation, or one of the same name; a video of the same name is the same file): **Keep existing** uses its own copy, **Replace** puts the zip's copy in its place (in every schedule that uses it), **Keep both** adds the zip's copy with *(2)* after its name. **For everything already on this computer** sets them all;
  - a video is only needed while its presentation is imported (**New**, **Replace** or **Keep both**); otherwise it says *Not needed*;
  - a translation that computer doesn't have is named: add it in **Settings → Bible** and the passage shows.
- **Import schedule** saves the schedule under its own name — never over another one: the name gets *(2)* when it is taken — and opens it, each item using what the computer now has. Presentations need a library (signed in, or the desktop app); a website with nothing signed in leaves them out.

---

## 13. Presenting: projector, second screen, TV

### The screens of this computer: Activate screen (0.0.1)
Everything that goes on a screen connected to this computer is in **Activate screen** at the top (until 1.4.3: the **Main Screen**, **Stage** and **Stream** buttons). Three outputs can go on those screens:

| Output | What it shows |
|---|---|
| **Main Screen** | The slides with their backgrounds, for the congregation: the projector |
| **Stage Screen** | The live words in white on black, the time, the countdown timer and the Stage message, for the musicians and the preacher (*Stage Screen* below) |
| **Stream Screen** | The camera with the song words and Bible verses as a lower third, as the livestream shows it: for a TV in the kids room, say (*Live stream* below) |

1. Click **▾** beside **Activate screen**. Under **Assign screen**, each screen connected to this computer has its number, its name and size, and a list: **Not used**, **Main Screen**, **Stage Screen** or **Stream Screen**. Not sure which is which? Click **Identify**: every screen shows its number, big, for a few seconds.
2. Choose what each screen shows. It goes on at once, full screen on that screen. An output goes on one screen only: once chosen, it is greyed out in the other lists (*on screen 2*); to move it, set its screen to **Not used** first. **Not used** turns that screen off — it asks first, as the screen goes blank. Choosing the screen this window is on asks first too.
3. From then on, **one click on Activate screen** turns them all on, each on its own screen, and a **green dot** on the button shows they are on. If one of them is off — its window was closed, or its screen was unplugged for a while — a click turns that one back on and leaves the others as they are (the button's tooltip says so). With all of them on, a click turns them all off: it asks first, as the screens go blank.
4. The first time, before any screen is chosen, **Activate screen** works as the Main Screen button did: with one projector connected, the slides go full screen on it straight away; with more screens, the panel asks which is the Main Screen's; with only this screen, the Main Screen opens as an ordinary window (use **Fullscreen here** instead).

The panel stays open while you choose and **scrolls** when it is taller than the window; **Esc**, its **▾** or a click outside closes it. It says which outputs are on and on which screen (*On · screen 2*). Each computer keeps its own choices.

**Desktop app:** each output fills its screen by itself; double-click it to leave or return to full screen.

**Website (Chrome or Edge):** the first time, the browser asks to *manage windows on all your displays*: click **Allow** (or **Find my screens** in the panel). Then click once in each window (*"Click here to fill this screen"*) to make it fullscreen; **Esc** leaves fullscreen. Until the browser may see the screens — and in browsers that can't place windows, such as Safari and Firefox — the panel has a row for each output that turns it on in a window: drag it onto its screen. There, **Activate screen** turns the Main Screen on and off, as its button did, and turns off the others that are on. For one click to open several windows, and for **Identify** to show every number at once, allow pop-ups for the site (the pop-up icon in the address bar → **Always allow**).

### Slide shape (1.4.2)
Most projectors and TVs are 16:9 (wide), but some are 4:3 or 16:10. Each output has its own **Slide shape** in the **Activate screen** panel:

| Choice | What it does |
|---|---|
| **Match screen** (at first) | The slides take the shape of the screen they are on: a 4:3 projector, a 16:10 screen or a wide screen is filled, with no black bars. The words are fitted to the new room, and the background fills it too. On a 16:9 screen nothing changes. |
| **16:9** | The usual shape for TVs and projectors. On a screen of another shape, black bars fill the rest. |
| **16:10** | For laptop-style screens. |
| **4:3** | For older projectors. |

- The Live monitor shows the Main Screen's shape, and **Fullscreen here** follows it.
- The Stage Screen has its own: with **Match screen** the words use the whole stage screen under the clock bar, so they can be as big as it allows.
- The Stream Screen has its own (0.0.1): with **Match screen** the camera and the lower third fill its screen — a 4:3 TV in the kids room, say.
- **Phones, tablets and TVs through Connect** follow the shape of what they show: a Main Screen device the Main Screen's, a Stage device the Stage's. With **Match screen** each fills its own screen — a tablet's 4:3 screen on a music stand, a phone turned sideways (larger on the TV it is mirrored to, too), a smart TV.
- Each computer keeps its own choices. A change shows at once, even during a service: the slide on screen is laid out again (a video plays on).
- The Zoom/OBS window, the camera links and the lower third link stay 16:9 (the size OBS, vMix and Streamlabs expect).
- **Slide shape** is under **More settings** in the panel, in Expert mode.

### Single screen
**Fullscreen here** (Expert mode) shows the Main Screen fullscreen on the current screen, in its **Slide shape**. Press **Esc** to return. In **Standard mode** there is no Fullscreen here button: with only this computer's screen connected (and nothing else on), **Activate screen** does the same (0.0.1).

### Phones, tablets and TVs, no cable: WorshipLink Connect (1.4.2)
**Connect** in the top bar is one QR code, link and PIN for every phone, tablet and TV (it replaced the TV and Phone remote buttons and the Cameras window's code). Since 0.0.1 everything outside this computer is in it: the cameras, and the lower third links for OBS. Any TV can show the slides with no cable: a phone or tablet that scans the code and is mirrored to the TV, or a smart TV's own web browser. Several screens at once.

**On the computer (desktop app or website)**
1. Click **Connect**. Opening it turns it on, and it stays on, after restarts too, until you click **Turn off** at the bottom of the window (it asks first); then the phones and screens are let go — phone cameras carry on — and no screen can connect.
2. At the top: the **QR code**, the link with **Copy link**, and the **PIN** with **New link and PIN**. **Desktop app:** two tabs, **Wi-Fi** first — devices on the church Wi-Fi get everything straight from this computer, with no internet — and **Internet**, for devices on another network (mobile data, a guest Wi-Fi). The Wi-Fi code is a secure link (`https://`, port 8775), so a phone camera remembers its permission; the first time on each phone it warns that the connection isn't private (see *Cameras* below). **Website:** the Internet code (a web page can't be reached on the Wi-Fi).
3. Below it, every part with its own link and **Copy link**, the devices using it and how fast they answer (for example *2 devices connected · 8–12 ms*):

| Group | Part | For |
|---|---|---|
| **Monitor** | **Main Screen** | What the projector shows — a TV the church watches. Desktop app: the short address for a smart TV, for example `192.168.1.20:8765/main` (`/tv` still works). |
| | **Stage** | What the Stage Screen shows — the musicians: a tablet on a music stand, a TV facing the band (`192.168.1.20:8765/stage`). |
| **Control** | **Remote** | The phone or tablet remote (section 14). |
| **Stream** | **Stream picture** (*Window* until 0.0.1) | The stream picture (the camera with the lower third), with the camera's sound: a TV or tablet in another room, or OBS on another computer. |
| | **Lower third** (0.0.1) | The lower third alone, for OBS, vMix or Streamlabs (*Lower third link* below). Desktop app, Wi-Fi tab: **OBS on this computer** and **OBS on another computer**; Internet tab: one link for anywhere. |

4. Under the parts: the **Cameras** (0.0.1; *Cameras* below), with how their link is doing.
5. The **Connect** button says how many devices are connected, for example **Connect · 3**.

**On the phone or tablet:** scanning the code opens **WorshipLink Connect** — *What is this device for?* — with **Main Screen** and **Stage** (Monitor), **Remote** (Control), **Stream picture** and the cameras (Stream). Tap one. The last choice is marked, for next time.

**Phone or tablet, mirrored to the TV**
1. Scan the code with the phone's camera (or with the **WorshipLink TV** app, below) and tap **Main Screen** (or **Stage**).
2. Turn it sideways: it shows only the slides, full screen, and stays awake.
3. Mirror it to the TV — iPhone: **Control Centre → Screen Mirroring →** the TV; Android: **Cast** or **Smart View**. Keep it on its charger.

**Smart TV with a web browser** (Samsung: *Internet*; LG: *Web Browser*; other brands: the browser app)
1. Type the short address under **Main Screen** on the **Wi-Fi** tab, for example `192.168.1.20:8765/main` (or `…/stage` for a TV facing the band), once, and **bookmark it**. No code needed: on the church Wi-Fi it is display-only.
2. Press **OK** on the TV remote for **full screen**.
3. Next time, open the bookmark: it shows the slides as soon as WorshipLink runs with Connect on. With the website, type the link that **Copy link** copies, once (it holds the computer's code).

**A stage screen, no cable.** Choose **Stage** on a tablet on a music stand, or open `…/stage` in the browser of a TV facing the band. It shows what the Stage Screen shows: the live words in white on black, the date and time at the upper left, the **countdown timer** (Function tab) at the upper right — yellow in the last minute, red after zero — and BLACK, CLEAR or LOGO when the projector shows them. The **Stage message** shows too (not the Main Screen's message); the countdown on screen, the background and the tithes details don't.

**What the screens do**
- A **Main Screen** screen shows the live slide, Clear, Black and Logo, the Main Screen message and the countdown on screen; a video slide shows its first picture.
- After a drop, or when WorshipLink restarts, they connect again by themselves; the last slide stays up meanwhile, with *Reconnecting…* in a corner.
- **Turn off** stops them all at once: they show *Connect is turned off on the computer* instead of the last slide, and come back by themselves when Connect is opened again.
- On the church Wi-Fi a slide reaches the TV a few thousandths of a second after **Next** (in the tests, about 5 ms). Over the internet it takes as long as the internet does.

**The TV page as an app (WorshipLink TV).** On a phone or tablet, open the TV page and **Share → Add to Home Screen** (iPhone, iPad) or **Install** (Android). It opens on the QR scanner, with **Reconnect to …** for the computer it used last over the internet. Scanned in the app, Connect's code opens the view the app showed before (Main Screen or Stage); a **Wi-Fi** code opens the computer's own page, inside the app, with no internet needed.

**Other ways to show the slides on a TV** (folded under the parts in the Connect window): an HDMI cable, Miracast or AirPlay as a second screen, a phone or tablet as the screen, and — on the website — **mirror mode** (below).

*Tips:* turn off the TV's screen saver / eco auto-off if it dims during long pauses. If the router gives the computer a new address, the short address changes: type the new one (or ask whoever runs the network to reserve one address for that computer). With several networks, choose the right one under **This computer's address** in Connect. On Windows, if a device can't open the link, click **Allow through Windows Firewall** in Connect. If the TV's browser is very old, a cheap TV stick with a browser (Fire TV with Silk, Google TV) works the same way.

The QR code replaced the 6-digit TV code and Chromecast casting (before 1.4.2), and Connect replaced the separate TV, Phone remote and Cameras codes (1.4.2). In 0.0.1 the cameras and the lower third links moved into it.

### One phone only — mirror mode (website)
1. Put the songs and verses in the **Schedule** first, in order.
2. Tap **Connect → Other ways to show the slides on a TV → Start mirror mode** and turn the phone sideways. The phone now shows only the slide.
3. Mirror the phone to the TV: **Control Centre → Screen Mirroring →** the TV.
4. Control it by touch: **tap the right side** for the next slide (at the end of an item it carries on into the next schedule item), **tap the left side** to go back, **swipe up** for black (swipe up again, or tap, to bring the slide back), **press and hold** to leave mirror mode (Android: the Back button too).
5. While you're out of mirror mode — to pick something that isn't in the schedule — the TV shows your whole screen. Put up black first if you don't want the church to see it.

*Tips:* the phone and TV must be on the same network (if the TV is plugged in by cable, use the Wi-Fi from that same router). For the cleanest picture on an iPhone, open the website from its Home Screen icon (Share → Add to Home Screen). iPhones normally hide notifications while mirroring.

### The TV as a second screen
- *Windows (Miracast):* press **Win + K**, connect to the TV and choose **Extend**. The TV becomes another screen: in **Activate screen ▾**, give its number the **Main Screen** (or the **Stream Screen**).
- *Mac (AirPlay):* Control Centre → **Screen Mirroring** → the TV → **Use As Separate Display**, then give it the **Main Screen** in **Activate screen ▾**.

> An **HDMI cable** is still the most reliable option for Sunday services.

### Stage Screen (for the people on stage)
An output for a screen facing the stage (a confidence monitor): the **live slide as the projector shows it, but without the background** (white words on black), the **date and time** at the upper left and the **countdown timer** (Function tab) at the upper right. When the projector is black, cleared or showing the logo, the Stage Screen says so in the middle of its top bar; the **Stage message** (Function tab) shows on it, not the Main Screen's message (1.4.2). The tithes details don't show: only the verse. A video slide shows as a still picture. No cable to the stage? Connect's **Stage** shows the same on a tablet or a TV (see *WorshipLink Connect*, above).
1. In **Activate screen ▾**, give the stage monitor's screen the **Stage Screen** (*The screens of this computer* above). It goes on at once, and from then on **Activate screen** turns it on with the others.
2. It has its own **Slide shape** in the same panel.
3. On the website, click the Stage Screen once to fill the screen. In the desktop app it fills the screen by itself; double-click to leave or return to full screen.

### Message and countdown timer (Function tab)
**Message on the Main Screen:** type it (up to 200 characters) and click **Show message** (or press Enter). It appears **along the bottom of the slide** on the Main Screen, Fullscreen here and the Main Screen TVs — not on the Stage and not on the live stream (1.4.2) — and stays, over every slide, until you click **Hide**. The slide moves up a little to make room. Changing the text and clicking **Update message** replaces it. The last messages are listed under **Recent** to use again.

**Message on the Stage** (1.4.2): a message of its own for the musicians, for example *Last chorus twice*. Type it and click **Show on the Stage** (or press Enter): it shows only on the Stage Screen and Connect's Stage screens — the congregation doesn't see it — until you click **Hide**. The two messages are shown and hidden separately; the tablet remote's **Function** drawer has both.

**Countdown timer:** click a preset (1–60 minutes; it starts at once), or type the minutes (up to 600) and click **Start**. **Pause / Resume**, **Reset** (stops it and takes it off the Stage Screen) and **−1 / +1 min** adjust it. It shows on the **Stage Screen's upper right**; in the last minute it turns yellow, and after zero it shows the extra time in red (−0:12). The Function tab's name shows the time left and **MSG** while a message (either one) is on screen, whichever tab is open. The message and timer belong to this computer and carry on if the page reloads.

**Countdown on screen:** for the room, before the service. Choose **Fixed time** (5, 10 or 15 minutes) or **Count to a time** (for example 10:00, or 00:00 for a New Year's Eve countdown), type the words above the time (for example *Service starts in*) and click **Start**. It shows in the **top left corner of the Main Screen** (the projector, Fullscreen here and the Main Screen TVs), never on the Stage or the live stream. **Pause** holds it on the screen; **Reset** takes it off. It turns yellow in the last minute and goes away by itself at zero. **Black** hides it; the **Logo** doesn't.

### Live stream: Set up streaming, the Stream Screen and the Zoom/OBS window
The livestream picture is the camera, with the live song lyrics and Bible verses as a **lower third** along the bottom. It is set up in **Activate screen ▾ → Stream Screen** (0.0.1; until 1.4.3, **Stream** in the top bar), and shows in two places on this computer, which can both be on at once:
- **The Stream Screen**: full screen on a screen of its own, given to it under **Assign screen** — a **TV in the kids room**, or a screen in the foyer. It has its own **Slide shape**, and its own **Sound**.
- **The Zoom/OBS window** (the stream window before 0.0.1): a window called **Zoom/OBS — WorshipLink**, for Zoom, Teams, Google Meet or OBS on this computer to share or capture. It is silent and always 16:9.

**Set up streaming…** (in the Activate screen panel, and in Connect → Stream) asks where the stream goes and shows only those steps, each ticking itself off: **Zoom, Teams or Google Meet** (choose the camera, open the Zoom/OBS window, share it in the meeting, check the words); **YouTube or Facebook with OBS on this computer** (choose the camera, **Copy the camera link** into OBS as a Browser source 1920 × 1080 — the step ticks itself off when OBS opens it — check the words, go live in OBS); **OBS on another computer** (the same, with the link for this network or for the internet); **a TV in another room** (choose the camera, the Stream Screen for a TV cabled to this computer or Connect's code for a TV with a browser, its sound, check the words). **Show a test slide** puts a test line on the stream only, for 8 seconds. By hand, as below:

It works in the desktop app and on the website. TVs and OBS on other computers get the same picture through **Connect → Stream → Stream picture** (called *Window* until 0.0.1).

1. Connect the camera to the computer: a USB webcam, or a video camera through an HDMI capture device. The computer's own camera is **Camera 1**; more cameras and phones are set up in **Connect → Cameras** (see *Cameras* below).
2. Click **▾** beside **Activate screen**. Under **Stream Screen → Background** choose **Camera** and pick one of the five cameras. The first time, the browser (and a Mac) asks to allow the camera: allow it.
3. **A TV in the kids room** (cabled to this computer): give its screen the **Stream Screen** under **Assign screen**. It shows the camera with the lower third, full screen, and **Activate screen** turns it on with the other screens from then on.
   - **Sound:** the Stream Screen's **Sound** list plays the camera's sound — when **Sound** is ticked for that camera in **Connect → Cameras** — on the speaker you choose, such as that TV (over its HDMI cable). It is **Off** at first. Don't choose the church speakers: the camera hears the room, and it would echo.
   - A TV that isn't cabled to this computer can show the same with its sound: open **Connect → Stream → Stream picture**'s link in its browser.
4. **Zoom, Teams, Meet or OBS on this computer:** click **Open Zoom/OBS window**. For the sharpest picture, drag it to a spare screen and **double-click** it for full screen. Don't minimise it. **Close Zoom/OBS window** closes it again (it asks first). **Activate screen** leaves it alone: turning the screens off never cuts the stream.
5. Present as usual. The lower third shows the live slide — lyrics two lines at a time, Bible verses with their reference, the text of presentation slides — and hides on **Clear**, **Black** and **Logo** (and during picture and video slides). **Hide lower third** hides it on the Stream Screen, the Zoom/OBS window and every camera link (the projector keeps the words).
6. Share or capture the Zoom/OBS window:
   - **Zoom, Teams or Meet:** *Share screen* → the **Zoom/OBS — WorshipLink** window.
   - **OBS Studio** (YouTube, Facebook): **Sources → + → Window Capture** → the **Zoom/OBS — WorshipLink** window; stretch it to fill the canvas. Sound comes from your mixer as usual.
   - **Several cameras in OBS:** use the **camera links** instead of the window (see *Cameras* below): one Browser source for each camera, each with the lower third on top, and switch between them with scenes.
   - **OBS already shows the camera** (or a video switcher such as an ATEM): choose **Green screen** instead. In OBS, put the Window Capture above the camera and add **Filters → Chroma Key** (green). For a switcher, make the window full screen on a spare HDMI output and key it.

**The look** is set in the same panel, under **Stream Screen → Lower third**: size (small, medium, large), style (dark band, box, or text only with a shadow), maximum text size, whether lyric lines are joined in pairs, and whether the song title or the Bible reference shows above the words. Like the slide style, it is shared by every computer through Google Drive. The background and the camera are chosen on each computer.

*Good to know:* on Windows a camera works in one program at a time — if OBS or Zoom is already using it, WorshipLink says the camera is busy: use **Green screen** then. In Chrome or Edge, keep the Zoom/OBS window and the Stream Screen visible (a covered window can stop updating); the desktop app keeps it updating when covered.

### Cameras: phones and computer cameras for the stream
Five cameras for the live stream. **Camera 1** is the computer's own camera (built-in or USB) and is always there; **Cameras 2–5** are phones — any phone with a browser, no app to install — or more cameras on the computer. The Stream Screen and the Zoom/OBS window show the camera you choose, and every camera has its own **camera link** for OBS, vMix, Streamlabs or any program that takes a browser source: the camera, with the lower third on top.

Phones join with **Connect** (1.4.2), the one QR code for every phone, tablet and TV, and since 0.0.1 the cameras themselves are in Connect, under its parts (until 1.4.3: **Stream → Cameras…**). A camera of this computer runs while its card can be seen there, so opening Connect for its QR code doesn't turn the computer's camera on. In the desktop app, phones on the church Wi-Fi use its **Wi-Fi** code: no website and no internet needed. With the **Internet** code (and on the website), phones need your WorshipLink website and the internet, but only to find the computer: the picture itself goes straight from the phone to the computer over the Wi-Fi when it can.

**Adding a phone**
1. Click **Connect** at the top; the cameras are under its parts, in **Cameras**. The desktop app has two tabs: **Wi-Fi** (shown first) and **Internet** (see below).
2. Scan the QR code with the phone's camera and tap a camera under **Stream** (Camera 2, 3…). The camera page opens in the browser with that camera; tap **Start Camera …**. Allow the camera (and the microphone, for sound) when the phone asks.
3. Hold the phone sideways, on a stand, plugged into a charger, on the same Wi-Fi as the computer. The phone shows **● LIVE**, and the computer shows its picture, battery and how it arrives.

Every phone scans the same code and taps its own camera. Connect lists each camera with its phone — *Sending*, *Connected*, *Away* (dropped off, kept for its phone) or *Free* — and how fast it answers. Give the cameras names (Pulpit, Band…) in **Connect → Cameras**; the phones show them.

**Wi-Fi code (desktop app): no internet needed.** The phone opens Connect's page and the camera page straight from the computer (`https://` and the computer's address, port 8775), and the page, the connection and the picture all stay on the church Wi-Fi: no website, no connection service, no internet. If the internet drops, Wi-Fi cameras carry on. The phone must be on the same Wi-Fi as the computer (not a guest Wi-Fi, not mobile data). If the computer has more than one address, pick the one the phones can reach under **This computer's address** in Connect.

**The first time on each phone**, it warns that the connection isn't private: the computer made its own certificate (only websites on the internet can get one from an authority). On the church Wi-Fi that is expected.
- **Android** (Chrome): tap **Advanced → Proceed to …**.
- **iPhone** (Safari): tap **Show Details** → **visit this website** → **Visit Website**.

Chrome asks again after a week or so, and every phone asks again if the computer's address changes. The Wi-Fi page has no **Create shortcut**: next time, scan the Wi-Fi code again. The camera permission is kept for the secure address, so the phone doesn't ask for the camera again. Once a phone has used the Wi-Fi code, WorshipLink opens its Wi-Fi server at every start, so phones come back by themselves after a restart.

**Internet code** (Connect's Internet tab): for phones on mobile data or a guest Wi-Fi, and on the website. It needs your WorshipLink website, and the internet to introduce the phone to the computer.

**Phone can't open the Wi-Fi page?** Check it is on the same Wi-Fi. On Windows, click **Allow through Windows Firewall** in Connect (an administrator's OK, once), or set the Wi-Fi to **Private** in Windows Settings → Network & internet.

**How the picture arrives** (shown on each phone camera)

| Shown | What it means |
|---|---|
| **📶 Wi-Fi · no internet needed · 3 ms** | The Wi-Fi code: straight from the phone, the page and all, with no internet. The best. The number is the time there and back: a few ms on a good Wi-Fi. |
| **📶 Wi-Fi direct · 9 ms** | The Internet code, but the picture comes straight over the Wi-Fi: as fast. Only connecting needs the internet. |
| **🌐 Direct over the internet** | The phone isn't on the computer's network (mobile data, or another Wi-Fi). Put it on the same Wi-Fi. |
| **⚠ Through the internet · 130 ms** | Slow: the phone can't reach the computer over the Wi-Fi, so the picture goes round through a relay server overseas (100 ms or more there and back, and a smaller picture). A guest Wi-Fi, "client isolation" on the router or Windows Firewall blocks phones from reaching the computer: use the church's main Wi-Fi, click **Allow through Windows Firewall** (desktop app, Wi-Fi code), or ask whoever runs the network. The Wi-Fi code never goes round: a phone that can't reach the computer can't open it. |

**Settings for each camera** (on the computer; the phone follows straight away)

| Setting | What it does |
|---|---|
| **Type** | **Phone (QR)**, **Computer camera** (any camera of this computer — built-in, USB, an HDMI capture dongle for a camcorder, OBS Virtual Camera… — with a list to pick which), or **Off** (no phone can take it). Camera 1 can't be Off. Camera 1 takes the built-in camera; another computer camera takes one that no other camera uses — the ones in use are named in its list (*— Camera 1*). With none left it says *No other camera on this computer*: plug one in, or pick one in its list. |
| **Resolution** | 480p, 720p or 1080p. 720p is the safe choice on a busy Wi-Fi; 1080p needs a good signal. |
| **Frames a second** | 24, 30 or 60 fps. 30 suits most streams; 60 for fast movement, if the phone and Wi-Fi keep up. |
| **Back / Front camera** | Which camera of the phone (the phone's ⟲ button changes it too). |
| **Which microphone** | With **Sound** ticked: **Automatic** or one of the phone's microphones; for a computer camera, **Default microphone** or one of the computer's. See below. |
| **Mirror** | Flips the picture left to right. |
| **Sound** | Sends the camera's microphone, with echo and noise cancelling off (best for music). The sound goes to that camera's camera link, and to the Stream Screen when a speaker is chosen for it there (0.0.1); never to the Zoom/OBS window. Which microphone: see below. |

**On the stream:** click **Show on stream** on a camera (or choose it in **Set up streaming…**, or in **Activate screen ▾ → More settings → Camera** in Expert mode, which lists the five cameras). The Stream Screen and the Zoom/OBS window switch to it at once.

**In OBS, vMix or Streamlabs — set up once:** click **Copy camera link** on a camera and add it as a **Browser** source, 1920 × 1080, one source per camera; switch between them with scenes. Each shows its camera with the lower third on top (the live words; none while **Hide lower third** is on, or on **Clear**, **Black** and **Logo**), so no separate lower third source is needed.
- **For OBS on this computer** (desktop app): `http://localhost:8765/camlink#cam=2` — the fastest, no internet, no PIN. It keeps working after WorshipLink or the computer restarts, and after a New link and PIN: set it up once in OBS.
- **For OBS on another computer, on this network** (desktop app, 1.4.2): `http://192.168.1.20:8765/camlink#cam=2&id=…` — this computer's address on the church Wi-Fi or a cable to the same router: straight from the app, no internet. It contains the PIN: keep it private.
- **For OBS on another computer, anywhere:** the internet link. It contains the PIN too.

**Which microphone a camera sends** (with **Sound** ticked).
- **A phone:** **Automatic** sends the microphone the phone is using: one plugged into the phone (USB-C or Lightning, the receiver of a wireless clip-on mic such as Rode Wireless GO or DJI Mic, a wired headset) takes over by itself — plug it in before **Start** (or tap **Stop**, then **Start**). Or pick one of the phone's microphones: in the Cameras window (the list shows once the phone sends sound), or with the **🎤** button next to **Front / back** on the phone while it sends; each follows the other. Bluetooth earbuds take over too, but their microphone sounds like a phone call: avoid them for music.
- **A computer camera:** **Default microphone** (the one set as the computer's default in its sound settings) or one of the computer's microphones, for example a USB audio interface.
- The choice is remembered for each camera. If that microphone isn't plugged in next time, the automatic or default one is used, with a note saying so.

For one sound for every scene: tick **Sound** on one camera only, add its link once with **Control audio via OBS** ticked, and use **Add Existing** to put that same source in the other scenes (below the other camera, so it is covered but still heard).

**A phone gives out — plug in another.** When a phone drops off (Wi-Fi blip, screen locked, battery), the computer keeps its camera for it for 5 minutes, and that phone takes it back by itself when it returns. To replace it, scan Connect's code with another phone and tap that camera (Connect shows it as *Away*; on the phone it is marked **its phone dropped off · tap to take over**), then **Take over Camera …**. The camera keeps its name, settings, place on the stream and camera link, so OBS shows the new phone with nothing to change. (If the old phone comes back later, it is told its camera was taken and offered a free one.) **Disconnect** on the computer frees a camera straight away. **New link and PIN** (in Connect) disconnects every phone and makes the old QR code and internet links stop working (links for OBS on this computer carry on).

**Standby:** a phone camera not shown anywhere (not on the stream, no camera link open, Connect closed) stays connected but sends no picture, which saves its battery and the Wi-Fi. It is live again the moment it is needed. A camera on the computer is only switched on while something shows it: the stream, a camera link, or its card in Connect once you scroll to it.

**Create shortcut** (Internet code): on the phone's camera page, **Create shortcut** puts **WorshipLink Camera** on the home screen (Android: tap **Install**; iPhone: **Share → Add to Home Screen → Add**). Like the remote, it opens on the QR scanner, with **Reconnect to …** for the last computer: one tap, then **Start**. A phone that was sending a moment before (the app closed or reloaded) takes its camera back by itself. Connect's **Wi-Fi** code scanned in the app is used through the internet, with the same code (1.4.2): an app on the home screen can't open the computer's own Wi-Fi page — an iPhone refuses the computer's certificate there ("Visit Website" did nothing). The picture still goes straight over the Wi-Fi. With no internet, scan the Wi-Fi code with the phone's own Camera app instead.

**Stop the phone asking for the camera every time.** Android: when it asks, choose **Allow while visiting the site** (not "Allow this time"). iPhone in Safari: tap **aA** in the address bar → **Website Settings** → Camera → **Allow** (and Microphone, for Sound). An iPhone shortcut on the home screen asks each time it opens (an iPhone rule): tap **Allow**. The phone page shows the right tip until the camera is allowed.

**How many cameras?** Each phone at 720p uses about 2–4 Mbit/s of the Wi-Fi, 1080p about 4–8. Five phones at 720p suit a good Wi-Fi; on a weak or busy one use fewer cameras or 480p. Each open camera link adds a little work for the computer.

*Good to know:*
- Keep the phone's camera page open and on screen: phones stop the camera for a page that is in the background or behind a locked screen. The page keeps the screen awake while it sends.
- The phone's picture reaches the stream about a quarter of a second late (more when it goes through the internet). Sound from a camera's link arrives with its own picture.
- iPhone: use Safari.

### Lower third link for OBS, vMix or Streamlabs
If your streaming computer already shows the camera in **OBS**, **vMix** or **Streamlabs**, it can take the lower third straight from the presenter as a see-through layer: no window capture and no green screen. (The camera links above already have the lower third: with them you don't need this.)

1. On the presenter: **Connect → Stream → Lower third** → **Copy link** (0.0.1; until 1.4.3 in the Stream window). In the desktop app there are three:
   - **Lower third · OBS on this computer** (the Wi-Fi tab): `http://localhost:8765/lowerthird` — the fastest, no internet and no PIN. It keeps working after WorshipLink or the computer restarts, and after a New link and PIN: set it up once in OBS.
   - **Lower third · OBS on another computer** (the Wi-Fi tab; 1.4.2): `http://192.168.1.20:8765/lowerthird#id=…` — this computer's address on the church Wi-Fi or a cable to the same router: straight from the app, no internet.
   - **Lower third** on the **Internet** tab (and on the website): the internet link, for a streaming computer anywhere with internet. Copying it turns on the same connection Connect uses.
2. In OBS: **Sources → + → Browser**, paste the link as the **URL**, set **Width 1920** and **Height 1080**, and put it above the camera. In vMix: **Add Input → Web Browser**; in Streamlabs: **Browser Source**.
3. Present as usual. The layer shows the live lyrics and verses exactly like the Stream Screen and the Zoom/OBS window, in the same style, and is empty on **Clear**, **Black**, **Logo** and **Hide lower third**.

*Good to know:* the links for another computer contain Connect's PIN, so keep them private. **New link and PIN** in Connect changes it: then copy the lower third link again (the link for OBS on this computer carries on). When the presenter closes or reloads, the layer goes empty and reconnects by itself. The Stream dialog shows how many lower-third pages are connected.

### Notes during the message (computers only)

At the foot of the **Preview** there is a **Notes** bar. Click it (or drag its top edge up) to open a text box for typing notes while the preacher speaks, and for putting them on the screen. Drag the edge to make it bigger or smaller; drag it right down to fold it away. Phones and tablets don't have it.

- **Typing:** write freely. **B**, *I*, U and five text colours are the only formatting (Ctrl+B, Ctrl+I, Ctrl+U). On the screen the notes are always left-aligned and sized to fit: long notes shrink so nothing is cut off (1.0.0 fixed notes being cut off at the bottom). The smallest size holds about 2,000 words on one slide; split anything longer with a slide break. Pasted text comes in plain.
- **Slide break** (Ctrl+Enter) starts a new slide. **Insert verse** puts in the passage open in the Scripture tab, in italics with its reference.
- **Nothing shows until you press Show.** **Show this slide** (Ctrl+Shift+Enter) puts the slide the cursor is in on the screen. **Show selection** shows only the words you selected, large. After a change, press Show again to update the screen.
- The slide on the screen is marked with a red bar. The notes appear in the Live list, so ← → and the phone remote move between the slides.
- **Loop 10 s:** with it ticked, the notes on the screen move to the next slide every 10 seconds and start again after the last. ← → or **Pause loop** stops it.
- The name you give the notes is never shown on the screen.
- Notes go to the projector, TVs and the Stage Screen. The **live stream's lower third stays empty** while notes are on the screen.
- Notes are **kept on this computer**, one set for each schedule (they are not synced, so another computer doesn't see them). A renamed schedule keeps its notes.

---

## 14. Phone / tablet remote

Use a phone or tablet to pick songs and Bible verses and move through the slides on the computer that is presenting (desktop app or website). The phone doesn't need to sign in to Google.

**Turn it on (control computer)**
1. Click **Connect** in the top bar (1.4.2; before, the **Phone remote** button). Opening it turns it on.
2. A **QR code**, a link and a **4-digit PIN** appear.

**Connect a phone or tablet**
1. Scan the QR code with the camera (the PIN is included) and tap **Remote**. Or open the Remote's link (its **Copy link** in Connect) and type the PIN.
2. The phone shows how it is connected at the top right: **Wi-Fi** or **Internet**. The **Connect** button on the computer shows how many devices are connected, and Connect lists them under **Remote** (*iPhone (Wi-Fi)*, with how fast it answers).

**Over the Wi-Fi, without the internet (desktop app, 1.0.0)**
The desktop app answers phones straight over the church Wi-Fi: Connect shows **Wi-Fi** (chosen) and **Internet**. On the Wi-Fi, the remote opens from the computer itself — an address like `http://192.168.1.20:8765/remote` — and the phone then talks to the computer without the internet, so the remote carries on when the internet drops.
- The phone must be on the **same Wi-Fi** as the computer, not a guest Wi-Fi (guest networks stop devices seeing each other).
- The first time, Windows or macOS asks whether to let WorshipLink use the network: click **Allow**. **If a phone can't open the link on a Windows computer**, Windows is usually blocking it (a new Wi-Fi is often a *Public network* there, and Windows only allows the app on private networks): in Connect, click **Allow through Windows Firewall** (it asks for an administrator's OK once; it lets WorshipLink in on every network type and opens the remote's ports 8765–8770). Or set the church Wi-Fi to **Private** in Windows Settings → Network & internet → Wi-Fi → the network.
- If the router gives the computer a new address, the saved link stops working: scan the QR code again. To avoid it, whoever runs the church network can reserve one address for the computer.
- A phone off the Wi-Fi (mobile data) uses the **Internet** tab's link, while the internet is up.
- It opens in the phone's browser. The **WorshipLink Remote** app installed from the website (below) opens it too: scan Connect's Wi-Fi code with the app.
- On the **website**, nothing changes: the remote uses the internet link (a web page can't be reached over the Wi-Fi).

**If the connection drops** (Wi-Fi hiccup, phone asleep, the computer restarted): the phone reconnects by itself, usually within a second or two.
- The top line shows a grey **Reconnecting…**; it turns orange, with the reason, only if the drop lasts more than 5 seconds.
- A button pressed meanwhile is sent as soon as the link is back, if that is within 8 seconds; after that it is dropped, with the message *Not sent — press again*. So a slide never changes long after you pressed.
- Every press is confirmed by the computer and runs exactly once, even if the phone has to send it again. A button dims briefly if its confirmation is slow.

### The remote as an app on the phone
**Install it** (recommended for everyone who uses the remote often): open the remote on the phone and tap **Create shortcut** (under Connect).
- **Android (Chrome):** the phone asks *Install app*: tap **Install**. (The very first time, before the phone offers that, the button shows the steps in the browser's menu **⋮**.)
- **iPhone and iPad (Safari):** it shows the three taps: **Share** → **Add to Home Screen** → **Add**.

It gets its own **Remote** icon, opens full screen, keeps working when the website is updated, and opens even with a weak connection. A remote added to an **iPhone** before 1.0.0 keeps the old name and icon it was added with (iPhones never update them): delete it from the Home Screen and add it again. Android updates the name by itself after a while (or remove and install it again).

Opened from its icon it starts on **Connect to WorshipLink**, the QR scanner, with **Reconnect to …** to go back to the computer it used last (over the internet) with one tap. Or point it at Connect's QR code on the computer — on the **Wi-Fi** tab (this phone on the same Wi-Fi as the computer: the computer's own Wi-Fi remote opens, no internet needed) or the **Internet** tab (connects over the internet). Or copy the Remote's link on the computer (**Connect → Remote → Copy link**), paste it and tap **Connect**. The same app works over the Wi-Fi or the internet. Pulling the page down to reload it keeps the computer; **⇄** at the top goes back to the scanner.

### On a tablet
A **tablet** (an iPad, an Android tablet — any screen at least about 600 × 600) shows the **computer's layout, in the same proportions**:
- **Schedule** on the left (sections and items; tap one to see its slides).
- **Preview** in the middle: the chosen item's slides. Tap a slide to show it, or **Go live**; **Add to schedule** for a song or passage that isn't in the schedule yet. When the computer moves on to the next item, the preview follows.
- **Live** on the right: the slide on the screen now, on **black** (the background pictures stay on the computer, so the tablet uses very little data), **‹ Prev / Next ›**, **Clear / Logo / Black / Background**, the item's slides (tap one to jump to it) and **Up next**.
- **The drawer**, under the schedule and preview, with three tabs: **Songs** (search; tap a song to see it in the preview, **+** adds it to the schedule), **Scripture** (translation, a second one beside it or **Tithes**, reference or words, books, chapters, verses and the computer's **History**; tap a verse, then another for a range — the passage shows in the preview; double-tap a verse to show it at once; **Auto show** beside **Find** sends a typed reference live straight away, and **Compress** beside it switches the computer's Compress, section 9) and **Function** (the message and the countdown).
- The drawer starts **folded**, showing only its tabs. Tap a tab to open it (about a third of the screen); tap it again, or **▾ Fold**, to fold it. **Drag its top edge** to make it bigger or smaller — the tablet remembers the size; dragged right down, it folds. With a message or countdown running, the **Function** tab shows it (*MSG · 4:59*) even when folded.
- Held **upright**, the live slide and its buttons go across the top, with the schedule and preview below.

A **phone** keeps the layout below.

**On the phone**

| Tab | What you can do |
|---|---|
| **Live** (top card, always visible) | See the current slide, **‹ Prev / Next ›**, **Clear / Logo / Black / Background** |
| **Live** tab | Tap any slide of the current item to jump to it |
| **Schedule** | Open an item → **Go live**, or tap a slide |
| **Songs** | Search by title or lyrics → open → **Go live** / tap a slide / **+ Schedule** |
| **Bible** | Choose the translation, type a reference (`John 3:16-18`, `John 4` for a chapter) or words and press **Go**; tap a verse, tap another to make a range → **Show** / **+ Schedule**. The translation and search stay at the top while the verses scroll (1.0.0: no Book / Chapter lists any more). **Auto show** (the lightning-bolt button beside the search, red when on): a reference you type goes live as soon as you press Go — words never do. Remembered on the phone. **Compress** (the next button, four corners pointing in): a passage on one slide — it switches the computer's Compress (section 9). Tapping either says what it did. |

**Good to know**
- With the **Internet** link (and always on the website), the phone needs internet (Wi-Fi or mobile data) for the first connection. After that it talks to the control computer directly, which is fastest on the same Wi-Fi. The desktop app's **Wi-Fi** link needs no internet at all.
- The phone's screen stays on while the remote is open, and it reconnects automatically if the connection drops or the computer reloads.
- **New link and PIN** (in Connect) disconnects every phone, tablet, TV and phone camera and makes a fresh code; links used on this computer itself (OBS here) carry on. Use it if the code was shared too widely. **Turn off** lets the phones and screens go.
- Only one window of the app per computer can run the remote at a time.

---

## 15. Keyboard shortcuts

Shortcuts work in the control window and the Main Screen window. The arrows, Space and Page Up / Page Down also come from presentation clickers. 1.1.0: the church's layout — song sections on the left hand, verses on the home row.

| Key | Action |
|---|---|
| → ↓ Space Page Down | Next slide (continues into the next schedule item) |
| ← ↑ Page Up | Previous slide |
| Home / End | First / last slide of the live item |
| **A** | Verse 1 of the song that is live (no song live: the song in Preview goes live there; the same for every section key) |
| **S** | Verse 2 |
| **D** | Verse 3 |
| **F** | Verse 4 |
| **G** | Verse 5 |
| **H** | Verse 6 |
| **C** | Chorus 1 |
| **X** | Chorus 2 |
| **Z** | Chorus 3 |
| **P** | Pre-Chorus 1 |
| **[** | Pre-Chorus 2 |
| **B** | Bridge 1 |
| **N** | Bridge 2 |
| **M** | Bridge 3 |
| **I** | Intro |
| **O** | Outro |
| **E** | Ending |
| **L** | Show the logo |
| **Q** | Clear text, keep the background |
| **W** | Another background (like the Background button) |
| **.** (full stop) | Black screen (press again to return) |
| Esc | Leave *Fullscreen here*, close a window or the **Activate screen** panel |
| Shift+Enter (in the reference box) | Send the typed passage live (with **Auto show** on, plain Enter does) |

- A section that comes more than once (a chorus after each verse) goes to the next one after the slide on the screen; a song without that section says so (*This song has no Bridge*).
- **Make sure the cursor is not in a box** (the search, a text box…): there, the keys type letters.
- **Settings → Keyboard shortcuts → Enable the letter keys** turns the letter keys off on that computer when unticked (on by default). The same list is shown there, one key per row (1.4.2). The arrows, Space and Page Up / Page Down always work.

---

## 16. Settings and slide style

Open with **Settings**, at the right of the top bar (⚙ on a smaller screen): **WorshipLink Settings**, its parts one under another in this order (1.4.2).
- **Theme:** **Dark**, **Grey**, **Red**, **Blue** or **Light** — click one and the app changes at once. Remembered on this device only, so each computer, tablet and phone can have its own; on the phone / tablet remote the half-moon button at the top steps through the five. Only the app changes: the slides on the projector, TV and live stream look the same in every colour, and the Notes box stays dark so the notes look as they will on the screen.
- **Keyboard shortcuts:** **Enable the letter keys** on this device, and the list of keys, one per row (section 15).
- **Library:** the Google account, what is on this device and when it last synced; **Sync now**, **Import a library folder…** (section 5), **Sign out** / **Sign in with Google**. In the desktop app: the Google client it uses (normally *from the website*), and **Mode: Online** with **Switch to Offline…** (section 6).
- **Slide style:** background colour, background image, darkening, text colour, font, maximum text size, lyric alignment, **lyrics position** (middle or top of the screen), fade time, maximum lyric lines per slide, maximum characters per scripture slide, text shadow, CAPITALS, the scripture reference above Bible verses, the **song credits** on a song's first slide — off unless you turn it on (turn it on if your CCLI licence needs the credits on screen; 1.4.3: the title, the writers, the copyright, the CCLI song number and the church's licence number from Church info) — and verse numbers.
- **Bible:** the translations in a table — **Use**, **Abbreviation**, **Description**, **Language** and **Remove** — and **Add a Bible (XML)…** (section 9).
- **Church info:** the church name, the **CCLI licence number** (1.4.3: shown with the song credits and at the top of the CCLI report; shared, like the name), and the **Church logo**: shown at the top left of the app and by the **Logo** button. No logo comes with the app: choose the church's logo file here once (every device gets it). **Remove** takes it away again; without a logo, the top left shows the WorshipLink mark and the **Logo** button shows the church name.
- **Tithes:** **Account name**, **Account details** (number), **Code** and **Reference** — what the Tithes slide shows (section 9).
- **Data:** permanent-storage status, **Download backup**, **Restore backup…** (restoring puts the backup's songs into the library).

The church name, logo, CCLI licence number, slide style, the Bible table's ticks and languages, and the tithes details are **shared**: they are saved in the library (`settings.json`), so every device looks the same. They can only be changed while online and signed in — offline they are greyed out with a note. The theme, the letter-keys switch, the screens chosen in Activate screen (with their slide shapes and the Stream Screen's sound) and panel sizes are per device.

**Mode on this computer** (0.0.1), the first line: **Standard** or **Expert**. Standard leaves out Keyboard shortcuts, Slide style, Bible, Tithes and Data here, and in Settings → Library the Google setup form and Switch to Offline (Set up syncing stays); outside Settings, Fullscreen here, Share screen, Desktop app, Export all, CCLI report, the schedule's Export and Import, and the panel's More settings. A new computer starts in Standard, one that used WorshipLink before in Expert; switching changes nothing else. The **Expert** tag beside the version opens this setting. A computer set up by someone else can be started in a mode with the environment variable `CP_UI_MODE=standard` or `expert` (desktop app, first start only).

**Not in Settings:** the screens for the Main Screen, the Stage Screen and the Stream Screen, their **Slide shape**, and the livestream's settings (background, camera, sound, lower third: **More settings**, Expert mode) are in **Activate screen ▾** (section 13; 1.4.2–1.4.3: the Main Screen and Stage panels and the Stream window). The cameras and the lower third links for OBS are in **Connect** (0.0.1).

---

## 17. Offline use, backups and computer requirements

- **Offline:** every device keeps a saved copy of the whole library, videos included. Without internet it opens and presents normally (read-only). **With the desktop app, everything but the sync works over the church Wi-Fi with no internet** (1.4.2): everything in Connect (the phone remote, TVs and stage screens, phone cameras), and the camera links and lower third for OBS on this computer or another computer on the network — use Connect's **Wi-Fi** tab. Only the sync with Google Drive, the website, and devices on another network (mobile data, a guest Wi-Fi) need the internet. To *change* the library on a desktop computer without internet, use **Offline mode** (section 6); its changes stay on that computer and are wiped when it switches back to Online.
- **Permanent storage (website):** Settings → Data shows *✓ Stored permanently* when the browser has agreed not to clear the app's data. Installing the website as an app makes this reliable. The desktop app always keeps its data. With the **library folder on this computer** (section 6), clearing the browser's data no longer means downloading the library again.
- **Backups:** once a week WorshipLink copies the library to **WorshipLink Restore** in Google Drive and, on each desktop computer, to **Documents ▸ WorshipLink Restore**; **Settings → Library → Weekly backup** restores either (type *restore*). A progress card shows how far a restore is; it can't be stopped halfway, and if it stops (no internet) nothing is lost — click **Restore again** on the card. **Back up now** shows a card too, with **Cancel** (the last complete backup is kept). Google Drive also keeps deleted files in the Bin for 30 days. For a copy of your own, download the **WorshipLink** folder from drive.google.com now and then, and use **Export all** (songs) or **Settings → Download backup** (songs, schedule and settings).
- **Computer requirements:** desktop app — Windows 10 or 11 (64-bit), macOS 13 Ventura or later, or a current 64-bit Linux; website — Chrome or Edge on Windows or Mac. For the live stream: a USB webcam, an HDMI capture device or phones (section 13, *Cameras*). **4 GB RAM** is the minimum and **8 GB** is comfortable; with OBS on the same computer, 8 GB is the minimum. Measured with a church's full library (desktop app, everything included): about **0.4 GB** with the Main Screen showing songs and verses, about **0.6 GB** with a 1080p moving background, up to about **0.7 GB** with a video slide or the Zoom/OBS window with a camera. Five phone cameras add about **0.1 GB**. It stays the same over a long service. A 4K moving background or video needs noticeably more than 1080p. The **Stage Screen** adds only about **10 MB** (measured): it shows still pictures and never plays a video.
- **Copyright:** song lyrics are copyrighted (except old hymns), and projecting them needs a licence such as CCLI's Church Copyright License. CCLI asks that every song shown carries its credits — the title, the writers and the copyright notice — and the church's CCLI licence number. WorshipLink can show the title, artist and CCLI song number on a song's first slide (Settings → *song title and artist on a song's first slide*); it doesn't yet add the copyright notice or the church's licence number, so show those another way (for example a slide of their own) until it does. ESV, HCSB, MSG, NIV, NKJV, NLT and RSV are copyrighted Bible translations: showing verses in services is allowed under each publisher's terms (the app shows the translation's abbreviation on every verse slide); KJV (outside the UK), YLT and ADB are public domain. **Keep the library inside the church:** song files, Bible files and background pictures are not to be passed on to other churches or published. The third-party software in the app and its licences are listed in `vendor/LICENSES.txt`.
- **Many devices:** each device checks Google Drive about once a minute (the open schedule about every 15 seconds, a single small request), spread out so they don't all ask at once, and downloads only what changed. Twenty devices are well within Google's free limits.
- **Storage:** videos take room on every device (and in the church's Google Drive, 15 GB free per account). Delete presentations you no longer need — their videos go with them.

---

## 18. Troubleshooting

| Problem | Fix |
|---|---|
| **Switch to Online says "Still in Offline mode"** (desktop app) | Switching back to Online needs the internet (and, with Google Drive, the Google sign-in), because the library is loaded from online again. Check the internet and try again; nothing was wiped meanwhile. |
| **"No WorshipLink website answers at …"** (Set up syncing → Cloudflare) | Check the website name and that Cloudflare finished the upload. |
| **"The website is there, but its library database isn't linked yet"** | The D1 database `worshiplink`, linked as `LIBRARY`, then the website uploaded again (section 3, *The library on Cloudflare*, steps 2 and 3). |
| **"This device needs the church password again"** | It was removed in Settings → Library, or the password changed: click **Read-only · Enter password** at the top. |
| **"… is 25 MB: on Cloudflare a video can be up to 20 MB"** | Make the video smaller (shorter, or saved at 720p, for example with HandBrake) and add it again. |
| **"The video “…” in the presentation “…” isn't in the library on Cloudflare"** | It was over 20 MB, so it was left out when the library was copied into Cloudflare, and no device can play it (a computer that joined or moved to Cloudflare loses its copy too). Make it smaller (for example HandBrake: the preset *Fast 720p30*, then *Avg Bitrate* 2000 kbps on the Video tab: about 16 MB a minute), then open the presentation and use **Change video…** on the slide. Copying the library in again won't help: it is left out again. |
| **The Delete button stays grey** | Type the word **Delete** in the box first (capitals don't matter). |
| **The top left shows WorshipLink instead of the church logo** | Pick the logo once in **Settings → Church info** (since 1.0.0 no logo comes with the app). |
| **"The Google client ID is not set yet"** (website) | Fill in `googleClientId` in `js/config.js` and upload the website (section 2). |
| **"Google isn't set up for the desktop app yet"** | Fill in the two desktop values in the website's `js/config.js` and upload, then click **Sign in** again; or paste them in **Settings → Library** on that computer (section 4). |
| **Google says `redirect_uri_mismatch` or `origin_mismatch`** | The website's address isn't (exactly) in the web client's *Authorized JavaScript origins* / *Authorized redirect URIs* (section 2, step 6). Fix it and try again after a few minutes. |
| **Google says *Access blocked* or that the app is being tested** | The Google project is still in *Testing* and this account isn't a test user: **Publish app** (section 2, step 5) or add the account under **Test users**. |
| **The desktop app asks to sign in again every week** | The Google project is still in *Testing*: **Publish app** (section 2, step 5), then sign in once more. |
| **The gold "Sign in to Google" button comes back on the website** | Normal: a website's Google sign-in lasts about an hour. Click it to sign in again. Presenting carries on meanwhile. |
| **A computer with WorshipLink was lost or stolen** | Take WorshipLink's access away everywhere in the church's Google account (**Security → Your connections to third-party apps & services → WorshipLink → Delete all connections**), then sign in again on the computers you still use. Change the Google password if it was saved on that computer. |
| **Everything is greyed out / "Read-only"** | The device is offline or signed out (top button). Connect to the internet or sign in. Presenting still works. |
| **A song added on another computer doesn't appear** | Wait a minute or click the library button at the top (**Cloudflare** or **Google Drive**). Check in **Settings → Library** that both devices use the same website name, or the same Google account. |
| **Files put into the Drive folder by hand don't appear** | The app can only see files it created itself. Add them with **Import** / **Add a Bible** / **Add pictures or videos** in the app. |
| **"You signed in as …, but this device's library came from …"** | Someone signed in with a different Google account. **Cancel** keeps the church library (and signs out); **OK** switches the device to the other account's library. |
| **Importing the library folder stopped half-way** | Do the same import again (section 5): what is already in the library isn't doubled. |
| **Two translations: a translation isn't in the second list, or it says "n/a"** | Only translations that number every verse can be paired; MSG can't (section 9). With MSG first, only *Tithes* is offered. |
| **Tithes: "First type the tithes details"** | Fill in Settings → **Tithes** (needs the internet and the sign-in, like the rest of the slide style). |
| **The Stage Screen opens on the wrong screen** | **Activate screen ▾** → **Assign screen**: set the wrong screen to **Not used** and the stage monitor's list to **Stage Screen** (**Identify** shows which is which). |
| **Background: "only one background" or nothing changes** | Add more backgrounds in the Backgrounds tab. Offline or signed out, the background can't be changed (it is shared). |
| **Windows: "Windows protected your PC"** | Click **More info → Run anyway** (section 4). |
| **Mac: "WorshipLink" can't be opened / "Not Opened" / "is damaged"** | System Settings → Privacy & Security → **Open Anyway**; or the `xattr` command in section 4. |
| **Linux: the menu still opens the old WorshipLink** | A menu entry made by `add-to-menu.sh` before 1.1.0 comes first: `rm ~/.local/share/applications/worshiplink.desktop` (section 4). |
| **The Main Screen doesn't open** (website) | Allow pop-ups: click the pop-up icon at the right of the address bar → *Always allow*. |
| **The Main Screen opens on the wrong screen** | **Activate screen ▾** → **Assign screen**: set the wrong screen to **Not used** and the projector's list to **Main Screen** (**Identify** shows which is which). |
| **Black bars around the slides on the projector** | The projector is not 16:9. **Activate screen ▾** → Main Screen → **Slide shape** → **Match screen** (or the projector's own shape, for example **4:3**). |
| **The Main Screen won't go fullscreen** (website) | Click once on the Main Screen window (*Click here to fill this screen*). Browsers only allow fullscreen after a click inside that window. In the desktop app, double-click it. |
| **Choosing a screen does nothing / the address starts with `file:///`** | `index.html` was opened as a file. Use the website address or the desktop app instead. |
| **The site still shows the old version after an upload** | Devices keep a saved copy of the app for offline use. When you open the page, the new version downloads in the background and the page switches to it by itself after a few seconds. If something is on the screen at that moment, it waits and says *A new version of the app was installed* — reload when convenient. |
| **`…/remote.html` or `…/tv.html` doesn't open, but `…/remote` does** | Fixed in 1.0.0 (fifth round): reload the page once on that device so it takes the new version. Both forms of each address work. |
| **TV: "Connect is turned off on the computer"** | On the computer: click **Connect**. The screen connects by itself then. |
| **TV: "This code is out of date"** | The computer made a new link and PIN (Connect → New link and PIN): scan Connect's code again. |
| **Smart TV: the short address doesn't open** | The TV must be on the same Wi-Fi as the computer (not a guest Wi-Fi), with WorshipLink open and Connect on. On Windows, click **Allow through Windows Firewall** in Connect. If the router gave the computer a new address, type the new one shown under Main Screen (Wi-Fi tab). |
| **TV page says "This browser can't connect through the internet"** | The TV's browser is too old for the internet link (WebRTC). On the church Wi-Fi, use the desktop app's short address (no WebRTC needed), or a TV stick with a browser. |
| **Phone says "Control computer not found"** | The remote must be turned on (📱 button) and the control window open. Check that both devices have internet. |
| **The Wi-Fi link doesn't open on the phone (desktop app)** | The phone must be on the same Wi-Fi as the computer (not a guest Wi-Fi, not mobile data). On Windows, click **Allow through Windows Firewall** in Connect (an administrator's OK), or set the Wi-Fi to **Private** in Windows Settings → Network & internet. Check the address in the link: it should be the computer's Wi-Fi or Ethernet address (usually 192.168.… or 10.…). If it isn't — for example `192.168.56.1`, a VirtualBox network — choose the right one under **This computer's address** in Connect (each address shows its network adapter's name). |
| **Phone says "Wrong PIN"** | Type the 4-digit PIN shown on the control computer, or scan the QR code again. |
| **"The remote is already running in another window"** | Close other windows or tabs of the app on that computer, then click **Restart** in Connect (Internet tab). |
| **Stream: "The camera is in use by another program"** | Another program (OBS, Zoom, Teams) has the camera. Close it there, or choose **Green screen** and let that program show the camera. |
| **Stream: "The camera is blocked"** | Allow the camera: the camera icon in the browser's address bar, or the computer's privacy settings (Windows: Settings → Privacy & security → Camera, *Let desktop apps access your camera*; Mac: System Settings → Privacy & Security → Camera → WorshipLink). |
| **A computer camera says "No other camera on this computer"** | Every camera of this computer is used by another camera here (Camera 1 takes the built-in one). Plug in another camera (USB, a capture dongle), or pick one in its list in **Connect → Cameras** — two cameras can show the same one. |
| **The Zoom/OBS window freezes in OBS** | Don't minimise it. In Chrome or Edge, keep it uncovered (for example full screen on a spare screen), or use the desktop app. |
| **The Stream Screen (a kids room TV) has no sound** | Tick **Sound** for its camera in **Connect → Cameras**, and choose that TV's speaker under **Activate screen ▾ → Stream Screen → Sound**. |
| **A phone camera is slow, or shows "⚠ Through the internet"** | The phone can't reach the computer over the Wi-Fi, so the picture goes round through a relay server. Put the phone on the same Wi-Fi as the computer — not a guest Wi-Fi, not mobile data — and, in the desktop app, use Connect's **Wi-Fi** code. A router with *client isolation* blocks it too: ask whoever runs the network. On Windows, Connect → **Allow through Windows Firewall**. On a busy Wi-Fi, set the camera to 720p or 480p. |
| **A phone or tablet says "Your connection is not private"** (Wi-Fi code) | Normal the first time on each phone: the computer made its own certificate. Android: **Advanced → Proceed**. iPhone: **Show Details → visit this website → Visit Website**. If the page doesn't open at all: the phone must be on the computer's Wi-Fi (not guest, not mobile data); on Windows, Connect → **Allow through Windows Firewall**. |
| **A camera link in OBS stays black** | No phone is on that camera, or its phone dropped off: scan Connect's code with a phone and tap that camera (**Take over** if the old phone is gone). After a **New link and PIN**, an internet camera link stops working: copy it again, or use **For OBS on this computer**, which carries on. |
| **The phone asks for the camera every time** | Android: choose **Allow while visiting the site**. iPhone in Safari: **aA** → **Website Settings** → Camera → **Allow**. A shortcut on an iPhone's home screen asks each time it opens (an iPhone rule): tap **Allow**. |
| **The schedule says "Read-only"** | The device is offline or signed out (top button). It can be changed again when it's back online and signed in. |
| **The schedule changed by itself** | Another computer has the same schedule open and changed it — schedules sync. Use **New** for a separate schedule. |
| **A video plays without sound** (website) | Click once anywhere in the Main Screen window: the sound comes on. Browsers want one click in a window before it plays sound. Also check **Sound** on the video's slide in its presentation, and the sound button under Live. |
| **"This video can't be played here"** | Convert it to MP4 (H.264), for example with HandBrake (free), and choose it again. |
| **A video shows only a still picture** | On a TV this is normal (see section 11). On a computer, the video is still downloading — see the progress at the bottom; the computer needs to be online once. |
| **A moving background shows only a still picture** | It is still downloading on that computer (progress at the bottom; it needs to be online once). On TVs a still picture is normal. |
| **A moving background stutters** | Use a smaller file: 1080p (not 4K), a few minutes at most. Older computers play H.264 MP4 most smoothly. |
| **OBS lower third says "The PIN in this link has changed"** | The remote's PIN was renewed. On the presenter: **Connect → Stream → Lower third → Copy link**, and paste the new link in the browser source. With OBS on the presenter's own computer, use **Lower third · OBS on this computer** instead: it has no PIN, so this never happens. |
| **OBS lower third stays empty** | Check that the presenter is open (for the internet link, with the remote on: the Stream dialog shows *lower-third page connected*), and that the browser source is 1920×1080. |
| **Settings → Data says the browser needs your OK for the library folder** | Click **Allow**. In Chrome's question, choose **Allow on every visit** so it stops asking. |
| **"Could not write to the library folder on this computer"** | Check the folder still exists and isn't read-only. On a Mac: System Settings → Privacy & Security → Files and Folders → allow WorshipLink to use Documents. The app keeps working from its own copy meanwhile. |
| **The library downloads again after the browser's data was cleared** | Choose **Use the library folder on this computer…** in the empty library (or Settings → Data → Choose the folder…) before signing in, and pick the same folder as before. |
| **The remote shows "Reconnecting…" often** | Usually weak Wi-Fi on the phone or the computer: move closer to the router, or let the phone use mobile data. Phone and computer don't have to be on the same network. If it stays orange, check that the computer is online and Connect is on (**Connect** shows *Ready*). |
| **The installed remote opens on the QR scanner** | That is how it starts: tap **Reconnect to …** for the last computer, or scan the code on the computer. No **Reconnect** button: the phone hasn't connected over the internet yet, or its saved data was cleared — scan the QR code or paste the link again (**Connect → Remote → Copy link** on the computer). |
| **A Bible doesn't load ("Bible file problem")** | The file must be XML in Zefania, OSIS, OpenSong or Beblia format, saved as UTF-8. Remove it and add a corrected file. |

---

*Bundled open-source components: PeerJS (MIT) for the phone remote connection, qrcode-generator by Kazuhiko Arase (MIT), and jsQR (Apache 2.0) for scanning the pairing QR code. See `vendor/LICENSES.txt`. The desktop apps are built with Electron (MIT).*
