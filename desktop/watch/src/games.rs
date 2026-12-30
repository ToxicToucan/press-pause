//! Tells a game from any other program by where it is installed, and finds its name.

use std::fs;
use std::path::Path;

/// Folders that only hold games. In small letters.
const GAME_FOLDERS: &[&str] = &[
    r"\steamapps\common\",
    r"\epic games\",
    r"\gog galaxy\games\",
    r"\gog games\",
    r"\xboxgames\",
    r"\riot games\",
    r"\ea games\",
    r"\ubisoft game launcher\games\",
    r"\battle.net games\",
    r"\itch\apps\",
];

/// Folders beside the games that hold tools.
const TOOL_FOLDERS: &[&str] = &[
    r"\epic games\launcher\",
    r"\epic games\epic online services\",
    r"\riot games\riot client\",
    r"\steamapps\common\steamworks shared\",
    r"\steamapps\common\steamvr\",
    r"\steamapps\common\wallpaper_engine\",
];

/// Parts of a file name that belong to a helper of a game and not to the game.
const HELPERS: &[&str] = &[
    "crash",
    "launcher",
    "setup",
    "unins",
    "redist",
    "install",
    "updater",
    "anticheat",
    "easyanticheat",
    "battleye",
    "beservice",
    "webhelper",
    "cefprocess",
];

/// The folder a game is in and the name of that folder, for a path such as
/// `D:\SteamLibrary\steamapps\common\Hades\x64\Hades.exe`.
fn folder_of(path: &str) -> Option<(usize, &str)> {
    let small = path.to_ascii_lowercase();
    if TOOL_FOLDERS.iter().any(|folder| small.contains(folder)) {
        return None;
    }
    GAME_FOLDERS.iter().find_map(|folder| {
        let start = small.find(folder)? + folder.len();
        let length = path[start..].find('\\')?;
        Some((start, &path[start..start + length]))
    })
}

pub fn file_name(path: &str) -> &str {
    path.rsplit('\\').next().unwrap_or(path)
}

/// Whether a program is a game, judged only by its path.
pub fn is_game_path(path: &str) -> bool {
    let file = file_name(path).to_ascii_lowercase();
    folder_of(path).is_some() && !HELPERS.iter().any(|helper| file.contains(helper))
}

/// What Steam wrote about the game in that folder, in the small text files it keeps beside them.
fn steam_note(path: &str) -> Option<String> {
    let end = path.to_ascii_lowercase().find(r"\common\")?;
    let (_, folder) = folder_of(path)?;
    let notes = fs::read_dir(Path::new(&path[..end])).ok()?;
    notes
        .flatten()
        .filter(|note| {
            let name = note.file_name();
            let name = name.to_string_lossy();
            name.starts_with("appmanifest_") && name.ends_with(".acf")
        })
        .filter_map(|note| fs::read_to_string(note.path()).ok())
        .find(|text| value(text, "installdir").is_some_and(|dir| dir.eq_ignore_ascii_case(folder)))
}

/// The number Steam has for the game at `path`, which starts it with everything Steam does for it.
pub fn steam_number(path: &str) -> Option<String> {
    let number = value(&steam_note(path)?, "appid")?;
    (!number.is_empty() && number.bytes().all(|sign| sign.is_ascii_digit())).then_some(number)
}

/// Reads `"name"    "Hades"` out of a file of Steam's.
fn value(text: &str, key: &str) -> Option<String> {
    text.lines().find_map(|line| {
        let mut parts = line
            .trim()
            .split('"')
            .filter(|part| !part.trim().is_empty());
        (parts.next()? == key).then(|| parts.next().map(str::to_owned))?
    })
}

/// Signs such as ™ get in the way of finding the same game in the journal.
fn tidy(name: &str) -> String {
    let plain: String = name
        .chars()
        .filter(|sign| !matches!(sign, '™' | '®' | '©'))
        .collect();
    plain.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The name of the game at `path`. `own` is what the program calls itself, which can be the name of an
/// engine or nothing at all, so Steam and the folder come first.
pub fn name_of(path: &str, own: Option<&str>) -> String {
    let own = own.map(tidy).filter(|name| name.len() > 1);
    steam_note(path)
        .and_then(|text| value(&text, "name"))
        .map(|name| tidy(&name))
        .or_else(|| folder_of(path).map(|(_, folder)| tidy(folder)))
        .or(own)
        .unwrap_or_else(|| {
            let file = file_name(path);
            file.rsplit_once('.')
                .map_or(file, |(name, _)| name)
                .to_owned()
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_games_by_their_folder() {
        for path in [
            r"C:\Program Files (x86)\Steam\steamapps\common\Lantern Keep\LanternKeep.exe",
            r"D:\SteamLibrary\SteamApps\Common\Tide\bin\x64\tide.exe",
            r"C:\Program Files\Epic Games\MossRoad\MossRoad.exe",
            r"E:\XboxGames\Paper Moon\Content\game.exe",
        ] {
            assert!(is_game_path(path), "{path}");
        }
        for path in [
            r"C:\Windows\explorer.exe",
            r"C:\Program Files (x86)\Steam\steam.exe",
            r"C:\Program Files (x86)\Epic Games\Launcher\Portal\Binaries\Win64\EpicGamesLauncher.exe",
            r"D:\SteamLibrary\steamapps\common\Tide\CrashReporter.exe",
            r"D:\SteamLibrary\steamapps\common\Tide\TideLauncher.exe",
            r"D:\SteamLibrary\steamapps\common\wallpaper_engine\wallpaper64.exe",
            r"D:\SteamLibrary\steamapps\common\loose.exe",
        ] {
            assert!(!is_game_path(path), "{path}");
        }
    }

    #[test]
    fn takes_the_name_from_the_folder_then_from_the_program() {
        let path = r"E:\XboxGames\Paper  Moon™\Content\game.exe";
        assert_eq!(name_of(path, Some("Engine")), "Paper Moon");
        assert_eq!(
            name_of(r"C:\Games\pm.exe", Some("Paper Moon®")),
            "Paper Moon"
        );
        assert_eq!(name_of(r"C:\Games\pm.exe", Some(" ")), "pm");
    }

    #[test]
    fn reads_a_file_of_steam() {
        let text = "\"AppState\"\n{\n\t\"appid\"\t\t\"1\"\n\t\"name\"\t\t\"Lantern Keep\"\n\t\"installdir\"\t\t\"LK\"\n}";
        assert_eq!(value(text, "name").as_deref(), Some("Lantern Keep"));
        assert_eq!(value(text, "installdir").as_deref(), Some("LK"));
        assert_eq!(value(text, "appid").as_deref(), Some("1"));
        assert_eq!(value(text, "size"), None);
    }
}
