# Third-party work

[LICENSE.md](LICENSE.md) covers the work made for Press Pause. The items below belong to other people and keep their own licenses.

## Fonts

- **Departure Mono**, copyright 2022–2024 Helena Zhang. SIL Open Font License 1.1, in [assets/fonts/DepartureMono-LICENSE.txt](assets/fonts/DepartureMono-LICENSE.txt). The font files are in this repo. The website has it too.
- **Fusion Pixel**, 12px proportional, version 2026.02.27, copyright 2022 TakWolf with Reserved Font Name "Fusion Pixel". SIL Open Font License 1.1, in [assets/fonts/fusion-pixel/OFL.txt](assets/fonts/fusion-pixel/OFL.txt). The font file is in this repo, unchanged. It is built from Ark Pixel, Cubic 11 and Galmuri, whose licenses are in the same folder.
- **Slant Pixel 12** is Fusion Pixel with its letters redrawn at a slant, for *slanted* words. `scripts/slanted-font.py` made it from the file above, and the same license covers it, in [assets/fonts/slant-pixel/OFL.txt](assets/fonts/slant-pixel/OFL.txt).
- **IBM Plex Mono**, copyright 2017 IBM Corp. with Reserved Font Name "Plex". [SIL Open Font License 1.1](https://github.com/IBM/plex/blob/master/LICENSE.txt). It is installed as a package and included in the built app. The website has two of its files, with the license beside them.

## Pixel emoji

- **GNU Unifont** 15.1.01, by Roman Czyborra, Paul Hardy and other contributors. Used under the SIL Open Font License 1.1, in [assets/pixel-emoji/OFL.txt](assets/pixel-emoji/OFL.txt). `assets/pixel-emoji/emoji.json` has the shapes of its emoji, unchanged and in another file format. The app draws them in the color of the theme.

## Sounds

- **RPG Audio, Casino Audio and Impact Sounds**, by [Kenney](https://kenney.nl). [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), so no credit is required. The files in `assets/sounds` named `lift`, `slide`, `drop`, `turn`, `open`, `shut` and `file` are cut from its recordings of cloth, cards, wood, leather and a book, made softer and brought to one loudness. They came through the npm package `game-sound-effects` 0.2.6. `tick` and `toss` were made for Press Pause, and `unlatch`, `latch`, `unlatchPlain` and `latchPlain` are the owner's own recordings of a case.
- **00 Taking VHS out of case** and **23 Inserting VHS in case**, by gear_clinkz on Freesound, sounds [613336](https://freesound.org/people/gear_clinkz/sounds/613336/) and [613345](https://freesound.org/people/gear_clinkz/sounds/613345/). [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), so no credit is required. `unlatchDeep` and `latchDeep` in `assets/sounds` are cut from them, made deeper and softer. They came through the dataset `benjamin-paine/freesound-laion-640k` on Hugging Face.

## Code inside the app

- **jpeg-js** 0.4.4, copyright 2014 Eugene Ware. BSD 3-Clause License. It reads the colors of a small copy of a cover. Its decoder is from the notmasteryet/jpgjs project, copyright 2011 notmasteryet, Apache License 2.0. It is installed as a package and included in the built app.

- **pdf.js** 6.5.438, copyright Mozilla Foundation. Apache License 2.0. It shows PDFs in the browser and the Windows app, unchanged. With it come OpenJPEG (BSD 2-Clause), the JBIG2 decoder of PDFium (BSD 3-Clause) and qcms (MIT), which read scanned pages and colors. Their licenses are in the package `pdfjs-dist`, in its folder `wasm`. None of it is in the iPhone app.

- **kokoro-coreml**, by Matt Mireles, from [mattmireles/kokoro-coreml](https://github.com/mattmireles/kokoro-coreml). Apache License 2.0. Only the part that runs Kokoro is in the app, and `pods/KokoroVoice.podspec` says what was changed.

- **PhononCore** 0.10.2, by Gradium, from [xn-ptts](https://github.com/gradium-ai/xn-ptts). MIT License or Apache License 2.0. It runs the Phonon voice. What it is made of is in [scripts/licenses/phonon-core.json](scripts/licenses/phonon-core.json), with every license, and in the app under Credits. All of it is under licenses such as MIT and Apache 2.0, and nothing in it is GPL.

- **Pokka** 1.2.0, by bgub, from [bgub/pokka](https://github.com/bgub/pokka). Apache License 2.0. The folder `pokka` builds it. What it is made of is in [scripts/licenses/pokka.json](scripts/licenses/pokka.json), with every license, and in the app under Credits. All of it is under licenses such as MIT and Apache 2.0, and nothing in it is GPL.

- **ptts** 0.10.2 and **xn** 0.2.16, by Gradium, from the same place and under the same licenses. They run the Phonon voice in the Windows app.

- **whisper.cpp**, copyright 2023-2024 The ggml authors. MIT License. It types up speech in the Windows app, through **whisper-rs** 0.16, by Tazz4843 and others, which is in the public domain under the Unlicense.

- **FluidAudio**, copyright FluidInference, from [FluidInference/FluidAudio](https://github.com/FluidInference/FluidAudio). Apache License 2.0. Only its part for Pocket TTS is in the app, and `pods/PocketVoice.podspec` says what was changed.

## Voices in Listen

These come with the app, in `assets/voices`. `scripts/voice-data.py` made them.

- **CMU Pronouncing Dictionary**, copyright 1993-2015 Carnegie Mellon University, says how English words sound. Its license, in the BSD style, is in [assets/voices/CMUDICT-LICENSE.txt](assets/voices/CMUDICT-LICENSE.txt). The first way to say each word is kept.
- **g2p_en**, by Kyubyong Park and Jongseok Park. Apache License 2.0. Its small network guesses how names sound. Its numbers are stored in fewer bits.
- **The speakers' styles** of Kokoro, stored in fewer bits. The same license as the voice below.
- **Samples of each voice**, in `assets/voices/samples`, which the voices below read from made-up words. How British words sound is worked out from the American list by the app's own rules.

**Reaper** and **Narrator**, in `assets/voices/pokka`, are the owner's own voices, with a license of their own [beside them](assets/voices/pokka/LICENSE.md).

The player can download these from Hugging Face or GitHub. They are not in this repo or in the app.

- **Kokoro-82M** 1.0, by hexgrad, converted to Core ML by Matt Mireles. Apache License 2.0.
- **Phonon 31M** for English, by Gradium, with eight of its speakers. Apache License 2.0. Its larger sizes are not for commercial use, so they are not used.
- **Pokka Mini**, by bgub. Apache License 2.0. Its speakers Clara, Arthur, Dean and June are from the CSTR VCTK Corpus (Christophe Veaux, Junichi Yamagishi, Kirsten MacDonald, University of Edinburgh), Oliver from Hi-Fi TTS (Evelina Bakhturina et al.) and Walter from LibriSpeech (Vassil Panayotov et al., enhanced by Kyutai), all [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Stuart and Grace are CC0. The names are ours. Its list of English words comes from Misaki, which says Apache 2.0, but where Misaki has them from isn't clear. That has to be settled before the app is sold.
- **Pocket TTS**, by Kyutai, converted to Core ML by FluidInference. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its voices Vera, Charles, Paul and Eve are from the CSTR VCTK Corpus of the University of Edinburgh, CC BY 4.0. Caro, Peter and Bill are CC0. Its voices Cosette and Jean are not for commercial use, so they are never fetched.

The Windows app can download these two from Hugging Face to type up speech.

- **Whisper** base.en, copyright 2022 OpenAI, made smaller by the makers of whisper.cpp. MIT License.
- **Silero VAD** 6.2, copyright 2020-present Silero Team. MIT License. It hears where someone talks.

The Apache License 2.0 is in [assets/voices/APACHE-2.0.txt](assets/voices/APACHE-2.0.txt).

## Theme colors

Ten themes use colors from these projects, some of them adjusted. The projects did not make or approve Press Pause. All use the MIT License below.

- One Dark Pro: Copyright (c) 2013-2022 Binaryify
- Dracula: Copyright (c) 2023 Dracula Theme
- SynthWave ’84: Copyright (c) 2019 Robb Owen
- Catppuccin: Copyright (c) 2021 Catppuccin
- Tokyo Night: Copyright (c) 2018-present Enkia
- Gruvbox: by morhetz. Its [readme](https://github.com/morhetz/gruvbox) says MIT/X11 and has no copyright line
- Nord: Copyright (c) 2016-present Sven Greb
- Monokai, from Visual Studio Code: Copyright (c) 2015 - present Microsoft Corporation
- Rosé Pine: Copyright (c) 2023 Rosé Pine
- Solarized: Copyright (c) 2011 Ethan Schoonover

### MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Packages

The npm packages in `package-lock.json` and `server/package-lock.json` are downloaded when you install, and each has its own license. The built app includes some of them. More, Credits in the app lists those with their license texts. `scripts/credits.py` makes that list, so run it after adding a package.
