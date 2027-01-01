//! Tries the voice on a PC: `cargo run --release --example say <folder> <speaker> <text file> <out.f32> [numbers of its finish]`.
//! Goes through the same functions as the app and prints the times of the words.

use std::ffi::{c_void, CStr, CString};
use std::time::Instant;

use pokka_voice::{pokka_close, pokka_open, pokka_say, PokkaFinish, PokkaWord};

struct Heard {
    begun: Instant,
    first: Option<f64>,
    samples: Vec<f32>,
    guesses: usize,
    behind: Vec<f64>,
    words: Vec<PokkaWord>,
}

extern "C" fn sound(samples: *const f32, count: usize, user: *mut c_void) -> bool {
    let heard = unsafe { &mut *user.cast::<Heard>() };
    heard
        .first
        .get_or_insert(heard.begun.elapsed().as_secs_f64());
    heard
        .samples
        .extend_from_slice(unsafe { std::slice::from_raw_parts(samples, count) });
    true
}

extern "C" fn words(
    found: *const PokkaWord,
    count: usize,
    first: usize,
    exact: bool,
    user: *mut c_void,
) {
    let heard = unsafe { &mut *user.cast::<Heard>() };
    let found = unsafe { std::slice::from_raw_parts(found, count) };
    if exact {
        assert_eq!(first, heard.words.len());
        heard.words.extend_from_slice(found);
    } else {
        heard.guesses += count;
        let now = heard.samples.len() as f64 / 24_000.0;
        heard.behind.extend(found.iter().map(|w| now - w.start));
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let text = std::fs::read_to_string(&args[3]).unwrap();
    // How much it varies, and then what PokkaFinish holds.
    let numbers: Vec<f64> = args[5..].iter().map(|one| one.parse().unwrap()).collect();
    let mut finish = PokkaFinish::default();
    if let [_, low_cut, low_cut_order, low_shelf, low_shelf_gain, comma_least, comma_most, stop_least, stop_most] =
        numbers[..]
    {
        finish = PokkaFinish {
            low_cut,
            low_cut_order,
            low_shelf,
            low_shelf_gain,
            comma_least,
            comma_most,
            stop_least,
            stop_most,
        };
    }
    let mut problem = [0 as std::ffi::c_char; 256];
    let c = |s: &str| CString::new(s).unwrap();
    unsafe {
        let begun = Instant::now();
        let pokka = pokka_open(c(&args[1]).as_ptr(), problem.as_mut_ptr());
        assert!(!pokka.is_null(), "{:?}", CStr::from_ptr(problem.as_ptr()));
        println!("open {:.2} s", begun.elapsed().as_secs_f64());
        let mut heard = Heard {
            begun: Instant::now(),
            first: None,
            samples: vec![],
            guesses: 0,
            behind: vec![],
            words: vec![],
        };
        let is_said = pokka_say(
            pokka,
            c(&args[2]).as_ptr(),
            c(&text).as_ptr(),
            numbers.first().map_or(0.0, |t| *t as f32),
            if numbers.len() == 9 {
                &finish
            } else {
                std::ptr::null()
            },
            sound,
            Some(words),
            (&mut heard as *mut Heard).cast(),
            problem.as_mut_ptr(),
        );
        assert!(is_said, "{:?}", CStr::from_ptr(problem.as_ptr()));
        let took = heard.begun.elapsed().as_secs_f64();
        let seconds = heard.samples.len() as f64 / 24_000.0;
        println!(
            "first {:.3} s, {took:.2} s for {seconds:.2} s of speech",
            heard.first.unwrap()
        );
        // How much sound was already given when a word's first time came.
        heard.behind.sort_by(f64::total_cmp);
        let behind = |part: f64| match heard.behind.len() {
            0 => 0.0,
            count => heard.behind[((count - 1) as f64 * part) as usize],
        };
        println!(
            "{} words, {} early, known {:.2} s after their sound, {:.2} s at most",
            heard.words.len(),
            heard.guesses,
            behind(0.5),
            behind(1.0)
        );
        let units: Vec<u16> = text.encode_utf16().collect();
        let mut before = 0.0;
        for word in &heard.words {
            assert!(
                word.start >= before - 0.001 && word.end >= word.start && word.end <= seconds + 0.1,
                "{word:?}"
            );
            before = word.start;
            println!(
                "{:.2} {:.2} {}",
                word.start,
                word.end,
                String::from_utf16_lossy(&units[word.from..word.to])
            );
        }
        let bytes: Vec<u8> = heard.samples.iter().flat_map(|s| s.to_le_bytes()).collect();
        std::fs::write(&args[4], bytes).unwrap();
        assert!(!pokka_say(
            pokka,
            c("nobody").as_ptr(),
            c("Hi.").as_ptr(),
            0.0,
            std::ptr::null(),
            sound,
            None,
            (&mut heard as *mut Heard).cast(),
            problem.as_mut_ptr()
        ));
        println!("an unknown speaker: {:?}", CStr::from_ptr(problem.as_ptr()));
        pokka_close(pokka);
    }
}
