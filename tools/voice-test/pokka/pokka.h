#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/// Pokka, a voice that runs on the processor alone. See src/lib.rs. NULL or false means it went wrong,
/// and then `problem` says why. One call at a time for each voice that is open.
typedef struct Pokka Pokka;

/// When a word is heard, in seconds from the start of the sound, and which part of the text it is,
/// counted in UTF-16 as Swift's NSString and JavaScript do.
typedef struct {
  double start;
  double end;
  size_t from;
  size_t to;
} PokkaWord;

/// More of the sound, at 24,000 a second. Give false to stop.
typedef bool (*PokkaSound)(const float *samples, size_t count, void *user);
/// The times of the words from number `first` on. They come early as a guess and once more, exact, at the
/// end of each sentence.
typedef void (*PokkaWords)(const PokkaWord *words, size_t count, size_t first, bool exact, void *user);

Pokka *pokka_open(const char *folder, char problem[256]);
/// `speaker` is a name from the folder voices/presets, such as "en-gb-m2" or "fr", and also says
/// the language. `words` may be NULL.
bool pokka_say(const Pokka *pokka, const char *speaker, const char *text, PokkaSound sound, PokkaWords words,
               void *user, char problem[256]);
void pokka_close(Pokka *pokka);
