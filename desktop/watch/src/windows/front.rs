//! Which program is in front, and whether it still runs. It asks only for what every program may know
//! about another, and never opens a game's memory.

use windows::Win32::Foundation::{CloseHandle, HWND, STILL_ACTIVE};
use windows::Win32::Storage::FileSystem::{
    GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
};
use windows::Win32::System::Threading::{
    GetExitCodeProcess, OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    QueryFullProcessImageNameW,
};
use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
use windows::core::{HSTRING, PWSTR, w};

#[derive(Clone, Debug)]
pub struct Front {
    pub window: HWND,
    pub process: u32,
}

/// Null for a moment while Windows switches from one window to another.
pub fn front() -> Option<Front> {
    let window = unsafe { GetForegroundWindow() };
    if window.is_invalid() {
        return None;
    }
    let mut process = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&mut process)) };
    (process != 0).then_some(Front { window, process })
}

pub fn path_of(process: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process).ok()?;
        let mut text = vec![0u16; 1024];
        let mut length = text.len() as u32;
        let found = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(text.as_mut_ptr()),
            &mut length,
        );
        let _ = CloseHandle(handle);
        found.ok()?;
        Some(String::from_utf16_lossy(&text[..length as usize]))
    }
}

pub fn is_running(process: u32) -> bool {
    unsafe {
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process) else {
            return false;
        };
        let mut code = 0;
        let found = GetExitCodeProcess(handle, &mut code);
        let _ = CloseHandle(handle);
        found.is_ok() && code == STILL_ACTIVE.0 as u32
    }
}

/// What a program calls itself, from the details Windows shows for its file.
pub fn own_name(path: &str) -> Option<String> {
    unsafe {
        let path = HSTRING::from(path);
        let size = GetFileVersionInfoSizeW(&path, None);
        if size == 0 {
            return None;
        }
        let mut data = vec![0u8; size as usize];
        GetFileVersionInfoW(&path, None, size, data.as_mut_ptr().cast()).ok()?;
        let (mut found, mut length) = (std::ptr::null_mut(), 0);
        let languages = VerQueryValueW(
            data.as_ptr().cast(),
            w!("\\VarFileInfo\\Translation"),
            &mut found,
            &mut length,
        );
        let (language, page) = if languages.as_bool() && length >= 4 {
            let pair = found.cast::<u16>();
            (pair.read_unaligned(), pair.add(1).read_unaligned())
        } else {
            (0x0409, 0x04b0)
        };
        let key = HSTRING::from(format!(
            "\\StringFileInfo\\{language:04x}{page:04x}\\ProductName"
        ));
        if !VerQueryValueW(data.as_ptr().cast(), &key, &mut found, &mut length).as_bool()
            || length == 0
        {
            return None;
        }
        let text = std::slice::from_raw_parts(found.cast::<u16>(), length as usize);
        let name = String::from_utf16_lossy(text);
        let name = name.trim_matches(|sign: char| sign == '\0' || sign.is_whitespace());
        (!name.is_empty()).then(|| name.to_owned())
    }
}
