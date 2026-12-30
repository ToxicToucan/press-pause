//! Whether the mouse, keyboard or a controller was used. Windows only says when, never which key, and
//! that is all this asks for.

use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use windows::Win32::Devices::HumanInterfaceDevice::{
    HIDP_CAPS, HIDP_STATUS_SUCCESS, HIDP_VALUE_CAPS, HidP_GetCaps, HidP_GetUsageValue,
    HidP_GetUsages, HidP_GetValueCaps, HidP_Input, HidP_MaxUsageListLength, PHIDP_PREPARSED_DATA,
};
use windows::Win32::Foundation::{ERROR_SUCCESS, HANDLE, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
use windows::Win32::UI::Input::XboxController::{XINPUT_STATE, XInputGetState};
use windows::Win32::UI::Input::{
    GetRawInputData, GetRawInputDeviceInfoW, HRAWINPUT, RAWINPUT, RAWINPUTDEVICE, RAWINPUTHEADER,
    RID_DEVICE_INFO, RID_INPUT, RIDEV_INPUTSINK, RIDI_DEVICEINFO, RIDI_PREPARSEDDATA, RIM_TYPEHID,
    RegisterRawInputDevices,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, HWND_MESSAGE, MSG,
    RegisterClassW, SetTimer, WINDOW_EX_STYLE, WINDOW_STYLE, WM_INPUT, WM_TIMER, WNDCLASSW,
};
use windows::core::w;

use crate::pads::{Before, Pad, from_middle, own_form};

pub struct Hands {
    last_input: u32,
    pads: Arc<PadFlags>,
}

#[derive(Default)]
struct PadFlags {
    /// Nobody listens to controllers while no game runs.
    is_wanted: AtomicBool,
    was_used: AtomicBool,
}

impl Hands {
    pub fn start() -> Self {
        let pads = Arc::new(PadFlags::default());
        let flags = pads.clone();
        thread::Builder::new()
            .name("controllers".into())
            .spawn(move || listen(flags))
            .expect("a thread for controllers");
        Hands {
            last_input: last_input(),
            pads,
        }
    }

    pub fn listen_to_pads(&self, is_wanted: bool) {
        self.pads.is_wanted.store(is_wanted, Ordering::Relaxed);
    }

    /// Whether the mouse or keyboard was used since the last time this was asked, in any window.
    pub fn used_keys(&mut self) -> bool {
        let now = last_input();
        std::mem::replace(&mut self.last_input, now) != now
    }

    /// Whether a controller was used since the last time this was asked.
    pub fn used_pad(&self) -> bool {
        self.pads.was_used.swap(false, Ordering::Relaxed)
    }
}

fn last_input() -> u32 {
    let mut info = LASTINPUTINFO {
        cbSize: size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    let _ = unsafe { GetLastInputInfo(&mut info) };
    info.dwTime
}

/// Each controller Windows told us about, by its handle.
struct Device {
    vendor: u16,
    /// A gamepad, whose sticks spring back. Levers and wheels don't.
    springs_back: bool,
    /// What Windows needs to read a report. Eight byte steps keep it lined up.
    about: Vec<u64>,
    axes: Vec<Axis>,
    before: Before,
    read_at: Instant,
}

struct Axis {
    usage: u16,
    low: i32,
    high: i32,
}

/// Reading more often only costs power. A quick tap of a button takes longer than this.
const PAUSE: Duration = Duration::from_millis(30);
const POLL_MS: u32 = 60;
/// Asking Windows for a controller that isn't there is slow.
const POLLS_BETWEEN_SEARCHES: u32 = 80;

const PAGE_DESKTOP: u16 = 0x01;
const PAGE_BUTTONS: u16 = 0x09;
const USAGE_JOYSTICK: u16 = 0x04;
const USAGE_GAMEPAD: u16 = 0x05;
const USAGE_MANY_AXES: u16 = 0x08;
const USAGE_X: u16 = 0x30;
const USAGE_Y: u16 = 0x31;
const USAGE_WHEEL: u16 = 0x38;
const USAGE_CROSS: u16 = 0x39;

struct Listener {
    flags: Arc<PadFlags>,
    devices: HashMap<isize, Option<Device>>,
    is_there: [bool; 4],
    polls: u32,
}

thread_local! {
    static LISTENER: RefCell<Option<Listener>> = const { RefCell::new(None) };
}

/// Runs a window nobody sees, which is how Windows hands over what controllers say while another
/// window is in front.
fn listen(flags: Arc<PadFlags>) {
    LISTENER.set(Some(Listener {
        flags,
        devices: HashMap::new(),
        is_there: [false; 4],
        polls: 0,
    }));
    unsafe {
        let Ok(module) = GetModuleHandleW(None) else {
            return;
        };
        let class = WNDCLASSW {
            lpfnWndProc: Some(on_message),
            hInstance: module.into(),
            lpszClassName: w!("PlayWatchControllers"),
            ..Default::default()
        };
        RegisterClassW(&class);
        let Ok(window) = CreateWindowExW(
            WINDOW_EX_STYLE(0),
            class.lpszClassName,
            w!(""),
            WINDOW_STYLE(0),
            0,
            0,
            0,
            0,
            Some(HWND_MESSAGE),
            None,
            Some(module.into()),
            None,
        ) else {
            return;
        };
        let kinds = [USAGE_JOYSTICK, USAGE_GAMEPAD, USAGE_MANY_AXES].map(|usage| RAWINPUTDEVICE {
            usUsagePage: PAGE_DESKTOP,
            usUsage: usage,
            dwFlags: RIDEV_INPUTSINK,
            hwndTarget: window,
        });
        let _ = RegisterRawInputDevices(&kinds, size_of::<RAWINPUTDEVICE>() as u32);
        SetTimer(Some(window), 1, POLL_MS, None);
        let mut message = MSG::default();
        while GetMessageW(&mut message, None, 0, 0).0 > 0 {
            DispatchMessageW(&message);
        }
    }
}

extern "system" fn on_message(window: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    if message == WM_INPUT || message == WM_TIMER {
        LISTENER.with_borrow_mut(|listener| {
            let Some(listener) = listener else { return };
            let flags = &listener.flags;
            // One touch a second is enough to know.
            if !flags.is_wanted.load(Ordering::Relaxed) || flags.was_used.load(Ordering::Relaxed) {
                return;
            }
            let is_used = if message == WM_TIMER {
                listener.poll()
            } else {
                listener.read(HRAWINPUT(l.0 as _))
            };
            if is_used {
                listener.flags.was_used.store(true, Ordering::Relaxed);
            }
        });
    }
    unsafe { DefWindowProcW(window, message, w, l) }
}

impl Listener {
    /// Xbox controllers, and those that Steam or a driver dresses up as one.
    fn poll(&mut self) -> bool {
        let searches = self.polls % POLLS_BETWEEN_SEARCHES == 0;
        self.polls = self.polls.wrapping_add(1);
        let mut is_used = false;
        for (index, is_there) in self.is_there.iter_mut().enumerate() {
            if !*is_there && !searches {
                continue;
            }
            let mut state = XINPUT_STATE::default();
            *is_there = unsafe { XInputGetState(index as u32, &mut state) } == ERROR_SUCCESS.0;
            if *is_there {
                let pad = state.Gamepad;
                let sticks = [pad.sThumbLX, pad.sThumbLY, pad.sThumbRX, pad.sThumbRY];
                is_used |= Pad {
                    sticks: sticks.map(|at| at as f32 / 32768.0).to_vec(),
                    triggers: vec![
                        pad.bLeftTrigger as f32 / 255.0,
                        pad.bRightTrigger as f32 / 255.0,
                    ],
                    pressed: pad.wButtons.0 != 0,
                }
                .is_used();
            }
        }
        is_used
    }

    fn read(&mut self, input: HRAWINPUT) -> bool {
        let mut size = 0;
        let header = size_of::<RAWINPUTHEADER>() as u32;
        unsafe { GetRawInputData(input, RID_INPUT, None, &mut size, header) };
        let mut data = vec![0u64; (size as usize).div_ceil(8)];
        let got = unsafe {
            GetRawInputData(
                input,
                RID_INPUT,
                Some(data.as_mut_ptr().cast()),
                &mut size,
                header,
            )
        };
        if got == 0 || got == u32::MAX || (got as usize) < size_of::<RAWINPUTHEADER>() + 8 {
            return false;
        }
        let raw = data.as_ptr().cast::<RAWINPUT>();
        let about = unsafe { (*raw).header };
        if about.dwType != RIM_TYPEHID.0 {
            return false;
        }
        let device = self
            .devices
            .entry(about.hDevice.0 as isize)
            .or_insert_with(|| Device::find(about.hDevice));
        let Some(device) = device
            .as_mut()
            .filter(|device| device.read_at.elapsed() >= PAUSE)
        else {
            return false;
        };
        device.read_at = Instant::now();
        let (length, count, start) = unsafe {
            let hid = &raw const (*raw).data.hid;
            (
                (*hid).dwSizeHid as usize,
                (*hid).dwCount as usize,
                (&raw const (*hid).bRawData).cast::<u8>(),
            )
        };
        // Never read past what Windows handed over.
        let room = got as usize - (start as usize - raw as usize).min(got as usize);
        if length == 0 || length * count > room {
            return false;
        }
        let reports = unsafe { std::slice::from_raw_parts(start, length * count) };
        reports
            .chunks_exact(length)
            .any(|report| device.is_used(report))
    }
}

impl Device {
    fn find(handle: HANDLE) -> Option<Self> {
        unsafe {
            let mut info = RID_DEVICE_INFO {
                cbSize: size_of::<RID_DEVICE_INFO>() as u32,
                ..Default::default()
            };
            let mut size = info.cbSize;
            let found = GetRawInputDeviceInfoW(
                Some(handle),
                RIDI_DEVICEINFO,
                Some((&raw mut info).cast()),
                &mut size,
            );
            if found == u32::MAX || info.dwType != RIM_TYPEHID {
                return None;
            }
            let hid = info.Anonymous.hid;

            let mut size = 0;
            GetRawInputDeviceInfoW(Some(handle), RIDI_PREPARSEDDATA, None, &mut size);
            let mut about = vec![0u64; (size as usize).div_ceil(8)];
            if about.is_empty()
                || GetRawInputDeviceInfoW(
                    Some(handle),
                    RIDI_PREPARSEDDATA,
                    Some(about.as_mut_ptr().cast()),
                    &mut size,
                ) == u32::MAX
            {
                return None;
            }
            let parsed = PHIDP_PREPARSED_DATA(about.as_ptr() as isize);
            let mut caps = HIDP_CAPS::default();
            if HidP_GetCaps(parsed, &mut caps) != HIDP_STATUS_SUCCESS {
                return None;
            }
            let mut count = caps.NumberInputValueCaps;
            let mut values = vec![HIDP_VALUE_CAPS::default(); count as usize];
            if count > 0
                && HidP_GetValueCaps(HidP_Input, values.as_mut_ptr(), &mut count, parsed)
                    != HIDP_STATUS_SUCCESS
            {
                count = 0;
            }
            let axes = values[..count as usize]
                .iter()
                .filter(|value| value.UsagePage == PAGE_DESKTOP)
                .map(|value| Axis {
                    // For a range this is its first, and controllers don't use ranges for axes.
                    usage: value.Anonymous.NotRange.Usage,
                    low: value.LogicalMin,
                    high: value.LogicalMax,
                })
                .filter(|axis| (USAGE_X..=USAGE_CROSS).contains(&axis.usage))
                .collect();
            Some(Device {
                vendor: hid.dwVendorId as u16,
                springs_back: hid.usUsage == USAGE_GAMEPAD,
                about,
                axes,
                before: Before::default(),
                read_at: Instant::now() - PAUSE,
            })
        }
    }

    fn is_used(&mut self, report: &[u8]) -> bool {
        if let Some(pad) = own_form(self.vendor, report) {
            return pad.is_used();
        }
        let parsed = PHIDP_PREPARSED_DATA(self.about.as_ptr() as isize);
        // Windows takes it as something it may write to, though it doesn't.
        let mut report = report.to_vec();
        unsafe {
            let mut count = HidP_MaxUsageListLength(HidP_Input, Some(PAGE_BUTTONS), parsed);
            let mut buttons = vec![0u16; count as usize];
            let read = HidP_GetUsages(
                HidP_Input,
                PAGE_BUTTONS,
                None,
                buttons.as_mut_ptr(),
                &mut count,
                parsed,
                &mut report,
            );
            // A report of another kind, such as one about the battery.
            if !buttons.is_empty() && read != HIDP_STATUS_SUCCESS {
                return false;
            }
            buttons.truncate(count as usize);
            buttons.sort_unstable();

            let mut values = Vec::new();
            let mut stick = Pad {
                pressed: !buttons.is_empty(),
                ..Default::default()
            };
            for axis in &self.axes {
                let mut value = 0;
                let read = HidP_GetUsageValue(
                    HidP_Input,
                    PAGE_DESKTOP,
                    None,
                    axis.usage,
                    &mut value,
                    parsed,
                    &report,
                );
                if read != HIDP_STATUS_SUCCESS {
                    continue;
                }
                match axis.usage {
                    USAGE_CROSS => {
                        let is_down = (axis.low..=axis.high).contains(&(value as i32));
                        stick.pressed |= is_down;
                        values.push(if is_down { value as f32 } else { -1.0 });
                    }
                    USAGE_WHEEL => {}
                    usage => {
                        let at = from_middle(value, axis.low, axis.high);
                        if usage == USAGE_X || usage == USAGE_Y {
                            stick.sticks.push(at);
                        }
                        values.push(at);
                    }
                }
            }
            let has_changed = self.before.has_changed(&values, &buttons);
            has_changed || (self.springs_back && stick.is_used())
        }
    }
}
