//! The voice Phonon, which reads aloud on this PC. It is the same one as on the iPhone, run by the Rust
//! library of its makers. `src/state/listen/voice-engine.web.ts` is the other end.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};

use ptts::checkpoint::{Checkpoint, ResolveOptions};
use ptts::preprocess::Lang;
use ptts::synth::{DeviceKind, Quant, SpeechOptions, Synth};
use tauri::State;
use tauri::ipc::Response;

use crate::journal::{Journals, plain, say};
use crate::packs::folder_of;

type Said<T> = Result<T, String>;

struct Loaded {
    pack: String,
    synth: Synth,
}

#[derive(Default)]
pub struct Voice {
    loaded: Mutex<Option<Loaded>>,
    is_stopped: AtomicBool,
}

impl Voice {
    fn lock(&self) -> MutexGuard<'_, Option<Loaded>> {
        self.loaded
            .lock()
            .unwrap_or_else(|broken| broken.into_inner())
    }

    /// Gives the memory back. The next line loads the voice again.
    pub fn rest(&self) {
        self.is_stopped.store(true, Ordering::Relaxed);
        *self.lock() = None;
    }

    /// The sound of one line, 24,000 numbers a second. `None` when it was stopped on the way.
    fn say(&self, folder: &Path, pack: &str, speaker: &str, text: &str) -> Said<Option<Vec<f32>>> {
        let mut loaded = self.lock();
        self.is_stopped.store(false, Ordering::Relaxed);
        if loaded.as_ref().is_none_or(|voice| voice.pack != pack) {
            *loaded = None;
            *loaded = Some(Loaded {
                pack: pack.into(),
                synth: load(folder)?,
            });
        }
        let synth = &mut loaded.as_mut().ok_or("The voice isn't there.")?.synth;
        if !synth.voices().iter().any(|voice| voice == speaker) {
            let file = folder
                .join("voices")
                .join(format!("{}.safetensors", plain(speaker)?));
            synth.add_voice_file(speaker, &file).map_err(say)?;
        }
        let mut sound = Vec::new();
        let options = SpeechOptions::default().voice(speaker);
        for piece in synth.stream_with(text, &options).map_err(say)? {
            if self.is_stopped.load(Ordering::Relaxed) {
                return Ok(None);
            }
            sound.extend(piece.map_err(say)?);
        }
        Ok(Some(sound))
    }
}

fn load(folder: &Path) -> Said<Synth> {
    let options = ResolveOptions {
        quant: Quant::Q80,
        weights: None,
    };
    let checkpoint = Checkpoint::resolve(folder, options).map_err(say)?;
    let building = checkpoint.builder(Lang::En).device(DeviceKind::Cpu);
    building.build().map_err(say)
}

/// Answers with the bytes of the sound, or with none when it was stopped.
#[tauri::command(async)]
pub fn voice_say(
    journals: State<Journals>,
    voice: State<Voice>,
    pack: &str,
    speaker: &str,
    text: &str,
) -> Said<Response> {
    let folder = folder_of(&journals, pack)?;
    let sound = voice.say(&folder, pack, speaker, text)?.unwrap_or_default();
    let bytes: Vec<u8> = sound.iter().flat_map(|one| one.to_le_bytes()).collect();
    Ok(Response::new(bytes))
}

#[tauri::command(async)]
pub fn voice_stop(voice: State<Voice>) {
    voice.is_stopped.store(true, Ordering::Relaxed);
}

#[tauri::command(async)]
pub fn voice_rest(voice: State<Voice>) {
    voice.rest();
}
