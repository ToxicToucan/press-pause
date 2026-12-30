//! Types up what the player says, on this PC alone. The page has the microphone and sends the sound, and
//! hears the words in the event `heard`. `src/state/microphone.web.ts` is the other end.
//!
//! Whisper turns sound into words, and Silero tells speech from everything else. What is being said is typed
//! up again and again while it grows, and a pause ends it. Nothing is saved, and no sound leaves the PC.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::Duration;

use tauri::ipc::Request;
use tauri::{AppHandle, Emitter, State};
use whisper_rs::{
    FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters, WhisperState,
    WhisperVadContext, WhisperVadContextParams, WhisperVadParams,
};

use crate::files::bytes_of;
use crate::journal::{Journals, say};
use crate::packs::folder_of;

type Said<T> = Result<T, String>;

/// Numbers for each second of sound.
const RATE: usize = 16_000;
/// This much quiet ends a sentence.
const PAUSE: usize = RATE * 8 / 10;
/// Kept from before the first word, so its start isn't cut off.
const LEAD: usize = RATE / 2;
/// Whisper hears 30 seconds at a time.
const LONGEST: usize = RATE * 24;
/// New sound that is worth typing up again.
const STEP: usize = RATE * 6 / 10;
/// Whisper has room for about this many letters of names and earlier words.
const ROOM: usize = 500;

/// Only to find a fault.
fn log(what: impl std::fmt::Display) {
    static BEGUN: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
    let at = BEGUN.get_or_init(std::time::Instant::now).elapsed();
    eprintln!("hear {:.2} {what}", at.as_secs_f32());
}

fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(|broken| broken.into_inner())
}

#[derive(Clone, Copy, PartialEq)]
enum Wish {
    Listen,
    /// Types up the last words and ends.
    Finish,
    /// Ends at once.
    Drop,
}

struct Sound {
    arrived: Vec<f32>,
    wish: Wish,
}

/// One time of talking, from a tap on the microphone to the next.
struct Talk {
    id: u32,
    sound: Mutex<Sound>,
    news: Condvar,
}

impl Talk {
    fn new(id: u32) -> Self {
        Talk {
            id,
            sound: Mutex::new(Sound {
                arrived: Vec::new(),
                wish: Wish::Listen,
            }),
            news: Condvar::new(),
        }
    }
    fn wish(&self, wish: Wish) {
        lock(&self.sound).wish = wish;
        self.news.notify_all();
    }
    /// Waits for new sound or a wish, and takes what arrived.
    fn next(&self) -> (Vec<f32>, Wish) {
        let sound = lock(&self.sound);
        let (mut sound, _) = self
            .news
            .wait_timeout_while(sound, Duration::from_millis(500), |sound| {
                sound.wish == Wish::Listen && sound.arrived.len() < RATE / 10
            })
            .unwrap_or_else(|broken| broken.into_inner());
        (std::mem::take(&mut sound.arrived), sound.wish)
    }
}

struct Ears {
    folder: PathBuf,
    whisper: WhisperContext,
    silero: WhisperVadContext,
}

#[derive(Default)]
pub struct Hearing {
    ears: Arc<Mutex<Option<Ears>>>,
    talk: Mutex<Option<Arc<Talk>>>,
    next: AtomicU32,
}

impl Hearing {
    /// Ends what is being said and gives the memory back.
    pub fn rest(&self) {
        if let Some(talk) = lock(&self.talk).take() {
            talk.wish(Wish::Drop);
        }
        *lock(&self.ears) = None;
    }
    fn talk(&self, id: u32) -> Option<Arc<Talk>> {
        lock(&self.talk).clone().filter(|talk| talk.id == id)
    }
}

#[derive(Clone, serde::Serialize)]
#[serde(tag = "is", rename_all = "camelCase")]
enum News {
    /// The words since the last pause. They can still change unless `isFinal`.
    #[serde(rename_all = "camelCase")]
    Words {
        id: u32,
        text: String,
        is_final: bool,
    },
    End {
        id: u32,
        problem: Option<String>,
    },
}

/// Half of the PC at most, because a game may run beside it.
pub fn threads() -> i32 {
    let all = std::thread::available_parallelism().map_or(2, |count| count.get());
    (all / 2).clamp(1, 4) as i32
}

fn open(folder: &Path) -> Said<Ears> {
    // It would write every step into the log.
    whisper_rs::install_logging_hooks();
    let path = |name: &str| folder.join(name).to_string_lossy().into_owned();
    let whisper =
        WhisperContext::new_with_params(&path("whisper.bin"), WhisperContextParameters::default());
    let mut careful = WhisperVadContextParams::new();
    careful.set_n_threads(1);
    Ok(Ears {
        folder: folder.into(),
        whisper: whisper.map_err(say)?,
        silero: WhisperVadContext::new(&path("silero.bin"), careful).map_err(say)?,
    })
}

/// The parts with speech, from where to where.
fn speech_in(silero: &mut WhisperVadContext, sound: &[f32]) -> Said<Vec<(usize, usize)>> {
    let mut rules = WhisperVadParams::new();
    rules.set_min_speech_duration(150);
    rules.set_min_silence_duration(300);
    rules.set_speech_pad(60);
    let found = silero.segments_from_samples(rules, sound).map_err(say)?;
    // It counts in hundredths of a second.
    let at = |time: f32| ((time * RATE as f32 / 100.0) as usize).min(sound.len());
    Ok(found.map(|part| (at(part.start), at(part.end))).collect())
}

/// As many names as fit, the most useful ones first. The rest of the room is for what was just said.
fn few(names: Vec<String>) -> String {
    let mut all = String::new();
    for name in names {
        if all.len() + name.len() > ROOM * 2 / 3 {
            break;
        }
        all.push_str(if all.is_empty() { "" } else { ", " });
        all.push_str(&name);
    }
    if !all.is_empty() {
        all.push('.');
    }
    all
}

/// Names come first and what was just said last, because Whisper leaves out the start when it is too much.
fn hint(names: &str, before: &str) -> String {
    let room = ROOM.saturating_sub(names.len());
    let start = before.len().saturating_sub(room);
    let start = (start..=before.len())
        .find(|at| before.is_char_boundary(*at))
        .unwrap_or(before.len());
    // A zero would end the text for a library written in C.
    format!("{names} {}", &before[start..]).replace('\0', " ")
}

/// Without what Whisper writes for sounds that aren't words, such as [MUSIC] or (sighs).
fn only_words(text: &str) -> String {
    let mut words = String::new();
    let mut inside = 0;
    for letter in text.chars() {
        match letter {
            '[' | '(' => inside += 1,
            ']' | ')' if inside > 0 => inside -= 1,
            '♪' | '*' => {}
            _ if inside == 0 => words.push(letter),
            _ => {}
        }
    }
    words.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn type_up(state: &mut WhisperState, sound: &[f32], hint: &str, is_final: bool) -> Said<String> {
    let mut rules = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    rules.set_language(Some("en"));
    rules.set_n_threads(threads());
    rules.set_no_timestamps(true);
    rules.set_single_segment(true);
    rules.set_no_context(true);
    rules.set_suppress_nst(true);
    rules.set_initial_prompt(hint);
    rules.set_print_progress(false);
    rules.set_print_realtime(false);
    if !is_final {
        // It listens to 30 seconds otherwise, however short the sound is. Less is quicker and not as good.
        let heard = sound.len() * 1500 / (30 * RATE) + 128;
        rules.set_audio_ctx(heard.min(1500) as i32);
        rules.set_temperature_inc(0.0);
    }
    // Whisper wants a second at least.
    let mut sound = sound.to_vec();
    if sound.len() < RATE * 11 / 10 {
        sound.resize(RATE * 11 / 10, 0.0);
    }
    log(format!("typing {is_final} {}", sound.len()));
    state.full(rules, &sound).map_err(say)?;
    log("typed");
    let mut text = String::new();
    for part in state.as_iter() {
        text.push_str(&part.to_str_lossy().map_err(say)?);
    }
    Ok(only_words(&text))
}

/// Listens until the player is done. `tell` gets the words since the last pause, and whether they are final.
fn listen(
    ears: &mut Ears,
    talk: &Talk,
    names: &str,
    mut tell: impl FnMut(String, bool),
) -> Said<()> {
    let mut state = ears.whisper.create_state().map_err(say)?;
    let mut sound: Vec<f32> = Vec::new();
    let mut before = String::new();
    // How much of it was typed up already.
    let mut typed = 0;
    loop {
        let (arrived, wish) = talk.next();
        if wish != Wish::Listen {
            log("wish seen");
        }
        if wish == Wish::Drop {
            return Ok(());
        }
        let is_over = wish == Wish::Finish;
        sound.extend(arrived);
        let parts = speech_in(&mut ears.silero, &sound)?;
        let Some(&(start, _)) = parts.first() else {
            if is_over {
                return Ok(());
            }
            let extra = sound.len().saturating_sub(LEAD);
            sound.drain(..extra);
            typed = 0;
            continue;
        };
        let end = parts[parts.len() - 1].1;
        let is_long = sound.len() > LONGEST;
        if is_over || is_long || sound.len() - end >= PAUSE {
            // Without a pause it ends between two parts, so no word is cut in half.
            let end = match parts.len() {
                2.. if is_long && !is_over => parts[parts.len() - 2].1,
                _ => (end + LEAD / 2).min(sound.len()),
            };
            let from = start.saturating_sub(LEAD);
            let words = type_up(&mut state, &sound[from..end], &hint(names, &before), true)?;
            if !words.is_empty() {
                before.push(' ');
                before.push_str(&words);
            }
            tell(words, true);
            if is_over {
                return Ok(());
            }
            sound.drain(..end);
            typed = 0;
        } else if sound.len() - typed >= STEP && end > typed {
            typed = sound.len();
            let from = start.saturating_sub(LEAD);
            let words = type_up(&mut state, &sound[from..], &hint(names, &before), false)?;
            tell(words, false);
        }
    }
}

/// Starts to listen, and answers with a number for this time of talking.
#[tauri::command(async)]
pub fn hearing_start(
    app: AppHandle,
    journals: State<Journals>,
    hearing: State<Hearing>,
    pack: &str,
    names: Vec<String>,
) -> Said<u32> {
    #[cfg(target_arch = "x86_64")]
    if !(is_x86_feature_detected!("avx2") && is_x86_feature_detected!("fma")) {
        return Err("This PC's processor is too old for it.".into());
    }
    let folder = folder_of(&journals, pack)?;
    let id = hearing.next.fetch_add(1, Ordering::Relaxed);
    let talk = Arc::new(Talk::new(id));
    if let Some(old) = lock(&hearing.talk).replace(talk.clone()) {
        old.wish(Wish::Drop);
    }
    let ears = hearing.ears.clone();
    std::thread::spawn(move || {
        // Whoever talked before has to let go first.
        let mut ears = lock(&ears);
        let names = few(names);
        let result = (|| {
            if ears.as_ref().is_none_or(|ears| ears.folder != folder) {
                *ears = None;
                *ears = Some(open(&folder)?);
            }
            let ears = ears.as_mut().ok_or("Nothing to listen with.")?;
            listen(ears, &talk, &names, |text, is_final| {
                let _ = app.emit("heard", News::Words { id, text, is_final });
            })
        })();
        let problem = result.err();
        log(format!("end {id} {problem:?}"));
        let _ = app.emit("heard", News::End { id, problem });
    });
    Ok(id)
}

/// More sound from the microphone, as numbers of four bytes. The header `name` says for which time of talking.
#[tauri::command(async)]
pub fn hearing_sound(hearing: State<Hearing>, request: Request) -> Said<()> {
    let id = crate::files::header(&request, "name")?
        .parse()
        .map_err(say)?;
    let Some(talk) = hearing.talk(id) else {
        return Ok(());
    };
    let bytes = bytes_of(&request)?.chunks_exact(4);
    let numbers = bytes.map(|four| f32::from_le_bytes([four[0], four[1], four[2], four[3]]));
    log("sound");
    lock(&talk.sound).arrived.extend(numbers);
    talk.news.notify_all();
    Ok(())
}

/// Ends it. With `at_once` the last words are dropped.
#[tauri::command(async)]
pub fn hearing_stop(hearing: State<Hearing>, id: u32, at_once: bool) {
    log(format!("stop {id} {at_once}"));
    if let Some(talk) = hearing.talk(id) {
        talk.wish(if at_once { Wish::Drop } else { Wish::Finish });
    }
}

/// Gives the memory back, once nobody has talked for a while.
#[tauri::command(async)]
pub fn hearing_rest(hearing: State<Hearing>) {
    hearing.rest();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn leaves_out_what_is_not_a_word() {
        assert_eq!(
            only_words(" [MUSIC] Ask the (sighs) ferryman. ♪"),
            "Ask the ferryman."
        );
        assert_eq!(only_words("[BLANK_AUDIO]"), "");
        assert_eq!(only_words("a) first"), "a) first");
    }

    #[test]
    fn takes_the_first_names_that_fit() {
        assert_eq!(few(vec![]), "");
        assert_eq!(
            few(vec!["Orrin".into(), "Vellmoor".into()]),
            "Orrin, Vellmoor."
        );
        let many = few((0..100).map(|at| format!("Name {at}")).collect());
        assert!(many.starts_with("Name 0, Name 1") && many.len() < ROOM);
    }

    #[test]
    fn hints_at_names_and_the_last_words() {
        assert_eq!(hint("Orrin.", "I met"), "Orrin. I met");
        let long = "ō".repeat(600);
        let made = hint("Orrin.", &long);
        assert!(made.starts_with("Orrin. ō") && made.len() <= ROOM + 2);
    }

    /// Needs the files, so it only runs when asked: `HEARING=<folder> cargo test --release -- --nocapture hears`.
    /// The folder also has `said.f32`, the sound of someone talking about Orrin.
    #[test]
    fn hears_a_recording() {
        let Ok(folder) = std::env::var("HEARING") else {
            return;
        };
        let folder = PathBuf::from(folder);
        let bytes = std::fs::read(folder.join("said.f32")).unwrap();
        let sound: Vec<f32> = bytes
            .chunks_exact(4)
            .map(|four| f32::from_le_bytes([four[0], four[1], four[2], four[3]]))
            .collect();
        let talk = Arc::new(Talk::new(1));
        let speaking = talk.clone();
        // As fast as someone talks.
        let speaker = std::thread::spawn(move || {
            for piece in sound.chunks(RATE / 5) {
                lock(&speaking.sound).arrived.extend(piece);
                speaking.news.notify_all();
                std::thread::sleep(Duration::from_millis(200));
            }
            speaking.wish(Wish::Finish);
        });
        let begun = std::time::Instant::now();
        let mut all = String::new();
        let mut ears = open(&folder).unwrap();
        listen(&mut ears, &talk, "Orrin, Vellmoor.", |words, is_final| {
            println!("{:.1} s {is_final}: {words}", begun.elapsed().as_secs_f32());
            if is_final {
                all.push_str(&words);
            }
        })
        .unwrap();
        speaker.join().unwrap();
        assert!(all.contains("Orrin"), "{all}");
    }
}
