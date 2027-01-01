//! Says a list of single words with several voices: `cargo run --release --example words <folder> <out folder> <list>`.
//! A line of the list is `speaker|text`. Prints how long each is and where its words are.
use std::io::Write;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let pokka = pokka_voice::Pokka::open(std::path::Path::new(&a[1])).unwrap();
    for (n, line) in std::fs::read_to_string(&a[3]).unwrap().lines().enumerate() {
        let (speaker, text) = line.split_once('|').unwrap();
        let (mut all, mut words) = (Vec::<f32>::new(), Vec::new());
        pokka
            .say(
                speaker,
                text,
                0.0,
                |p| {
                    all.extend_from_slice(p);
                    true
                },
                |w, _, exact| {
                    if exact {
                        words.extend(w.iter().map(|w| (w.start, w.end, w.from, w.to)))
                    }
                },
            )
            .unwrap();
        let bytes: Vec<u8> = all.iter().flat_map(|s| s.to_le_bytes()).collect();
        std::fs::File::create(format!("{}/{n}.f32", a[2]))
            .unwrap()
            .write_all(&bytes)
            .unwrap();
        println!(
            "{n}|{speaker}|{text}|{:.2}|{words:.2?}",
            all.len() as f64 / 24000.0
        );
    }
}
