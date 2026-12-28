# Voice Test

A small app of its own that times voices for Listen on a real iPhone: how long until the first sound, how
much work a second of speech takes, memory, heat, energy and gaps, also with the phone locked. It has
nothing to do with the journal and has its own app ID. It isn't for the App Store.

- `text.txt` is the made-up story. `make-lines.mjs` turns it into Kokoro's numbers with the app's own code.
- `prepare.sh` gets the libraries, each at an exact version, and makes the Xcode project with XcodeGen.
- The label `voice-test` on a pull request builds the IPA on GitHub and tries every voice on a simulator.
  Times from the simulator mean nothing.
- Kokoro through Core ML runs without its quickest part here. That part needs the graphics chip, which iOS
  doesn't give to an app while the phone is locked.
- Pocket comes from FluidAudio. Its usual way needs the graphics chip too, so the test uses the files that
  run on the processor or the Neural Engine.

The results are text to copy. The recordings show skipped or invented words.
