//! Takes a look at the game's part of the screen and makes it 64 by 36 gray dots at once.
//!
//! Windows hands over what the screen shows, the same way recording programs get it, so the game isn't
//! touched. The graphics card makes the picture small, so hardly anything has to be copied. Where that
//! isn't possible, an older and slower way does the same.

use windows::Win32::Foundation::{HMODULE, HWND, POINT, RECT};
use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE_UNKNOWN, D3D11_SRV_DIMENSION_TEXTURE2D};
use windows::Win32::Graphics::Direct3D11::*;
use windows::Win32::Graphics::Dxgi::Common::{
    DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_MODE_ROTATION_IDENTITY, DXGI_MODE_ROTATION_UNSPECIFIED,
    DXGI_SAMPLE_DESC,
};
use windows::Win32::Graphics::Dxgi::*;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::WindowsAndMessaging::{GetClientRect, IsIconic};
use windows::core::{Interface, Result};

use crate::picture::{HEIGHT, Small, WIDTH, shrink};

#[derive(Default)]
pub struct Eyes {
    screen: Option<Screen>,
    last: Option<(RECT, Small)>,
    /// The fast way failed on this screen, so it isn't tried again every second.
    failed_on: Option<HMONITOR>,
}

impl Eyes {
    /// Lets go of the screen. While nobody looks, nothing is captured.
    pub fn close(&mut self) {
        *self = Eyes::default();
    }

    /// Null when there is nothing to see, such as a game that is minimized.
    pub fn look(&mut self, window: HWND) -> Option<Small> {
        if unsafe { IsIconic(window) }.as_bool() {
            return None;
        }
        let monitor = unsafe { MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST) };
        let part = visible_part(window, monitor)?;
        if self.failed_on != Some(monitor) {
            // Windows takes the screen away when the resolution changes. A second try gets it back.
            for _ in 0..2 {
                match self.fast(monitor, part) {
                    Ok(small) => return Some(small),
                    Err(_) => self.screen = None,
                }
            }
            self.failed_on = Some(monitor);
        }
        slow(part)
    }

    fn fast(&mut self, monitor: HMONITOR, part: RECT) -> Result<Small> {
        if self
            .screen
            .as_ref()
            .is_none_or(|screen| screen.monitor != monitor)
        {
            self.last = None;
            self.screen = Some(Screen::open(monitor)?);
        }
        let screen = self.screen.as_mut().expect("it was just opened");
        match screen.grab(part)? {
            Some(small) => {
                self.last = Some((part, small.clone()));
                Ok(small)
            }
            // Nothing on the screen changed since the last look.
            None => match &self.last {
                Some((before, small)) if *before == part => Ok(small.clone()),
                _ => Err(DXGI_ERROR_WAIT_TIMEOUT.into()),
            },
        }
    }
}

/// The inside of the window, as far as it is on that screen. In the coordinates of the whole desktop.
fn visible_part(window: HWND, monitor: HMONITOR) -> Option<RECT> {
    unsafe {
        let mut inside = RECT::default();
        GetClientRect(window, &mut inside).ok()?;
        let mut corner = POINT::default();
        if !ClientToScreen(window, &mut corner).as_bool() {
            return None;
        }
        let mut about = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if !GetMonitorInfoW(monitor, &mut about).as_bool() {
            return None;
        }
        let screen = about.rcMonitor;
        let part = RECT {
            left: corner.x.max(screen.left),
            top: corner.y.max(screen.top),
            right: (corner.x + inside.right).min(screen.right),
            bottom: (corner.y + inside.bottom).min(screen.bottom),
        };
        let is_big_enough =
            part.right - part.left >= WIDTH as i32 && part.bottom - part.top >= HEIGHT as i32;
        is_big_enough.then_some(part)
    }
}

struct Screen {
    monitor: HMONITOR,
    /// Where it is on the desktop.
    place: RECT,
    device: ID3D11Device,
    context: ID3D11DeviceContext,
    copy: IDXGIOutputDuplication,
    is_turned: bool,
    steps: Option<Steps>,
}

/// The picture at full size and at each half of it, down to the one that is read.
struct Steps {
    size: (u32, u32),
    all: ID3D11Texture2D,
    view: ID3D11ShaderResourceView,
    level: u32,
    small: ID3D11Texture2D,
}

impl Screen {
    fn open(monitor: HMONITOR) -> Result<Self> {
        unsafe {
            let factory: IDXGIFactory1 = CreateDXGIFactory1()?;
            let mut cards = 0;
            // The one that drives this screen. A laptop often has two.
            while let Ok(card) = factory.EnumAdapters1(cards) {
                cards += 1;
                let mut outputs = 0;
                while let Ok(output) = card.EnumOutputs(outputs) {
                    outputs += 1;
                    let about = output.GetDesc()?;
                    if about.Monitor != monitor {
                        continue;
                    }
                    let (mut device, mut context) = (None, None);
                    D3D11CreateDevice(
                        &card,
                        D3D_DRIVER_TYPE_UNKNOWN,
                        HMODULE::default(),
                        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                        None,
                        D3D11_SDK_VERSION,
                        Some(&mut device),
                        None,
                        Some(&mut context),
                    )?;
                    let device = device.ok_or(DXGI_ERROR_UNSUPPORTED)?;
                    // The game always goes first.
                    if let Ok(own) = device.cast::<IDXGIDevice>() {
                        let _ = own.SetGPUThreadPriority(-7);
                    }
                    return Ok(Screen {
                        monitor,
                        place: about.DesktopCoordinates,
                        copy: output.cast::<IDXGIOutput1>()?.DuplicateOutput(&device)?,
                        context: context.ok_or(DXGI_ERROR_UNSUPPORTED)?,
                        device,
                        is_turned: !matches!(
                            about.Rotation,
                            DXGI_MODE_ROTATION_IDENTITY | DXGI_MODE_ROTATION_UNSPECIFIED
                        ),
                        steps: None,
                    });
                }
            }
            Err(DXGI_ERROR_NOT_FOUND.into())
        }
    }

    /// Null when nothing changed since the last time.
    fn grab(&mut self, part: RECT) -> Result<Option<Small>> {
        unsafe {
            let mut about = DXGI_OUTDUPL_FRAME_INFO::default();
            let mut frame = None;
            // The first one comes right after opening.
            match self.copy.AcquireNextFrame(50, &mut about, &mut frame) {
                Err(error) if error.code() == DXGI_ERROR_WAIT_TIMEOUT => return Ok(None),
                other => other?,
            }
            let small = frame
                .ok_or_else(|| DXGI_ERROR_NOT_FOUND.into())
                .and_then(|frame| self.make_small(&frame.cast()?, part));
            // Windows holds on to the picture until this.
            let _ = self.copy.ReleaseFrame();
            small.map(Some)
        }
    }

    unsafe fn make_small(&mut self, frame: &ID3D11Texture2D, part: RECT) -> Result<Small> {
        unsafe {
            let mut full = D3D11_TEXTURE2D_DESC::default();
            frame.GetDesc(&mut full);
            // On a screen that stands on its side the picture lies down, so all of it is taken.
            let cut = if self.is_turned {
                D3D11_BOX {
                    left: 0,
                    top: 0,
                    front: 0,
                    right: full.Width,
                    bottom: full.Height,
                    back: 1,
                }
            } else {
                D3D11_BOX {
                    left: (part.left - self.place.left) as u32,
                    top: (part.top - self.place.top) as u32,
                    front: 0,
                    right: ((part.right - self.place.left) as u32).min(full.Width),
                    bottom: ((part.bottom - self.place.top) as u32).min(full.Height),
                    back: 1,
                }
            };
            if cut.right <= cut.left || cut.bottom <= cut.top {
                return Err(DXGI_ERROR_NOT_FOUND.into());
            }
            let size = (cut.right - cut.left, cut.bottom - cut.top);
            if self.steps.as_ref().is_none_or(|steps| steps.size != size) {
                self.steps = Some(Steps::new(&self.device, size)?);
            }
            let steps = self.steps.as_ref().expect("it was just made");
            self.context
                .CopySubresourceRegion(&steps.all, 0, 0, 0, 0, frame, 0, Some(&cut));
            self.context.GenerateMips(&steps.view);
            self.context.CopySubresourceRegion(
                &steps.small,
                0,
                0,
                0,
                0,
                &steps.all,
                steps.level,
                None,
            );
            let mut map = D3D11_MAPPED_SUBRESOURCE::default();
            self.context
                .Map(&steps.small, 0, D3D11_MAP_READ, 0, Some(&mut map))?;
            let (width, height) = (
                half(size.0, steps.level) as usize,
                half(size.1, steps.level) as usize,
            );
            let stride = map.RowPitch as usize;
            let pixels = std::slice::from_raw_parts(
                map.pData.cast::<u8>(),
                stride * (height - 1) + width * 4,
            );
            let small = shrink(pixels, width, height, stride);
            self.context.Unmap(&steps.small, 0);
            Ok(small)
        }
    }
}

fn half(size: u32, times: u32) -> u32 {
    (size >> times).max(1)
}

impl Steps {
    unsafe fn new(device: &ID3D11Device, size: (u32, u32)) -> Result<Self> {
        let mut level = 0;
        while half(size.0, level + 1) >= WIDTH as u32 && half(size.1, level + 1) >= HEIGHT as u32 {
            level += 1;
        }
        let all = D3D11_TEXTURE2D_DESC {
            Width: size.0,
            Height: size.1,
            MipLevels: level + 1,
            ArraySize: 1,
            Format: DXGI_FORMAT_B8G8R8A8_UNORM,
            SampleDesc: DXGI_SAMPLE_DESC {
                Count: 1,
                Quality: 0,
            },
            Usage: D3D11_USAGE_DEFAULT,
            BindFlags: (D3D11_BIND_SHADER_RESOURCE.0 | D3D11_BIND_RENDER_TARGET.0) as u32,
            CPUAccessFlags: 0,
            MiscFlags: D3D11_RESOURCE_MISC_GENERATE_MIPS.0 as u32,
        };
        let small = D3D11_TEXTURE2D_DESC {
            Width: half(size.0, level),
            Height: half(size.1, level),
            MipLevels: 1,
            Usage: D3D11_USAGE_STAGING,
            BindFlags: 0,
            CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
            MiscFlags: 0,
            ..all
        };
        let about = D3D11_SHADER_RESOURCE_VIEW_DESC {
            Format: DXGI_FORMAT_B8G8R8A8_UNORM,
            ViewDimension: D3D11_SRV_DIMENSION_TEXTURE2D,
            Anonymous: D3D11_SHADER_RESOURCE_VIEW_DESC_0 {
                Texture2D: D3D11_TEX2D_SRV {
                    MostDetailedMip: 0,
                    MipLevels: level + 1,
                },
            },
        };
        unsafe {
            let (mut large, mut view, mut read) = (None, None, None);
            device.CreateTexture2D(&all, None, Some(&mut large))?;
            let large: ID3D11Texture2D = large.ok_or(DXGI_ERROR_UNSUPPORTED)?;
            device.CreateShaderResourceView(&large, Some(&about), Some(&mut view))?;
            device.CreateTexture2D(&small, None, Some(&mut read))?;
            Ok(Steps {
                size,
                all: large,
                view: view.ok_or(DXGI_ERROR_UNSUPPORTED)?,
                level,
                small: read.ok_or(DXGI_ERROR_UNSUPPORTED)?,
            })
        }
    }
}

/// Copies from the screen without the graphics card.
fn slow(part: RECT) -> Option<Small> {
    const WIDE: i32 = WIDTH as i32 * 2;
    const HIGH: i32 = HEIGHT as i32 * 2;
    unsafe {
        let screen = GetDC(None);
        if screen.is_invalid() {
            return None;
        }
        let memory = CreateCompatibleDC(Some(screen));
        let bitmap = CreateCompatibleBitmap(screen, WIDE, HIGH);
        let before = SelectObject(memory, bitmap.into());
        SetStretchBltMode(memory, HALFTONE);
        let copied = StretchBlt(
            memory,
            0,
            0,
            WIDE,
            HIGH,
            Some(screen),
            part.left,
            part.top,
            part.right - part.left,
            part.bottom - part.top,
            SRCCOPY,
        );
        SelectObject(memory, before);
        let mut about = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: WIDE,
                // Below zero means from the top down.
                biHeight: -HIGH,
                biPlanes: 1,
                biBitCount: 32,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut pixels = vec![0u8; (WIDE * HIGH * 4) as usize];
        let rows = GetDIBits(
            memory,
            bitmap,
            0,
            HIGH as u32,
            Some(pixels.as_mut_ptr().cast()),
            &mut about,
            DIB_RGB_COLORS,
        );
        let _ = DeleteObject(bitmap.into());
        let _ = DeleteDC(memory);
        ReleaseDC(None, screen);
        (copied.as_bool() && rows == HIGH)
            .then(|| shrink(&pixels, WIDE as usize, HIGH as usize, WIDE as usize * 4))
    }
}
