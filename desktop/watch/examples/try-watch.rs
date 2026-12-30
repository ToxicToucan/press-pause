//! Watches the pretend game on a real Windows machine and fails when the timer gets something wrong.
//! `try-watch path\to\pretend-game.exe`

#[cfg(not(windows))]
fn main() {}

#[cfg(windows)]
fn main() {
    attempt::run()
}

#[cfg(windows)]
mod attempt {
    use std::fs;
    use std::path::Path;
    use std::process::Command;
    use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

    use play_watch::rules::{Phase, Rules, Why};
    use play_watch::windows::{Choice, Settings, Status, Watch};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_MOVE, MOUSEINPUT, SendInput,
    };

    fn now() -> i64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis() as i64
    }

    fn touch(way: i32) {
        let mi = MOUSEINPUT {
            dx: way,
            dy: way,
            dwFlags: MOUSEEVENTF_MOVE,
            ..Default::default()
        };
        let input = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 { mi },
        };
        unsafe { SendInput(&[input], size_of::<INPUT>() as i32) };
    }

    pub fn run() {
        let game = std::env::args().nth(1).expect("the pretend game");
        // The folders Steam has, so it is found the way a real game is.
        let steam = std::env::temp_dir().join("PlayWatch").join("steamapps");
        let folder = steam.join("common").join("PG");
        fs::create_dir_all(&folder).unwrap();
        let path = folder.join("pretend.exe");
        fs::copy(Path::new(&game), &path).unwrap();
        fs::write(
            steam.join("appmanifest_1.acf"),
            "\"AppState\"\n{\n\t\"name\"\t\t\"Pretend Game™\"\n\t\"installdir\"\t\t\"PG\"\n}\n",
        )
        .unwrap();

        let rules = Rules {
            wait: 12,
            looks: true,
        };
        let choice = Choice {
            name: "Pretend Game".into(),
            is_game: true,
            rules,
            journal_id: None,
        };
        let mut settings = Settings::default();
        let mut watch = Watch::new();
        assert_eq!(watch.look(now(), &settings).game, None, "nothing runs yet");

        let mut child = Command::new(&path)
            .args(["scene:40", "still:32", "loop:43"])
            .spawn()
            .unwrap();
        let start = Instant::now();
        let mut said: Vec<(u64, Status)> = Vec::new();
        for second in 1..=122u64 {
            std::thread::sleep(
                (start + Duration::from_secs(second)).saturating_duration_since(Instant::now()),
            );
            // Hands on for the first seconds, once in the still menu and once in the moving one.
            if matches!(second, 1..=4 | 64 | 74) {
                touch(if second % 2 == 0 { 9 } else { -9 });
                std::thread::sleep(Duration::from_millis(50));
            }
            let asked = Instant::now();
            let status = watch.look(now(), &settings);
            let took = asked.elapsed();
            println!(
                "{second:3} s  {:?}  quiet {:2}  new {}  moving {}  took {took:.1?}",
                status.phase,
                status.quiet,
                status
                    .news
                    .map_or("-".into(), |share| format!("{:.0}%", share * 100.0)),
                status.is_moving,
            );
            if let Some(found) = &status.game {
                if settings.games.is_empty() {
                    assert_eq!(found.name, "Pretend Game");
                    settings.games.insert(found.key.clone(), choice.clone());
                }
            }
            said.push((second, status));
        }
        child.wait().unwrap();

        let at = |second: u64| &said[second as usize - 1].1;
        let is_playing = |second| matches!(at(second).phase, Some(Phase::Playing { .. }));
        let is_still = |second| {
            matches!(
                at(second).phase,
                Some(Phase::Paused {
                    why: Why::Still,
                    ..
                })
            )
        };
        assert!(
            (5..=40).all(is_playing),
            "a cutscene without a touch keeps it running"
        );
        assert!(
            said[6..38].iter().any(|(_, status)| status.news.is_some()),
            "it can see the screen"
        );
        assert!(is_still(62), "a still menu pauses it");
        assert!(is_playing(65) && is_playing(75), "a touch starts it again");
        assert!(is_still(112), "a menu that repeats itself pauses it");
        let closed = said
            .iter()
            .find_map(|(_, status)| status.closed.clone())
            .expect("the game closed");
        let Some(Phase::Paused { since, .. }) = at(112).phase else {
            unreachable!()
        };
        assert_eq!(closed.ended_at, since, "time after the pause is left out");
        println!("Everything as it should be.");
        println!("{}", serde_json::to_string(at(20)).unwrap());
    }
}
