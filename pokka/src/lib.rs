//! Pokka for an iPhone app: opens the voice, says a text piece by piece and tells when each word is
//! heard. `pokka.h` is the same for Swift and C.

mod alone;
mod finish;

use std::ffi::{c_char, c_void, CStr};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::path::Path;

use pokka_core::align::{convert_offsets, AttentionCapture, Offsets, WordSpan, WordTimestamp};
use pokka_core::{
    chunking, default_chunk_max_steps, filter_silence_stop, pause_samples,
    short_chunk_silence_samples, GenParams, PokkaFrontend, PokkaModel, SilenceStopMonitor,
    StreamSilenceTrimmer, DEFAULT_FADE_SAMPLES, DEFAULT_MAX_PAUSE_SAMPLES, SAMPLE_RATE,
};

pub use finish::PokkaFinish;

pub struct Pokka {
    model: PokkaModel,
    frontend: PokkaFrontend,
}

#[repr(C)]
#[derive(Clone, Copy, Debug)]
pub struct PokkaWord {
    pub start: f64,
    pub end: f64,
    pub from: usize,
    pub to: usize,
}

type Sound = extern "C" fn(*const f32, usize, *mut c_void) -> bool;
type Words = extern "C" fn(*const PokkaWord, usize, usize, bool, *mut c_void);

/// Says a whole line first, because a pause can only be changed once it is known where the words are.
fn say_finished(
    pokka: &Pokka,
    speaker: &str,
    text: &str,
    temperature: f32,
    finish: &PokkaFinish,
    mut sound: impl FnMut(&[f32]) -> bool,
    mut words: impl FnMut(&[PokkaWord], usize, bool),
) -> Result<(), String> {
    let mut whole: Vec<f32> = Vec::new();
    let mut exact: Vec<PokkaWord> = Vec::new();
    let mut is_wanted = true;
    pokka.say(
        speaker,
        text,
        temperature,
        |part| {
            whole.extend_from_slice(part);
            // Nothing yet, but it hears whether the line is still wanted.
            is_wanted = sound(&[]);
            is_wanted
        },
        |found, _, is_exact| {
            if is_exact {
                exact.extend_from_slice(found);
            }
        },
    )?;
    if is_wanted {
        let (whole, exact) = finish.apply(text, &whole, &exact);
        words(&exact, 0, true);
        sound(&whole);
    }
    Ok(())
}

/// What an iPhone needs that Pokka only does on a Mac: it would start a thread for the slow cores too,
/// and every step would then wait for the slowest.
#[cfg(target_vendor = "apple")]
mod cores {
    extern "C" {
        fn sysctlbyname(
            name: *const std::ffi::c_char,
            old: *mut std::ffi::c_void,
            old_length: *mut usize,
            new: *const std::ffi::c_void,
            new_length: usize,
        ) -> i32;
        fn pthread_set_qos_class_self_np(class: u32, priority: i32) -> i32;
    }

    /// Has to run before the first sound, because Pokka reads the number once.
    pub fn use_quick_ones() {
        let mut count = 0u32;
        let mut length = std::mem::size_of::<u32>();
        let answer = unsafe {
            sysctlbyname(
                c"hw.perflevel0.physicalcpu".as_ptr(),
                (&mut count as *mut u32).cast(),
                &mut length,
                std::ptr::null(),
                0,
            )
        };
        if answer == 0 && count > 0 && std::env::var_os("RAYON_NUM_THREADS").is_none() {
            std::env::set_var("RAYON_NUM_THREADS", count.to_string());
        }
    }

    /// Someone waits for this thread's work (QOS_CLASS_USER_INITIATED), so iOS picks a quick core.
    pub fn hurry() {
        unsafe { pthread_set_qos_class_self_np(0x19, 0) };
    }
}

#[cfg(not(target_vendor = "apple"))]
mod cores {
    pub fn use_quick_ones() {}
    pub fn hurry() {}
}

/// How often a short word is tried. The last time it is said by itself, and only its start is kept.
const ATTEMPTS: usize = 7;

/// One sentence or a few short ones, which Pokka says in one go.
struct Piece {
    tokens: Vec<u32>,
    words: Vec<WordSpan>,
    ends_paragraph: bool,
    longest_silence: Option<usize>,
}

fn plain(words: &[WordTimestamp]) -> Vec<PokkaWord> {
    words
        .iter()
        .map(|w| PokkaWord {
            start: w.start_s,
            end: w.end_s,
            from: w.char_start,
            to: w.char_end,
        })
        .collect()
}

impl Pokka {
    pub fn open(folder: &Path) -> Result<Self, String> {
        cores::use_quick_ones();
        Ok(Self {
            model: PokkaModel::from_dir(folder, true)?,
            frontend: PokkaFrontend::from_bundle_dir(folder)?,
        })
    }

    fn pieces(&self, text: &str, language: &str, variety: Option<&str>) -> Vec<Piece> {
        let count = |s: &str| {
            Ok::<_, std::convert::Infallible>(self.frontend.encode(language, s, variety).len())
        };
        let Ok(plan) = chunking::split_chunks(
            text,
            chunking::default_max_tokens(language),
            true,
            25,
            true,
            count,
        );
        let mut places = Offsets::new(text, char::len_utf16);
        plan.into_iter()
            .map(|chunk| {
                let (tokens, found) =
                    self.frontend
                        .encode_with_spans(language, &chunk.text, variety);
                let mut words = chunk.words_in_source(text, &found);
                convert_offsets(&mut words, &mut places);
                Piece {
                    longest_silence: short_chunk_silence_samples(&chunk.text, tokens.len()),
                    tokens,
                    words,
                    ends_paragraph: chunk.paragraph_end,
                }
            })
            .collect()
    }

    /// `sound` gives false to stop. `words` gets the times with the number of the first one.
    pub fn say(
        &self,
        speaker: &str,
        text: &str,
        temperature: f32,
        mut sound: impl FnMut(&[f32]) -> bool,
        mut words: impl FnMut(&[PokkaWord], usize, bool),
    ) -> Result<(), String> {
        if alone::needs_company(text) {
            for attempt in 0..ATTEMPTS {
                let mut is_wanted = true;
                let found = self.say_alone(speaker, text, temperature, attempt, || {
                    is_wanted = sound(&[]);
                    is_wanted
                })?;
                if !is_wanted {
                    return Ok(());
                }
                if let Some(word) = found {
                    words(&alone::times(text, word.len()), 0, true);
                    sound(&word);
                    return Ok(());
                }
            }
        }
        self.say_line(speaker, &alone::ended(text), temperature, 0, sound, words)
    }

    /// One try at a short word, inside a sentence. Nothing when it can't be told apart from the rest.
    fn say_alone(
        &self,
        speaker: &str,
        text: &str,
        temperature: f32,
        attempt: usize,
        mut is_wanted: impl FnMut() -> bool,
    ) -> Result<Option<Vec<f32>>, String> {
        let language = speaker.split('-').next().unwrap_or("en");
        let is_last = attempt + 1 == ATTEMPTS;
        let sentence = if is_last {
            alone::ended(text)
        } else {
            alone::in_company(text, language, attempt)
        };
        let mut whole: Vec<f32> = Vec::new();
        self.say_line(
            speaker,
            &sentence,
            temperature,
            attempt as u64 * 1000,
            |part| {
                whole.extend_from_slice(part);
                is_wanted()
            },
            |_, _, _| (),
        )?;
        Ok(if is_last {
            Some(alone::first_part(&whole, text))
        } else {
            alone::cut(&whole, text)
        })
    }

    fn say_line(
        &self,
        speaker: &str,
        text: &str,
        temperature: f32,
        luck: u64,
        mut sound: impl FnMut(&[f32]) -> bool,
        mut words: impl FnMut(&[PokkaWord], usize, bool),
    ) -> Result<(), String> {
        // The name starts with the language, and English is said in two ways.
        let language = speaker.split('-').next().unwrap_or("en");
        let variety = match language {
            "en" if speaker.starts_with("en-gb") => Some("en-GB"),
            "en" => Some("en-US"),
            _ => None,
        };
        let (frames, voice) = self.model.resolve_voice(speaker, variety)?;
        let arch = &self.model.config.arch;
        let defaults = &self.model.config.defaults;
        let pieces = self.pieces(text, language, variety);
        let last = pieces.len().saturating_sub(1);
        let mut given = 0usize;
        let mut words_before = 0usize;
        let mut last_end = 0.0f64;

        for (index, piece) in pieces.iter().enumerate() {
            let begins = given;
            let offset = begins as f64 / SAMPLE_RATE as f64;
            let settings = GenParams {
                temp: if temperature > 0.0 { temperature } else { 0.25 },
                eos_threshold: defaults.eos_threshold,
                steps_after_eos: defaults.steps_after_eos,
                min_steps_before_eos: defaults.min_steps_before_eos,
                max_steps: default_chunk_max_steps(piece.tokens.len()),
                chunk_frames: 4,
                seed: 470 + luck + index as u64,
            };
            // Where the voice looks in the text while it talks says which word it is at.
            let (mut capture, live) = AttentionCapture::for_live_words(
                frames,
                piece.tokens.len(),
                arch.num_layers,
                arch.num_heads,
                piece.words.clone(),
                begins,
            );
            let mut trimmer = StreamSilenceTrimmer::with_max_pause(
                DEFAULT_FADE_SAMPLES,
                Some(DEFAULT_MAX_PAUSE_SAMPLES),
            );
            let mut silence = piece.longest_silence.map(SilenceStopMonitor::new);
            let mut whole: Vec<f32> = Vec::new();
            let mut guessed = 0usize;
            let mut is_wanted = true;
            self.model.stream_until_with_attn(
                &piece.tokens,
                voice,
                frames,
                &settings,
                None,
                Some(&mut capture),
                |raw| {
                    let (kept, goes_on) = filter_silence_stop(&mut silence, raw);
                    let part = if kept.is_empty() {
                        None
                    } else {
                        trimmer.push(kept)
                    };
                    // The times first, so a word is known before it is heard.
                    let mut found = live.drain();
                    if !found.is_empty() {
                        let cuts = trimmer.trim_map();
                        for word in &mut found {
                            last_end = cuts.remap_word(word, offset, last_end);
                        }
                        words(&plain(&found), words_before + guessed, false);
                        guessed += found.len();
                    }
                    if let Some(part) = part {
                        whole.extend_from_slice(&part);
                        given += part.len();
                        is_wanted = sound(&part);
                    }
                    goes_on && is_wanted
                },
            );
            if !is_wanted {
                return Ok(());
            }
            let cuts = trimmer.trim_map();
            if let Some(tail) = trimmer.finish() {
                whole.extend_from_slice(&tail);
                given += tail.len();
                if !sound(&tail) {
                    return Ok(());
                }
            }
            let exact = capture.align_words(&piece.words, &cuts, &whole, begins);
            if let Some(word) = exact.last() {
                last_end = last_end.max(word.end_s);
            }
            words(&plain(&exact), words_before, true);
            words_before += piece.words.len();
            if index < last {
                let pause = vec![0.0f32; pause_samples(piece.ends_paragraph)];
                given += pause.len();
                if !sound(&pause) {
                    return Ok(());
                }
            }
        }
        Ok(())
    }
}

unsafe fn write(problem: *mut c_char, words: &str) {
    if problem.is_null() {
        return;
    }
    let mut length = words.len().min(255);
    while !words.is_char_boundary(length) {
        length -= 1;
    }
    std::ptr::copy_nonoverlapping(words.as_ptr().cast(), problem, length);
    *problem.add(length) = 0;
}

unsafe fn read<'a>(text: *const c_char) -> Result<&'a str, String> {
    if text.is_null() {
        return Err("Nothing was given.".into());
    }
    CStr::from_ptr(text)
        .to_str()
        .map_err(|_| "The text isn't UTF-8.".into())
}

/// A crash inside must not cross into Swift, so it becomes a problem in words.
fn safely<T>(work: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    catch_unwind(AssertUnwindSafe(work)).unwrap_or_else(|_| Err("The voice failed inside.".into()))
}

/// # Safety
/// `folder` ends in a zero and `problem` has room for 256.
#[no_mangle]
pub unsafe extern "C" fn pokka_open(folder: *const c_char, problem: *mut c_char) -> *mut Pokka {
    match safely(|| Pokka::open(Path::new(read(folder)?))) {
        Ok(pokka) => Box::into_raw(Box::new(pokka)),
        Err(words) => {
            write(problem, &words);
            std::ptr::null_mut()
        }
    }
}

/// Lets a thread take what came from C. The caller waits until that thread is done.
struct Carried<T>(T);
unsafe impl<T> Send for Carried<T> {}
impl<T> Carried<T> {
    fn take(self) -> T {
        self.0
    }
}

/// # Safety
/// `pokka` is open, the texts end in a zero and `problem` has room for 256.
#[no_mangle]
pub unsafe extern "C" fn pokka_say(
    pokka: *const Pokka,
    speaker: *const c_char,
    text: *const c_char,
    temperature: f32,
    finish: *const PokkaFinish,
    sound: Sound,
    words: Option<Words>,
    user: *mut c_void,
    problem: *mut c_char,
) -> bool {
    let carried = Carried((pokka, user));
    let finish = finish.as_ref().copied();
    let done = (|| {
        let (speaker, text) = (read(speaker)?, read(text)?);
        // A thread of its own, because those of Swift have little room and no hurry.
        std::thread::scope(|scope| {
            std::thread::Builder::new()
                .name("pokka".into())
                .stack_size(4 << 20)
                .spawn_scoped(scope, move || {
                    let (pokka, user) = carried.take();
                    cores::hurry();
                    safely(|| {
                        let pokka = pokka.as_ref().ok_or("The voice isn't open.")?;
                        let sound = |part: &[f32]| sound(part.as_ptr(), part.len(), user);
                        let words = |found: &[PokkaWord], first, exact| {
                            if let Some(words) = words {
                                words(found.as_ptr(), found.len(), first, exact, user)
                            }
                        };
                        match &finish {
                            Some(finish) => say_finished(
                                pokka,
                                speaker,
                                text,
                                temperature,
                                finish,
                                sound,
                                words,
                            ),
                            None => pokka.say(speaker, text, temperature, sound, words),
                        }
                    })
                })
                .map_err(|e| e.to_string())?
                .join()
                .unwrap_or_else(|_| Err("The voice failed inside.".into()))
        })
    })();
    match done {
        Ok(()) => true,
        Err(words) => {
            write(problem, &words);
            false
        }
    }
}

/// # Safety
/// `pokka` came from `pokka_open` and isn't used again.
#[no_mangle]
pub unsafe extern "C" fn pokka_close(pokka: *mut Pokka) {
    if !pokka.is_null() {
        drop(Box::from_raw(pokka));
    }
}
