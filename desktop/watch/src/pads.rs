//! Reads what a controller says, to tell a hand on it from one that lies on the table.
//!
//! Windows describes most controllers well enough to read their buttons and sticks. PlayStation and
//! Switch controllers change to a form of their own over Bluetooth or when a game asks for it, and
//! that is what `own_form` is for.

/// Sticks run from -1 to 1 and triggers from 0 to 1.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Pad {
    pub sticks: Vec<f32>,
    pub triggers: Vec<f32>,
    /// Any button or the cross is down.
    pub pressed: bool,
}

/// Worn sticks don't quite return to the middle.
const LOOSE_STICK: f32 = 0.3;
const LOOSE_TRIGGER: f32 = 0.15;

impl Pad {
    /// Holding a stick still counts, because that is how a long road is driven.
    pub fn is_used(&self) -> bool {
        self.pressed
            || self.sticks.iter().any(|at| at.abs() > LOOSE_STICK)
            || self.triggers.iter().any(|at| *at > LOOSE_TRIGGER)
    }
}

const SONY: u16 = 0x054c;
const NINTENDO: u16 = 0x057e;

/// Reads a report in the form a maker uses for itself. Null when it isn't one of those.
pub fn own_form(vendor: u16, report: &[u8]) -> Option<Pad> {
    match (vendor, *report.first()?) {
        // DualSense over Bluetooth.
        (SONY, 0x31) => sony(report.get(2..12)?, [0, 1, 2, 3], [4, 5], [7, 8, 9]),
        // DualShock 4 over Bluetooth.
        (SONY, 0x11) => sony(report.get(3..12)?, [0, 1, 2, 3], [7, 8], [4, 5, 6]),
        // Switch controllers, in every form with sticks.
        (NINTENDO, 0x30 | 0x31 | 0x21) => switch(report.get(3..12)?),
        _ => None,
    }
}

fn sony(body: &[u8], sticks: [usize; 4], triggers: [usize; 2], buttons: [usize; 3]) -> Option<Pad> {
    let [first, second, third] = buttons.map(|at| body[at]);
    Some(Pad {
        sticks: sticks.map(|at| (body[at] as f32 - 127.5) / 127.5).to_vec(),
        triggers: triggers.map(|at| body[at] as f32 / 255.0).to_vec(),
        // The low half of the first byte is the cross, where 8 means nothing. The third also holds a
        // counter on some, so only its lowest two bits are buttons.
        pressed: first & 0x0f < 8 || first & 0xf0 != 0 || second != 0 || third & 0x03 != 0,
    })
}

fn switch(body: &[u8]) -> Option<Pad> {
    let stick = |at: usize| {
        let (a, b, c) = (body[at] as u16, body[at + 1] as u16, body[at + 2] as u16);
        [a | (b & 0x0f) << 8, b >> 4 | c << 4]
    };
    let sticks = [stick(3), stick(6)]
        .concat()
        .into_iter()
        // A Joy-Con sends nothing for the stick it doesn't have.
        .filter(|at| *at != 0 && *at != 0xfff)
        // They reach about 1,500 to each side of the middle, which is a little different on each.
        .map(|at| (at as f32 - 2048.0) / 1500.0)
        .collect();
    // The highest bit of the middle byte says that it is in a grip.
    let pressed = body[0] != 0 || body[1] & 0x3f != 0 || body[2] & 0xcf != 0;
    Some(Pad {
        sticks,
        triggers: Vec::new(),
        pressed,
    })
}

/// What a controller that Windows describes said last, to see what moved. Levers and switches can rest
/// anywhere, so only a change says that a hand is on one.
#[derive(Default)]
pub struct Before {
    axes: Vec<f32>,
    buttons: Vec<u16>,
}

/// A stick that trembles moves less than this.
const TREMBLE: f32 = 0.08;

impl Before {
    /// Whether something moved since the last time this said so. The first report only says how it rests.
    pub fn has_changed(&mut self, axes: &[f32], buttons: &[u16]) -> bool {
        let is_first = self.axes.len() != axes.len();
        let has_changed = self.buttons != buttons
            || self
                .axes
                .iter()
                .zip(axes)
                .any(|(a, b)| (a - b).abs() > TREMBLE);
        if is_first || has_changed {
            self.axes = axes.to_vec();
            self.buttons = buttons.to_vec();
        }
        !is_first && has_changed
    }
}

/// Where a value lies between the lowest and the highest a controller names, from -1 to 1.
pub fn from_middle(value: u32, low: i32, high: i32) -> f32 {
    // Some name -1 as the highest, and mean all bits.
    let (low, high) = if high <= low {
        (0.0, 65535.0)
    } else {
        (low as f32, high as f32)
    };
    ((value as f32 - low) / (high - low) * 2.0 - 1.0).clamp(-1.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dual_sense(change: impl Fn(&mut [u8])) -> Pad {
        let mut report = vec![0u8; 78];
        report[0] = 0x31;
        report[2..6].copy_from_slice(&[128, 127, 130, 126]);
        // A counter that never stops, and a cross that isn't touched.
        report[8] = 77;
        report[9] = 0x08;
        change(&mut report);
        own_form(SONY, &report).unwrap()
    }

    #[test]
    fn a_dualsense_on_the_table_is_not_used() {
        assert!(!dual_sense(|_| {}).is_used());
        assert!(dual_sense(|report| report[2] = 255).is_used());
        assert!(dual_sense(|report| report[7] = 200).is_used());
        assert!(dual_sense(|report| report[9] = 0x28).is_used());
        assert!(dual_sense(|report| report[9] = 0x02).is_used());
        assert!(dual_sense(|report| report[10] = 1).is_used());
    }

    #[test]
    fn a_dualshock_counts_in_its_last_button_byte() {
        let mut report = vec![0u8; 78];
        report[0] = 0x11;
        report[3..7].copy_from_slice(&[128; 4]);
        report[7] = 0x08;
        report[9] = 0b1010_1000;
        assert!(!own_form(SONY, &report).unwrap().is_used());
        report[7] = 0x48;
        assert!(own_form(SONY, &report).unwrap().is_used());
    }

    #[test]
    fn a_switch_controller_packs_its_sticks() {
        let mut report = vec![0u8; 49];
        report[0] = 0x30;
        // Both sticks near 2048: 0x800, twelve bits each.
        report[6..12].copy_from_slice(&[0x00, 0x08, 0x80, 0x10, 0x08, 0x7f]);
        assert!(!own_form(NINTENDO, &report).unwrap().is_used());
        report[4] = 0x80;
        assert!(
            !own_form(NINTENDO, &report).unwrap().is_used(),
            "only in a grip"
        );
        report[3] = 0x08;
        assert!(own_form(NINTENDO, &report).unwrap().is_used());
        report[3] = 0;
        report[7] = 0x0c;
        assert!(own_form(NINTENDO, &report).unwrap().is_used());
    }

    #[test]
    fn others_are_left_to_windows() {
        assert_eq!(own_form(SONY, &[0x01; 64]), None);
        assert_eq!(own_form(0x045e, &[0x31; 64]), None);
        assert_eq!(own_form(SONY, &[]), None);
        assert_eq!(own_form(SONY, &[0x31, 0]), None);
    }

    #[test]
    fn a_lever_that_rests_anywhere_counts_only_when_it_moves() {
        let mut lever = Before::default();
        assert!(!lever.has_changed(&[0.7, 0.0], &[3]));
        assert!(!lever.has_changed(&[0.72, 0.05], &[3]));
        assert!(lever.has_changed(&[0.5, 0.0], &[3]));
        assert!(!lever.has_changed(&[0.5, 0.0], &[3]));
        assert!(lever.has_changed(&[0.5, 0.0], &[]));
    }

    #[test]
    fn finds_the_middle_of_any_stick() {
        assert!(from_middle(127, 0, 255).abs() < 0.01);
        assert!(from_middle(32767, 0, -1).abs() < 0.01);
        assert_eq!(from_middle(255, 0, 255), 1.0);
    }
}
