//! Decides when the timer runs. It is asked once a second and knows nothing about Windows.

use serde::{Deserialize, Serialize};

/// Milliseconds since 1970, by the clock of the PC.
pub type Time = i64;

const SECOND: Time = 1000;
const MINUTE: Time = 60 * SECOND;

/// What was there in the last second.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Signs {
    /// The game's window is the one in front.
    pub in_front: bool,
    /// The mouse, keyboard or a controller was used for the game.
    pub hands: bool,
    /// The picture shows something new, such as a cutscene.
    pub moving: bool,
}

/// Why the timer stopped by itself.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Why {
    /// Nothing was touched and the picture stayed as it was.
    Still,
    /// Another window was in front.
    Away,
    /// The PC was asleep.
    Asleep,
    /// The picture kept moving for very long and nobody touched anything.
    Long,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "is", rename_all = "camelCase")]
pub enum Phase {
    Playing {
        since: Time,
    },
    /// `since` is when playing really ended, which is before the wait.
    Paused {
        since: Time,
        why: Why,
    },
    /// The player paused it, so only the player starts it again.
    Held {
        since: Time,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Rules {
    /// How long nothing has to happen before the timer pauses, in seconds.
    pub wait: u32,
    /// Whether a moving picture keeps it running.
    pub looks: bool,
}

impl Default for Rules {
    fn default() -> Self {
        Rules {
            wait: 60,
            looks: true,
        }
    }
}

/// A demo that plays by itself on a title screen moves all night.
const LONGEST_SCENE: Time = 45 * MINUTE;
/// Asked every second. If that long passes without it, the PC was asleep.
const ASLEEP: Time = 20 * SECOND;
/// Looking starts this long after the last touch, so nothing is captured while someone plays.
const LOOK_AFTER: Time = 5 * SECOND;

/// The timer of one game, from when it opens until it closes.
#[derive(Debug)]
pub struct Timer {
    pub phase: Phase,
    asked: Time,
    /// The last time anything said that someone is playing.
    sign: Time,
    touched: Time,
    was_in_front: Time,
}

impl Timer {
    /// `starts` is false for players who want to tap Start session themselves.
    pub fn new(now: Time, starts: bool) -> Self {
        let phase = if starts {
            Phase::Playing { since: now }
        } else {
            Phase::Held { since: now }
        };
        Timer {
            phase,
            asked: now,
            sign: now,
            touched: now,
            was_in_front: now,
        }
    }

    /// Whether it is worth looking at the picture now.
    pub fn wants_look(&self, now: Time, rules: Rules, in_front: bool) -> bool {
        rules.looks
            && in_front
            && matches!(self.phase, Phase::Playing { .. })
            && now - self.touched >= LOOK_AFTER
    }

    /// Seconds without any sign of someone playing.
    pub fn quiet(&self, now: Time) -> u32 {
        ((now - self.sign).max(0) / SECOND) as u32
    }

    pub fn tick(&mut self, now: Time, rules: Rules, signs: Signs) {
        let before = std::mem::replace(&mut self.asked, now);
        let gap = now - before;
        if gap < 0 {
            // The clock was set back. Everything known is about a time that hasn't come yet.
            self.sign = now;
            self.touched = now;
            self.was_in_front = now;
            match &mut self.phase {
                Phase::Playing { since } | Phase::Paused { since, .. } | Phase::Held { since } => {
                    *since = (*since).min(now);
                }
            }
        } else if gap > ASLEEP {
            if let Phase::Playing { since } = self.phase {
                self.phase = Phase::Paused {
                    since: before.max(since),
                    why: Why::Asleep,
                };
            }
        }

        if signs.in_front {
            self.was_in_front = now;
        }
        if signs.hands {
            self.touched = now;
        }
        let is_shown = signs.moving && rules.looks && signs.in_front;
        if signs.hands || (is_shown && now - self.touched < LONGEST_SCENE) {
            self.sign = now;
        }

        match self.phase {
            Phase::Playing { since } => {
                if now - self.sign < Time::from(rules.wait) * SECOND {
                    return;
                }
                let why = if is_shown {
                    Why::Long
                } else if self.was_in_front <= self.sign && !signs.in_front {
                    Why::Away
                } else {
                    Why::Still
                };
                self.phase = Phase::Paused {
                    since: self.sign.max(since),
                    why,
                };
            }
            // Only a touch starts it again. A picture that moves can be the menu.
            Phase::Paused { .. } if signs.hands => self.phase = Phase::Playing { since: now },
            Phase::Paused { .. } | Phase::Held { .. } => {}
        }
    }

    /// The player pressed Press Pause or Unpause.
    pub fn hold(&mut self, now: Time, is_held: bool) {
        self.asked = now;
        self.phase = match (is_held, self.phase) {
            (true, Phase::Held { since }) => Phase::Held { since },
            (true, _) => Phase::Held { since: now },
            (false, Phase::Playing { since }) => Phase::Playing { since },
            (false, _) => {
                self.sign = now;
                self.touched = now;
                Phase::Playing { since: now }
            }
        };
    }

    /// When playing ended, for a game that closed now.
    pub fn ended(&self, now: Time) -> Time {
        match self.phase {
            Phase::Playing { .. } => now,
            Phase::Paused { since, .. } | Phase::Held { since } => since,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PLAYS: Signs = Signs {
        in_front: true,
        hands: true,
        moving: false,
    };
    const STILL: Signs = Signs {
        in_front: true,
        hands: false,
        moving: false,
    };
    const SCENE: Signs = Signs {
        in_front: true,
        hands: false,
        moving: true,
    };
    const AWAY: Signs = Signs {
        in_front: false,
        hands: false,
        moving: false,
    };

    struct Try {
        timer: Timer,
        now: Time,
        rules: Rules,
    }

    impl Try {
        fn new() -> Self {
            Try {
                timer: Timer::new(0, true),
                now: 0,
                rules: Rules::default(),
            }
        }
        fn pass(&mut self, seconds: Time, signs: Signs) -> &mut Self {
            for _ in 0..seconds {
                self.now += SECOND;
                self.timer.tick(self.now, self.rules, signs);
            }
            self
        }
        fn is_playing(&self) -> bool {
            matches!(self.timer.phase, Phase::Playing { .. })
        }
    }

    #[test]
    fn pauses_after_a_minute_and_leaves_that_minute_out() {
        let mut game = Try::new();
        game.pass(100, PLAYS).pass(59, STILL);
        assert!(game.is_playing());
        game.pass(1, STILL);
        assert_eq!(
            game.timer.phase,
            Phase::Paused {
                since: 100_000,
                why: Why::Still
            }
        );
    }

    #[test]
    fn a_touch_starts_it_again() {
        let mut game = Try::new();
        game.pass(10, PLAYS).pass(300, STILL).pass(1, PLAYS);
        assert_eq!(game.timer.phase, Phase::Playing { since: 311_000 });
    }

    #[test]
    fn a_cutscene_keeps_it_running_and_the_menu_after_it_does_not() {
        let mut game = Try::new();
        game.pass(10, PLAYS).pass(600, SCENE);
        assert_eq!(game.timer.phase, Phase::Playing { since: 0 });
        game.pass(60, STILL);
        assert_eq!(
            game.timer.phase,
            Phase::Paused {
                since: 610_000,
                why: Why::Still
            }
        );
    }

    #[test]
    fn a_moving_picture_never_starts_it_again() {
        let mut game = Try::new();
        game.pass(10, PLAYS).pass(100, STILL).pass(100, SCENE);
        assert!(!game.is_playing());
    }

    #[test]
    fn a_player_can_turn_looking_off() {
        let mut game = Try::new();
        game.rules.looks = false;
        game.pass(10, PLAYS).pass(60, SCENE);
        assert!(!game.is_playing());
        assert!(!game.timer.wants_look(game.now, game.rules, true));
    }

    #[test]
    fn a_demo_that_runs_all_night_does_not_count_all_night() {
        let mut game = Try::new();
        game.pass(10, PLAYS).pass(8 * 3600, SCENE);
        let Phase::Paused { since, why } = game.timer.phase else {
            panic!("still on")
        };
        assert_eq!(why, Why::Long);
        assert!((44 * MINUTE..=46 * MINUTE).contains(&since), "{since}");
    }

    #[test]
    fn another_window_pauses_it_after_the_same_wait() {
        let mut game = Try::new();
        game.pass(10, PLAYS).pass(30, AWAY).pass(1, PLAYS);
        assert_eq!(game.timer.phase, Phase::Playing { since: 0 });
        game.pass(60, AWAY);
        assert_eq!(
            game.timer.phase,
            Phase::Paused {
                since: 41_000,
                why: Why::Away
            }
        );
    }

    #[test]
    fn each_game_can_wait_longer() {
        let mut game = Try::new();
        game.rules.wait = 300;
        game.pass(10, PLAYS).pass(299, STILL);
        assert!(game.is_playing());
        game.pass(1, STILL);
        assert!(!game.is_playing());
    }

    #[test]
    fn sleep_never_counts_even_when_it_ends_with_a_touch() {
        let mut game = Try::new();
        game.pass(10, PLAYS);
        game.now += 8 * 3600 * SECOND;
        game.timer.tick(game.now, game.rules, STILL);
        assert_eq!(
            game.timer.phase,
            Phase::Paused {
                since: 10_000,
                why: Why::Asleep
            }
        );
        game.pass(1, PLAYS);
        assert_eq!(game.timer.phase, Phase::Playing { since: game.now });
    }

    #[test]
    fn what_the_player_paused_stays_paused() {
        let mut game = Try::new();
        game.pass(10, PLAYS);
        game.timer.hold(game.now, true);
        game.pass(20, PLAYS);
        assert_eq!(game.timer.phase, Phase::Held { since: 10_000 });
        assert_eq!(game.timer.ended(game.now), 10_000);
        game.timer.hold(game.now, false);
        assert_eq!(game.timer.phase, Phase::Playing { since: 30_000 });
        // The wait starts over too.
        game.pass(59, STILL);
        assert!(game.is_playing());
    }

    #[test]
    fn a_clock_that_is_set_back_breaks_nothing() {
        let mut game = Try::new();
        game.now = 7_200_000;
        game.timer = Timer::new(game.now, true);
        game.pass(10, PLAYS);
        game.now -= 3_600_000;
        game.pass(5, PLAYS);
        assert_eq!(game.timer.phase, Phase::Playing { since: 3_611_000 });
        game.pass(60, STILL);
        assert!(!game.is_playing());
    }

    #[test]
    fn looks_only_after_the_hands_are_off() {
        let mut game = Try::new();
        game.pass(10, PLAYS);
        assert!(!game.timer.wants_look(game.now, game.rules, true));
        game.pass(5, STILL);
        assert!(game.timer.wants_look(game.now, game.rules, true));
        assert!(!game.timer.wants_look(game.now, game.rules, false));
    }

    #[test]
    fn waits_for_a_tap_when_the_player_wants_that() {
        let mut timer = Timer::new(5, false);
        timer.tick(1005, Rules::default(), PLAYS);
        assert_eq!(timer.phase, Phase::Held { since: 5 });
    }
}
