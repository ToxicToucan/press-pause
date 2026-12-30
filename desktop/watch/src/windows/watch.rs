//! Puts it together: finds the game, asks for signs once a second and keeps its timer.

use std::collections::{BTreeMap, HashSet};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::IsIconic;

use super::eyes::Eyes;
use super::front::{front, is_running, own_name, path_of};
use super::hands::Hands;
use super::known::games_of_windows;
use crate::games::{is_game_path, name_of};
use crate::picture::Memory;
use crate::rules::{Phase, Rules, Signs, Time, Timer};

/// What the player said about one program.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Choice {
    pub name: String,
    /// False for a program that only looks like a game.
    pub is_game: bool,
    pub rules: Rules,
    /// The same game in the journal.
    pub journal_id: Option<String>,
}

/// Kept on this PC and not in the journal, because paths often have a person's name in them.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub is_on: bool,
    /// Whether the timer starts together with a game.
    pub starts: bool,
    /// The page of the game comes up in the journal when it starts.
    pub opens: bool,
    /// By the path of the program, in small letters.
    pub games: BTreeMap<String, Choice>,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            is_on: true,
            starts: true,
            opens: true,
            games: BTreeMap::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Game {
    /// Its path in small letters, which `Settings::games` goes by.
    pub key: String,
    pub name: String,
    pub journal_id: Option<String>,
    pub rules: Rules,
    pub opened_at: Time,
}

/// A program that was in front and isn't known as a game.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Unknown {
    pub key: String,
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub at: Time,
    pub game: Option<Game>,
    pub phase: Option<Phase>,
    /// Seconds without a sign of someone playing.
    pub quiet: u32,
    /// Which share of the last picture was new, while it is looking.
    pub news: Option<f32>,
    pub is_moving: bool,
    /// The game that closed since the last status, and when playing it ended.
    pub closed: Option<Closed>,
    pub unknown: Option<Unknown>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Closed {
    pub key: String,
    pub journal_id: Option<String>,
    pub ended_at: Time,
}

struct Open {
    game: Game,
    process: u32,
    window: HWND,
    timer: Timer,
}

pub struct Watch {
    hands: Hands,
    eyes: Eyes,
    memory: Memory,
    open: Option<Open>,
    unknown: Option<Unknown>,
    /// The program that was in front last, so its path is only looked up once.
    seen: Option<(u32, Option<String>)>,
    known: HashSet<String>,
    known_at: Instant,
}

/// Windows adds a game to its list soon after it opens.
const LIST_LASTS: Duration = Duration::from_secs(30);

impl Default for Watch {
    fn default() -> Self {
        Self::new()
    }
}

impl Watch {
    pub fn new() -> Self {
        Watch {
            hands: Hands::start(),
            eyes: Eyes::default(),
            memory: Memory::default(),
            open: None,
            unknown: None,
            seen: None,
            known: games_of_windows(),
            known_at: Instant::now(),
        }
    }

    /// Call it once a second.
    pub fn look(&mut self, now: Time, settings: &Settings) -> Status {
        if self.known_at.elapsed() > LIST_LASTS {
            self.known = games_of_windows();
            self.known_at = Instant::now();
        }
        let front = front();
        let path = front.as_ref().and_then(|front| self.path_of(front.process));
        let key = path.as_deref().map(str::to_lowercase);

        let mut closed = None;
        let is_over = |open: &Open| {
            !settings.is_on
                || settings
                    .games
                    .get(&open.game.key)
                    .is_some_and(|choice| !choice.is_game)
                || !is_running(open.process)
        };
        if self.open.as_ref().is_some_and(is_over) {
            closed = self.leave(now);
        }
        if let (true, Some(front), Some(path), Some(key)) = (settings.is_on, &front, &path, &key) {
            let is_same = self.open.as_ref().is_some_and(|open| open.game.key == *key);
            if is_same {
                // Some games start themselves again, or open a second window.
                let open = self.open.as_mut().expect("it is the same one");
                (open.process, open.window) = (front.process, front.window);
            } else if self.is_game(settings, path, key) {
                closed = closed.or_else(|| self.leave(now));
                self.enter(now, settings, path, key, front.process, front.window);
            } else if front.process != std::process::id() && !is_part_of_windows(key) {
                self.unknown = Some(Unknown {
                    key: key.clone(),
                    name: name_of(path, own_name(path).as_deref()),
                });
            }
        }

        let used_keys = self.hands.used_keys();
        let used_pad = self.hands.used_pad();
        let mut status = Status {
            at: now,
            game: None,
            phase: None,
            quiet: 0,
            news: None,
            is_moving: false,
            closed,
            unknown: self.unknown.clone(),
        };
        let Some(open) = self.open.as_mut() else {
            return status;
        };
        if let Some(choice) = settings.games.get(&open.game.key) {
            open.game.name.clone_from(&choice.name);
            open.game.rules = choice.rules;
            open.game.journal_id.clone_from(&choice.journal_id);
        }
        let rules = open.game.rules;
        let in_front = front.is_some_and(|front| front.process == open.process);
        // With a second screen, a controller often plays while a guide has the mouse.
        let is_shown = !unsafe { IsIconic(open.window) }.as_bool();
        let hands = (in_front && used_keys) || (is_shown && used_pad);

        if hands || !open.timer.wants_look(now, rules, in_front) {
            self.memory.clear();
            self.eyes.close();
        } else if let Some(picture) = self.eyes.look(open.window) {
            status.news = self.memory.look(picture);
        }
        status.is_moving = self.memory.is_moving();
        open.timer.tick(
            now,
            rules,
            Signs {
                in_front,
                hands,
                moving: status.is_moving,
            },
        );
        status.quiet = open.timer.quiet(now);
        status.phase = Some(open.timer.phase);
        status.game = Some(open.game.clone());
        status
    }

    /// The player pressed Press Pause or Unpause for the game that is open.
    pub fn hold(&mut self, now: Time, is_held: bool) {
        if let Some(open) = &mut self.open {
            open.timer.hold(now, is_held);
        }
    }

    fn path_of(&mut self, process: u32) -> Option<String> {
        match &self.seen {
            Some((before, path)) if *before == process => path.clone(),
            _ => {
                let path = path_of(process);
                self.seen = Some((process, path.clone()));
                path
            }
        }
    }

    fn is_game(&self, settings: &Settings, path: &str, key: &str) -> bool {
        match settings.games.get(key) {
            Some(choice) => choice.is_game,
            None => is_game_path(path) || self.known.contains(key),
        }
    }

    fn enter(
        &mut self,
        now: Time,
        settings: &Settings,
        path: &str,
        key: &str,
        process: u32,
        window: HWND,
    ) {
        self.hands.listen_to_pads(true);
        self.unknown = None;
        let game = Game {
            key: key.to_owned(),
            name: name_of(path, own_name(path).as_deref()),
            journal_id: None,
            rules: Rules::default(),
            opened_at: now,
        };
        self.open = Some(Open {
            game,
            process,
            window,
            timer: Timer::new(now, settings.starts),
        });
    }

    fn leave(&mut self, now: Time) -> Option<Closed> {
        let open = self.open.take()?;
        self.hands.listen_to_pads(false);
        self.memory.clear();
        self.eyes.close();
        Some(Closed {
            ended_at: open.timer.ended(now),
            key: open.game.key,
            journal_id: open.game.journal_id,
        })
    }
}

/// The desktop, the Start menu and the like, which nobody would call a game.
fn is_part_of_windows(key: &str) -> bool {
    key.contains(r"\windows\")
}
