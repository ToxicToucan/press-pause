//! One short word by itself. Pokka learned from sentences, so after a text as short as "que" it goes on
//! with words of its own. Here it says the word inside a short sentence, and only the word is kept.

use std::borrow::Cow;

use crate::PokkaWord;

const RATE: f64 = 24_000.0;
/// A hundredth of a second.
const STEP: usize = 240;
/// Quieter than this is silence.
const QUIET: f32 = 0.006;
/// This many steps of silence part two words. Inside a word, such as before a K, it is shorter.
const GAP: usize = 9;
/// The longest silence inside one word.
const INSIDE: usize = 20;
/// What is kept of the silence around the word, so its first and last sound aren't cut.
const ROOM: usize = 4;

/// A text needs company when it is one word, or has no more letters than a long word has.
pub fn needs_company(text: &str) -> bool {
    let letters = text.chars().filter(|one| one.is_alphanumeric()).count();
    let words = text.split_whitespace().count();
    letters > 0 && letters <= 16 && (words == 1 || (words <= 3 && letters <= 8))
}

/// Without a mark at its end, a line doesn't sound finished, and Pokka goes on with words of its own.
pub fn ended(text: &str) -> String {
    let text = text.trim_end();
    if text.ends_with(|last: char| last.is_alphanumeric()) {
        format!("{text}.")
    } else {
        text.to_string()
    }
}

/// "d'" and "l'" can't be said by themselves, so the whole word they stand for is said.
fn whole_word<'a>(text: &'a str, language: &str) -> Cow<'a, str> {
    // As the name of a letter it would be "i grec".
    if language == "fr" && text.trim_end_matches('.').eq_ignore_ascii_case("y") {
        return "i".into();
    }
    let Some(short) = text.trim_end_matches(['.', ' ']).strip_suffix(['\'', '’']) else {
        return text.into();
    };
    let is_short = matches!(
        short.to_lowercase().as_str(),
        "c" | "d"
            | "j"
            | "l"
            | "m"
            | "n"
            | "s"
            | "t"
            | "qu"
            | "jusqu"
            | "lorsqu"
            | "puisqu"
            | "quoiqu"
    );
    if language == "fr" && is_short {
        format!("{short}e").into()
    } else {
        text.into()
    }
}

/// The sentence around the word.
pub fn in_company(text: &str, language: &str, attempt: usize) -> String {
    // The marks around the word make the voice stop there, also after "a" and "the".
    let (before, after) = match (language, attempt % 3) {
        ("fr", 0) => ("Je dis : ", " Voilà."),
        ("fr", 1) => ("Je dis : « ", " » Voilà."),
        ("fr", _) => ("Et maintenant : ", " Merci."),
        (_, 0) => ("I say: “", "” Good."),
        (_, 1) => ("The word is: “", "” All right."),
        _ => ("And now: “", "” Good."),
    };
    format!("{before}{}{after}", ended(&whole_word(text, language)))
}

/// The parts that are heard, in steps, with silences between them.
fn parts(sound: &[f32]) -> Vec<(usize, usize)> {
    let loud: Vec<bool> = sound
        .chunks(STEP)
        .map(|part| (part.iter().map(|s| s * s).sum::<f32>() / part.len() as f32).sqrt() > QUIET)
        .collect();
    let mut parts: Vec<(usize, usize)> = Vec::new();
    for at in (0..loud.len()).filter(|&at| loud[at]) {
        match parts.last_mut() {
            Some((_, end)) if at - *end < GAP => *end = at + 1,
            _ => parts.push((at, at + 1)),
        }
    }
    // The T of "that" can come a moment after the rest.
    for at in (1..parts.len()).rev() {
        let (from, to) = parts[at];
        if to - from <= 10 && from - parts[at - 1].1 <= 20 {
            parts[at - 1].1 = to;
            parts.remove(at);
        }
    }
    // A click or a breath is no word.
    parts.retain(|(from, to)| to - from >= 5);
    parts
}

/// Finds the word between the two silences around it. Nothing when it isn't clear which part it is, or
/// when it is too long or too short to be this word alone.
pub fn cut(sound: &[f32], text: &str) -> Option<Vec<f32>> {
    let found = parts(sound);
    let [(_, before), inside @ .., (after, _)] = &found[..] else {
        return None;
    };
    let (&(from, _), &(_, to)) = (inside.first()?, inside.last()?);
    // A slow voice also stops before the T of "peut-être", but shorter than between two sentences.
    let around = (from - before).min(after - to);
    let is_one = inside
        .windows(2)
        .all(|two| two[1].0 - two[0].1 < around.min(INSIDE));
    (is_one && (least_steps(text)..=most_steps(text)).contains(&(to - from)))
        .then(|| part(sound, from, to))
}

/// The start of a word that was said with nothing around it, for when no sentence worked. What comes after
/// the first silence, or after the longest time this word can take, isn't the word.
pub fn first_part(sound: &[f32], text: &str) -> Vec<f32> {
    let found = parts(sound);
    let Some(&(from, mut to)) = found.first() else {
        return Vec::new();
    };
    for &(next, end) in &found[1..] {
        if next - to >= INSIDE {
            break;
        }
        to = end;
    }
    part(sound, from, to.min(from + most_steps(text)))
}

/// The shortest that so many syllables take, or the first part of "d'accord" was lost.
fn least_steps(text: &str) -> usize {
    let is_vowel = |one: char| "aeiouyàâäéèêëîïôöùûüœæ".contains(one);
    let mut before = false;
    let syllables = text
        .to_lowercase()
        .chars()
        .filter(|&one| {
            let begins = is_vowel(one) && !before;
            before = is_vowel(one);
            begins
        })
        .count();
    2 + 10 * syllables.max(1)
}

/// The longest that so many letters take, in hundredths of a second. A number is said as whole words, and
/// a capital can be said as a letter.
fn most_steps(text: &str) -> usize {
    let letters: usize = text
        .chars()
        .map(|one| match one {
            _ if one.is_numeric() => 4,
            _ if one.is_uppercase() => 2,
            _ => one.is_alphanumeric() as usize,
        })
        .sum();
    34 + 8 * letters.max(2)
}

fn part(sound: &[f32], from: usize, to: usize) -> Vec<f32> {
    let from = from.saturating_sub(ROOM) * STEP;
    let to = sound.len().min((to + ROOM) * STEP);
    let mut word = sound[from..to].to_vec();
    // Both ends go to nothing, or they click.
    let fade = (STEP / 2).min(word.len() / 2);
    let length = word.len();
    for at in 0..fade {
        let less = at as f32 / fade as f32;
        word[at] *= less;
        word[length - 1 - at] *= less;
    }
    word
}

/// The times of its words, shared out by their letters. Most often it is one.
pub fn times(text: &str, samples: usize) -> Vec<PokkaWord> {
    let mut spans: Vec<(usize, usize)> = Vec::new();
    let mut place = 0;
    let mut is_inside = false;
    for one in text.chars() {
        let next = place + one.len_utf16();
        if one.is_whitespace() {
            is_inside = false;
        } else if is_inside {
            spans.last_mut().unwrap().1 = next;
        } else {
            spans.push((place, next));
            is_inside = true;
        }
        place = next;
    }
    let all: usize = spans.iter().map(|(from, to)| to - from).sum();
    let length = samples as f64 / RATE;
    let mut before = 0;
    spans
        .into_iter()
        .map(|(from, to)| {
            let start = length * before as f64 / all as f64;
            before += to - from;
            PokkaWord {
                start,
                end: length * before as f64 / all as f64,
                from,
                to,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(parts: &[(f64, bool)]) -> Vec<f32> {
        parts
            .iter()
            .flat_map(|&(seconds, is_loud)| {
                (0..(seconds * RATE) as usize).map(move |at| {
                    if is_loud {
                        (at as f32 * 0.1).sin() * 0.3
                    } else {
                        0.0
                    }
                })
            })
            .collect()
    }

    #[test]
    fn keeps_only_the_word_between_two_silences() {
        let sound = said(&[
            (0.5, true),
            (0.2, false),
            (0.3, true),
            (0.2, false),
            (0.4, true),
        ]);
        let word = cut(&sound, "que").unwrap();
        assert!((word.len() as f64 / RATE - 0.38).abs() < 0.03);
    }

    #[test]
    fn takes_nothing_that_has_more_in_it() {
        let more = said(&[
            (0.5, true),
            (0.2, false),
            (1.5, true),
            (0.2, false),
            (0.4, true),
        ]);
        assert!(cut(&more, "que").is_none());
        let run_on = said(&[(0.9, true), (0.2, false), (0.4, true)]);
        assert!(cut(&run_on, "que").is_none());
        let two = said(&[
            (0.5, true),
            (0.2, false),
            (0.2, true),
            (0.19, false),
            (0.2, true),
            (0.15, false),
            (0.4, true),
        ]);
        assert!(cut(&two, "peut-être").is_none());
    }

    #[test]
    fn keeps_a_word_with_a_stop_in_it() {
        let sound = said(&[
            (0.5, true),
            (0.3, false),
            (0.2, true),
            (0.12, false),
            (0.2, true),
            (0.3, false),
            (0.4, true),
        ]);
        let word = cut(&sound, "peut-être").unwrap();
        assert!((word.len() as f64 / RATE - 0.6).abs() < 0.03);
    }

    #[test]
    fn knows_what_is_short() {
        assert!(needs_company("qui") && needs_company("À toi.") && needs_company("Introduction"));
        assert!(
            !needs_company("Je ne sais pas ce que c'est")
                && !needs_company("...")
                && !needs_company("")
        );
        assert_eq!(ended("Chapter 1"), "Chapter 1.");
        assert_eq!(ended("Qui ?"), "Qui ?");
        assert!(least_steps("d'accord") > 13 && least_steps("qui") < 14);
        assert_eq!(whole_word("y", "fr"), "i");
        assert_eq!(whole_word("d’", "fr"), "de");
        assert_eq!(whole_word("Qu'", "fr"), "Que");
        assert_eq!(whole_word("rock'", "fr"), "rock'");
    }

    #[test]
    fn shares_the_time_between_words() {
        let found = times("à toi", 24_000);
        assert_eq!((found[1].from, found[1].to), (2, 5));
        assert!((found[1].end - 1.0).abs() < 1e-9);
    }
}
