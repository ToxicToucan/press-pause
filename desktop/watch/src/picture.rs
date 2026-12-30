//! Tells a cutscene from a pause menu by how much the picture changes.
//!
//! Counting motion alone isn't enough, because many pause menus move: a blinking cursor, drifting
//! smoke, a slowly turning hero. But they do the same thing again and again, and a cutscene shows
//! something new. So each look at the screen is compared with the earlier ones, and only what hasn't
//! been seen since the player let go counts.

use std::collections::VecDeque;

/// The screen is made this small first. Text and faces are gone at this size.
pub const WIDTH: usize = 64;
pub const HEIGHT: usize = 36;
pub const CELLS: usize = WIDTH * HEIGHT;

/// How light each part of the picture is, from 0 to 255, row by row.
pub type Small = Vec<u8>;

/// A cell has changed when it is this much lighter or darker. Less is noise and film grain.
const CHANGED: i16 = 10;
/// The picture is new when at least this share of it is unlike anything before.
pub const NEW_SHARE: f32 = 0.04;
/// Looks to judge by, and how many of them have to be new. One jump, such as a menu that opens or
/// a background that swaps now and then, is not a cutscene.
const LAST: usize = 10;
const ENOUGH: usize = 4;
/// Looks this recent are left out of the comparison, or a camera that moves slowly would never be new.
const RECENT: usize = 3;
/// How many looks are kept to compare with, at one a second.
const KEPT: usize = 150;

#[derive(Default)]
pub struct Memory {
    seen: VecDeque<Small>,
    news: VecDeque<bool>,
}

impl Memory {
    /// Forgets every picture. Called as soon as the player touches anything.
    pub fn clear(&mut self) {
        self.seen.clear();
        self.news.clear();
    }

    /// Adds a look and returns which share of it is new, from 0 to 1. Null while there is nothing to
    /// compare with yet.
    pub fn look(&mut self, picture: Small) -> Option<f32> {
        let older = self.seen.len().saturating_sub(RECENT - 1);
        let share = self
            .seen
            .iter()
            .take(older)
            .map(|before| changed(before, &picture))
            .min_by(f32::total_cmp);
        if let Some(share) = share {
            self.news.push_back(share >= NEW_SHARE);
            if self.news.len() > LAST {
                self.news.pop_front();
            }
        }
        self.seen.push_back(picture);
        if self.seen.len() > KEPT {
            self.seen.pop_front();
        }
        share
    }

    /// Whether the last looks together say that something is being shown.
    pub fn is_moving(&self) -> bool {
        self.news.iter().filter(|is_new| **is_new).count() >= ENOUGH
    }
}

fn changed(before: &[u8], after: &[u8]) -> f32 {
    let count = before
        .iter()
        .zip(after)
        .filter(|(a, b)| (**a as i16 - **b as i16).abs() > CHANGED)
        .count();
    count as f32 / after.len().max(1) as f32
}

/// Makes a picture of any size small. `pixels` has four bytes each, blue first, and every row takes
/// `stride` bytes.
pub fn shrink(pixels: &[u8], width: usize, height: usize, stride: usize) -> Small {
    let mut small = Vec::with_capacity(CELLS);
    for y in 0..HEIGHT {
        for x in 0..WIDTH {
            let (left, right) = span(x, WIDTH, width);
            let (top, bottom) = span(y, HEIGHT, height);
            let (mut sum, mut count) = (0u32, 0u32);
            for row in top..bottom {
                for column in left..right {
                    let at = row * stride + column * 4;
                    let Some(&[b, g, r]) =
                        pixels.get(at..at + 3).and_then(|p| p.first_chunk::<3>())
                    else {
                        continue;
                    };
                    sum += (b as u32 * 29 + g as u32 * 150 + r as u32 * 77) >> 8;
                    count += 1;
                }
            }
            small.push((sum / count.max(1)) as u8);
        }
    }
    small
}

fn span(at: usize, of: usize, size: usize) -> (usize, usize) {
    let start = at * size / of;
    (start, ((at + 1) * size / of).max(start + 1))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Always the same made-up numbers.
    fn noise(seed: usize) -> u8 {
        let mut n = (seed as u32)
            .wrapping_mul(2_654_435_761)
            .wrapping_add(12_345);
        n ^= n >> 13;
        n = n.wrapping_mul(1_274_126_177);
        (n >> 16) as u8
    }

    fn draw(cell: impl Fn(usize, usize) -> u8) -> Small {
        (0..CELLS).map(|at| cell(at % WIDTH, at / WIDTH)).collect()
    }

    /// Seconds out of a minute, after the first fifteen, in which it counts as moving.
    fn moving_seconds(scene: impl Fn(usize) -> Small) -> usize {
        let mut memory = Memory::default();
        (0..75)
            .filter(|&second| {
                memory.look(scene(second));
                second >= 15 && memory.is_moving()
            })
            .count()
    }

    #[test]
    fn a_still_menu_is_not_moving() {
        assert_eq!(moving_seconds(|_| draw(|x, y| noise(x + y * 64))), 0);
    }

    #[test]
    fn a_blinking_cursor_and_a_ticking_clock_are_not_moving() {
        let scene = |second: usize| {
            draw(|x, y| match (x, y) {
                (4..7, 10) => (second % 2 * 255) as u8,
                (58..62, 2) => noise(second * 7 + x),
                _ => 40,
            })
        };
        assert_eq!(moving_seconds(scene), 0);
    }

    #[test]
    fn a_menu_that_moves_in_a_loop_stops_counting_once_it_repeats() {
        // A background that slides by and starts over every 12 seconds.
        let scene =
            |second: usize| draw(|x, y| noise((x + second % 12 * 5) % 60 / 6 + y / 6 * 100));
        assert!(moving_seconds(scene) <= 10, "{}", moving_seconds(scene));
    }

    #[test]
    fn a_background_that_swaps_now_and_then_is_not_moving() {
        let scene = |second: usize| draw(|x, y| noise(x / 8 + y / 8 * 100 + second / 12 * 5000));
        assert_eq!(moving_seconds(scene), 0);
    }

    #[test]
    fn film_grain_over_a_still_picture_is_not_moving() {
        let scene = |second: usize| draw(|x, y| 100 + noise(x + y * 64 + second * 9000) % 8);
        assert_eq!(moving_seconds(scene), 0);
    }

    #[test]
    fn an_action_scene_is_moving_all_the_time() {
        let scene = |second: usize| draw(|x, y| noise(x / 6 + y / 6 * 100 + second * 5000));
        assert_eq!(moving_seconds(scene), 60);
    }

    #[test]
    fn a_camera_that_moves_slowly_over_a_landscape_is_moving() {
        // Soft hills, two cells a second.
        let scene = |second: usize| {
            draw(|x, y| {
                let at = (x + second * 2) as f32;
                let hill = 18.0 + 7.0 * (at / 9.0).sin() + 5.0 * (at / 23.0).cos();
                if (y as f32) < hill { 170 } else { 60 }
            })
        };
        assert!(moving_seconds(scene) >= 55, "{}", moving_seconds(scene));
    }

    #[test]
    fn two_people_who_talk_with_new_shots_now_and_then_are_moving() {
        // A new shot every 6 seconds, and in between only the face and the shoulders move.
        let scene = |second: usize| {
            draw(|x, y| {
                let shot = second / 6;
                if (24..44).contains(&x) && (6..30).contains(&y) {
                    noise(x / 4 + y / 4 * 50 + second * 700)
                } else {
                    noise(x / 10 + y / 10 * 100 + shot * 5000)
                }
            })
        };
        assert!(moving_seconds(scene) >= 55, "{}", moving_seconds(scene));
    }

    #[test]
    fn touching_something_starts_over() {
        let mut memory = Memory::default();
        for second in 0..20 {
            memory.look(draw(|x, y| noise(x / 6 + y / 6 * 100 + second * 5000)));
        }
        assert!(memory.is_moving());
        memory.clear();
        assert!(!memory.is_moving());
        assert_eq!(memory.look(vec![0; CELLS]), None);
    }

    #[test]
    fn shrinks_any_size() {
        // The left half is white, with four bytes to spare at the end of each row.
        let (width, height, stride) = (200, 100, 804);
        let pixels: Vec<u8> = (0..height * stride)
            .map(|at| if at % stride < width * 2 { 255 } else { 0 })
            .collect();
        let small = shrink(&pixels, width, height, stride);
        assert_eq!(small.len(), CELLS);
        assert_eq!((small[0], small[WIDTH - 1]), (255, 0));
        // Smaller than the result, which must not divide by nothing.
        assert_eq!(shrink(&[9; 16], 2, 2, 8).len(), CELLS);
    }
}
