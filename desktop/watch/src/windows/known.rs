//! The games Windows itself knows, which it keeps for its Game Bar.

use std::collections::HashSet;

use windows::Win32::Foundation::ERROR_SUCCESS;
use windows::Win32::System::Registry::{
    HKEY, HKEY_CURRENT_USER, KEY_READ, RRF_RT_REG_SZ, RegCloseKey, RegEnumKeyExW, RegGetValueW,
    RegOpenKeyExW,
};
use windows::core::{HSTRING, PWSTR, w};

/// Their paths in small letters. Empty when Windows keeps no such list.
pub fn games_of_windows() -> HashSet<String> {
    let mut paths = HashSet::new();
    unsafe {
        let mut list = HKEY::default();
        let place = w!("System\\GameConfigStore\\Children");
        if RegOpenKeyExW(HKEY_CURRENT_USER, place, None, KEY_READ, &mut list) != ERROR_SUCCESS {
            return paths;
        }
        for index in 0.. {
            let mut name = [0u16; 256];
            let mut length = name.len() as u32;
            let found = RegEnumKeyExW(
                list,
                index,
                Some(PWSTR(name.as_mut_ptr())),
                &mut length,
                None,
                None,
                None,
                None,
            );
            if found != ERROR_SUCCESS {
                break;
            }
            let child = HSTRING::from_wide(&name[..length as usize]);
            let mut path = [0u16; 1024];
            let mut size = size_of_val(&path) as u32;
            let read = RegGetValueW(
                list,
                &child,
                w!("MatchedExeFullPath"),
                RRF_RT_REG_SZ,
                None,
                Some(path.as_mut_ptr().cast()),
                Some(&mut size),
            );
            if read == ERROR_SUCCESS {
                let text = String::from_utf16_lossy(&path[..size as usize / 2]);
                paths.insert(text.trim_end_matches('\0').to_lowercase());
            }
        }
        let _ = RegCloseKey(list);
    }
    paths
}
