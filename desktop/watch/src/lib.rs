//! Notices a running game and whether someone is playing it.
//!
//! It only ever looks from the outside: which window is in front, whether the mouse, keyboard or
//! controller was used, and how much the picture changes. It never opens a game's memory, never puts
//! code into it, and never learns which keys were pressed. Tiny gray copies of the picture stay in
//! memory for a minute or two and are never saved or sent.
//!
//! - `rules` decides when the timer runs. It knows nothing about Windows, so its tests run anywhere.
//! - `picture` tells a cutscene from a pause menu.
//! - `games` tells a game from any other program, and finds its name.
//! - `pads` reads what a controller says.
//! - `windows` has everything that asks Windows for something.

pub mod games;
pub mod pads;
pub mod picture;
pub mod rules;
#[cfg(windows)]
pub mod windows;
