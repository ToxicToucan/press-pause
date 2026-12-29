//! A window that behaves like a game, to try the timer on a Windows machine without a real one.
//! `pretend-game scene:40 still:30 loop:40` shows each kind of picture for that many seconds and closes.

#[cfg(not(windows))]
fn main() {}

#[cfg(windows)]
fn main() {
    windows_game::run()
}

#[cfg(windows)]
mod windows_game {
    use std::time::{Duration, Instant};

    use windows::Win32::Foundation::{COLORREF, HWND, LPARAM, LRESULT, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        CreateSolidBrush, DeleteObject, FillRect, GetDC, ReleaseDC, ValidateRect,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::UI::WindowsAndMessaging::*;
    use windows::core::w;

    const COLUMNS: i32 = 16;
    const ROWS: i32 = 9;

    pub fn run() {
        let mut parts: Vec<(String, u64)> = std::env::args()
            .skip(1)
            .map(|part| {
                let (kind, seconds) = part.split_once(':').expect("kind:seconds");
                (kind.to_owned(), seconds.parse().expect("seconds"))
            })
            .collect();
        // Play in the journal opens it without a word.
        if parts.is_empty() {
            parts.push(("scene".to_owned(), 15));
        }
        unsafe {
            let module = GetModuleHandleW(None).unwrap();
            let class = WNDCLASSW {
                lpfnWndProc: Some(on_message),
                hInstance: module.into(),
                lpszClassName: w!("PretendGame"),
                ..Default::default()
            };
            RegisterClassW(&class);
            let window = CreateWindowExW(
                WS_EX_TOPMOST,
                class.lpszClassName,
                w!("Pretend Game"),
                WS_POPUP | WS_VISIBLE,
                0,
                0,
                GetSystemMetrics(SM_CXSCREEN),
                GetSystemMetrics(SM_CYSCREEN),
                None,
                None,
                Some(module.into()),
                None,
            )
            .unwrap();
            let _ = SetForegroundWindow(window);
            for (kind, seconds) in parts {
                let start = Instant::now();
                let mut frame = 0;
                while start.elapsed() < Duration::from_secs(seconds) {
                    let mut message = MSG::default();
                    while PeekMessageW(&mut message, None, 0, 0, PM_REMOVE).as_bool() {
                        DispatchMessageW(&message);
                    }
                    draw(window, |x, y| shade(&kind, frame, x, y));
                    frame += 1;
                    std::thread::sleep(Duration::from_millis(100));
                }
            }
        }
    }

    fn shade(kind: &str, frame: i32, x: i32, y: i32) -> u8 {
        let noise = |n: i32| {
            let mut n = (n as u32).wrapping_mul(2_654_435_761).wrapping_add(12_345);
            n ^= n >> 13;
            (n.wrapping_mul(1_274_126_177) >> 16) as u8
        };
        match kind {
            // A camera that flies over something new all the time.
            "scene" => noise((x + frame / 3) * 31 + y * 977),
            // A background that slides by and starts over every 4 seconds.
            "loop" => noise((x + frame / 5 % 8) % 8 * 31 + y * 977),
            _ => noise(x * 7 + y * 131),
        }
    }

    unsafe fn draw(window: HWND, shade: impl Fn(i32, i32) -> u8) {
        unsafe {
            let mut all = RECT::default();
            GetClientRect(window, &mut all).unwrap();
            let screen = GetDC(Some(window));
            for y in 0..ROWS {
                for x in 0..COLUMNS {
                    let light = shade(x, y) as u32;
                    let brush = CreateSolidBrush(COLORREF(light | light << 8 | light << 16));
                    let part = RECT {
                        left: x * all.right / COLUMNS,
                        top: y * all.bottom / ROWS,
                        right: (x + 1) * all.right / COLUMNS,
                        bottom: (y + 1) * all.bottom / ROWS,
                    };
                    FillRect(screen, &part, brush);
                    let _ = DeleteObject(brush.into());
                }
            }
            ReleaseDC(Some(window), screen);
            let _ = ValidateRect(Some(window), None);
        }
    }

    extern "system" fn on_message(window: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
        unsafe { DefWindowProcW(window, message, w, l) }
    }
}
