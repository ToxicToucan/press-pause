//! What is done to a whole line after it was said, for voices that ask for it: less rumble, and calmer
//! pauses. The times of the words move along.

use crate::PokkaWord;

const RATE: f64 = 24_000.0;

/// What a voice asks for. A zero leaves that part as it is.
#[repr(C)]
#[derive(Clone, Copy, Debug, Default)]
pub struct PokkaFinish {
    /// Takes out what is below this many hertz.
    pub low_cut: f64,
    pub low_cut_order: f64,
    /// Turns what is below this many hertz down by so many decibels, which is a number below zero.
    pub low_shelf: f64,
    pub low_shelf_gain: f64,
    /// The least and the most seconds of silence after a comma and after a sentence.
    pub comma_least: f64,
    pub comma_most: f64,
    pub stop_least: f64,
    pub stop_most: f64,
}

/// A Butterworth filter that runs forward and backward, so nothing is heard later than it was.
fn filter(sound: &[f32], is_high: bool, hertz: f64, order: usize) -> Vec<f32> {
    let k = (std::f64::consts::PI * hertz / RATE).tan();
    let mut steps: Vec<[f64; 5]> = Vec::new();
    for pair in 0..order / 2 {
        let angle = std::f64::consts::PI * (2 * pair + 1) as f64 / (2 * order) as f64;
        let damping = 2.0 * angle.sin() * k;
        let whole = 1.0 + damping + k * k;
        let (b0, b1) = if is_high {
            (1.0, -2.0)
        } else {
            (k * k, 2.0 * k * k)
        };
        steps.push([b0, b1, b0, 2.0 * (k * k - 1.0), 1.0 - damping + k * k].map(|one| one / whole));
    }
    if order % 2 == 1 {
        let (b0, b1) = if is_high { (1.0, -1.0) } else { (k, k) };
        steps.push([b0, b1, 0.0, k - 1.0, 0.0].map(|one| one / (1.0 + k)));
    }
    let mut out: Vec<f64> = sound.iter().map(|&one| one as f64).collect();
    for _ in 0..2 {
        for [b0, b1, b2, a1, a2] in &steps {
            let (mut x1, mut x2, mut y1, mut y2) = (0.0, 0.0, 0.0, 0.0);
            for one in &mut out {
                let x = *one;
                let y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
                (x2, x1, y2, y1) = (x1, x, y1, y);
                *one = y;
            }
        }
        out.reverse();
    }
    out.into_iter().map(|one| one as f32).collect()
}

/// A hundredth of a second.
const STEP: usize = 240;
/// Quieter than this is silence.
const QUIET: f32 = 0.006;

fn is_quiet(sound: &[f32], at: usize) -> (bool, f32) {
    let part = &sound[at..sound.len().min(at + STEP)];
    let loud = (part.iter().map(|one| one * one).sum::<f32>() / part.len().max(1) as f32).sqrt();
    (loud <= QUIET, loud)
}

/// The silence near a moment, in samples. When there is none, the quietest place near it.
fn silence(sound: &[f32], from: f64, to: f64) -> (usize, usize) {
    let near = 0.12;
    let first = ((from - near).max(0.0) * RATE) as usize / STEP * STEP;
    let last = sound.len().min(((to + near) * RATE) as usize);
    let Some((best, _)) = (first..last)
        .step_by(STEP)
        .map(|at| (at, is_quiet(sound, at).1))
        .min_by(|a, b| a.1.total_cmp(&b.1))
    else {
        return (sound.len(), sound.len());
    };
    if !is_quiet(sound, best).0 {
        let middle = sound.len().min(best + STEP / 2);
        return (middle, middle);
    }
    let (mut begin, mut end) = (best, best + STEP);
    while begin >= STEP && is_quiet(sound, begin - STEP).0 {
        begin -= STEP;
    }
    while end < sound.len() && is_quiet(sound, end).0 {
        end += STEP;
    }
    (begin, end.min(sound.len()))
}

enum Mark {
    None,
    Comma,
    Stop,
}

/// What stands between a word and the next one. "Mr." and "U.S." don't end a sentence.
fn mark(between: &str, word_length: usize, is_last: bool) -> Mark {
    if between.contains(['!', '?', '…']) || (between.contains('.') && (is_last || word_length > 3))
    {
        Mark::Stop
    } else if between.contains([',', ';', ':', '—', '–']) {
        Mark::Comma
    } else {
        Mark::None
    }
}

impl PokkaFinish {
    pub fn apply(
        &self,
        text: &str,
        sound: &[f32],
        words: &[PokkaWord],
    ) -> (Vec<f32>, Vec<PokkaWord>) {
        let mut clean = sound.to_vec();
        if self.low_cut > 0.0 {
            clean = filter(
                &clean,
                true,
                self.low_cut,
                self.low_cut_order.clamp(1.0, 8.0) as usize,
            );
        }
        if self.low_shelf > 0.0 && self.low_shelf_gain < 0.0 {
            let less = 1.0 - 10f32.powf(self.low_shelf_gain as f32 / 20.0);
            let low = filter(&clean, false, self.low_shelf, 2);
            clean
                .iter_mut()
                .zip(low)
                .for_each(|(one, low)| *one -= less * low);
        }
        self.pauses(text, &clean, words)
    }

    /// Keeps the silences after commas and sentences between the least and the most.
    fn pauses(&self, text: &str, sound: &[f32], words: &[PokkaWord]) -> (Vec<f32>, Vec<PokkaWord>) {
        let letters: Vec<u16> = text.encode_utf16().collect();
        let mut out = Vec::with_capacity(sound.len());
        let mut moved: Vec<PokkaWord> = words.to_vec();
        let mut done = 0;
        let mut later = 0.0;
        let mut heard = None;
        for (index, word) in words.iter().enumerate() {
            // After a pause the light waits until the word is heard.
            moved[index].start = heard.take().unwrap_or(word.start + later);
            moved[index].end = (word.end + later).max(moved[index].start);
            let next = words.get(index + 1);
            let until = next
                .map_or(letters.len(), |one| one.from)
                .min(letters.len());
            let between = String::from_utf16_lossy(&letters[word.to.min(until)..until]);
            let (least, most) = match mark(&between, word.to - word.from, next.is_none()) {
                Mark::Stop => (self.stop_least, self.stop_most),
                Mark::Comma => (self.comma_least, self.comma_most),
                Mark::None => continue,
            };
            if least <= 0.0 && most <= 0.0 {
                continue;
            }
            let end = sound.len() as f64 / RATE;
            let (from, to) = next.map_or((end, end), |one| (word.end.min(one.start), one.start));
            let (begin, finish) = silence(sound, from, to);
            if begin < done {
                continue;
            }
            let now = finish - begin;
            let mut wanted = now.max((least * RATE) as usize);
            if most > 0.0 {
                wanted = wanted.min((most.max(least) * RATE) as usize);
            }
            // Half of what stays on either side, so no breath is cut off.
            let kept = now.min(wanted);
            out.extend_from_slice(&sound[done..begin + kept / 2]);
            out.resize(out.len() + wanted - kept, 0.0);
            done = finish - (kept - kept / 2);
            later += (wanted as f64 - now as f64) / RATE;
            if next.is_some() {
                heard = Some(finish as f64 / RATE + later);
            }
        }
        out.extend_from_slice(&sound[done..]);
        (out, moved)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(hertz: f64, seconds: f64) -> Vec<f32> {
        (0..(seconds * RATE) as usize)
            .map(|at| (at as f64 * std::f64::consts::TAU * hertz / RATE).sin() as f32 * 0.25)
            .collect()
    }

    #[test]
    fn pauses_go_between_the_least_and_the_most() {
        let text = "One, two; Mr. Three? Four.";
        let words = [
            (0.0, 0.4, 0, 3),
            (0.5, 0.9, 5, 8),
            (1.9, 2.2, 10, 12),
            (2.3, 2.6, 14, 19),
            (3.4, 3.8, 21, 25),
        ]
        .map(|(start, end, from, to)| PokkaWord {
            start,
            end,
            from,
            to,
        });
        let mut sound = tone(440.0, 4.0);
        for (at, one) in sound.iter_mut().enumerate() {
            let now = at as f64 / RATE;
            if !words.iter().any(|w| now >= w.start && now < w.end) {
                *one = 0.0;
            }
        }
        let finish = PokkaFinish {
            comma_least: 0.25,
            comma_most: 0.4,
            stop_least: 0.75,
            stop_most: 1.0,
            ..Default::default()
        };
        let (out, moved) = finish.apply(text, &sound, &words);
        // Longer, shorter, left after "Mr.", and left because it is in between.
        for (index, gap) in [0.25, 0.4, 0.1, 0.8].into_iter().enumerate() {
            let begin = (moved[index + 1].start * RATE) as usize;
            let quiet = out[..begin - 24]
                .iter()
                .rev()
                .take_while(|one| one.abs() < 0.003)
                .count();
            assert!((quiet as f64 / RATE - gap).abs() < 0.03, "{index}: {quiet}");
            assert!(
                out[begin..begin + 480].iter().any(|one| one.abs() > 0.1),
                "{index}"
            );
        }
        assert!((out.len() as f64 / RATE - moved[4].end - 0.75).abs() < 0.03);
        assert_eq!(PokkaFinish::default().apply(text, &sound, &words).0, sound);
    }

    #[test]
    fn rumble_goes_and_the_voice_stays() {
        let finish = PokkaFinish {
            low_cut: 62.0,
            low_cut_order: 3.0,
            ..Default::default()
        };
        let left = |finish: &PokkaFinish, hertz: f64| {
            let (out, _) = finish.apply("", &tone(hertz, 2.0), &[]);
            out[RATE as usize / 2..RATE as usize]
                .iter()
                .fold(0f32, |a, b| a.max(b.abs()))
                / 0.25
        };
        assert!(left(&finish, 20.0) < 0.01);
        assert!((left(&finish, 62.0) - 0.5).abs() < 0.02);
        assert!((left(&finish, 1000.0) - 1.0).abs() < 0.01);
        let shelf = PokkaFinish {
            low_shelf: 135.0,
            low_shelf_gain: -3.0,
            ..Default::default()
        };
        assert!((left(&shelf, 30.0) - 0.708).abs() < 0.02);
        assert!((left(&shelf, 1000.0) - 1.0).abs() < 0.01);
    }
}
