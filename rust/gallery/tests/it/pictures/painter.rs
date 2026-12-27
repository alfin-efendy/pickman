//! Paints a window of the harness without a screen, always with the software renderer: two graphics
//! cards never give the same pixels. The harness could do so itself, but only with a feature that brings
//! further crates; eframe has what it takes.

use core::cell::RefCell;
use core::mem;
use core::pin::pin;
use core::task::{Context, Poll, Waker};
use core::time::Duration;
use std::collections::HashSet;
use std::rc::Rc;
use std::sync::OnceLock;
use std::sync::mpsc::channel;

use eframe::egui::{Color32, IconData, TextureId, TexturesDelta};
use eframe::egui_wgpu::{Renderer, RendererOptions, ScreenDescriptor};
use eframe::icon_data::IconDataExt as _;
use eframe::wgpu;
use egui_kittest::TestRenderer;

use crate::runner::stage::Window;

const FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;

/// How long the renderer may take for one picture.
const LONGEST: Duration = Duration::from_secs(60);

/// A picture, four bytes for each pixel.
pub struct Picture {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

impl Picture {
    pub fn png(self) -> Result<Vec<u8>, String> {
        let Self { width, height, rgba } = self;
        IconData { rgba, width, height }.to_png_bytes()
    }
}

/// The software renderer.
pub struct Painter {
    /// Only the trials read it, and those are built on Windows alone.
    #[cfg(windows)]
    pub adapter: wgpu::AdapterInfo,
    device: wgpu::Device,
    queue: wgpu::Queue,
}

impl Painter {
    /// The one of this process. The driver breaks down when two threads look for a renderer at the same
    /// moment, and one is enough for all of them.
    pub fn get() -> Result<&'static Self, String> {
        static PAINTER: OnceLock<Result<Painter, String>> = OnceLock::new();
        PAINTER.get_or_init(Self::open).as_ref().map_err(Clone::clone)
    }

    fn open() -> Result<Self, String> {
        let backends = if cfg!(windows) {
            wgpu::Backends::DX12
        } else {
            wgpu::Backends::PRIMARY | wgpu::Backends::GL
        };
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
            backends,
            flags: wgpu::InstanceFlags::empty(),
            ..wgpu::InstanceDescriptor::new_without_display_handle()
        });
        let adapters = at_once(instance.enumerate_adapters(backends));
        let is_software = |adapter: &&wgpu::Adapter| adapter.get_info().device_type == wgpu::DeviceType::Cpu;
        let adapter = adapters.iter().find(is_software);
        let adapter = adapter.ok_or("this system has no software renderer")?;
        let device = at_once(adapter.request_device(&wgpu::DeviceDescriptor::default()));
        let (device, queue) = device.map_err(|error| error.to_string())?;
        Ok(Self {
            #[cfg(windows)]
            adapter: adapter.get_info(),
            device,
            queue,
        })
    }

    /// What one window is painted with. The harness has to be built with it, because egui hands over
    /// its letters only once.
    pub fn canvas(&self) -> Canvas {
        let renderer = Renderer::new(&self.device, FORMAT, RendererOptions::PREDICTABLE);
        Canvas {
            device: self.device.clone(),
            queue: self.queue.clone(),
            renderer: Rc::new(RefCell::new(renderer)),
            left: HashSet::new(),
        }
    }
}

/// The textures of one window.
#[derive(Clone)]
pub struct Canvas {
    device: wgpu::Device,
    queue: wgpu::Queue,
    renderer: Rc<RefCell<Renderer>>,
    /// What the last frame has used for the last time.
    left: HashSet<TextureId>,
}

impl TestRenderer for Canvas {
    fn handle_delta(&mut self, delta: &mut TexturesDelta) {
        let mut renderer = self.renderer.borrow_mut();
        for id in mem::take(&mut self.left) {
            renderer.free_texture(&id);
        }
        for (id, images) in delta.set.drain() {
            for image in images {
                renderer.update_texture(&self.device, &self.queue, id, &image);
            }
        }
        self.left.extend(delta.free.drain());
    }
}

impl Canvas {
    /// The last frame of the window, on a colour.
    pub fn paint(&self, window: &Window, behind: Color32) -> Result<Picture, String> {
        let pixels_per_point = window.ctx.pixels_per_point();
        let size = window.ctx.content_rect().size() * pixels_per_point;
        let (width, height) = (size.x.round() as u32, size.y.round() as u32);
        let screen = ScreenDescriptor {
            size_in_pixels: [width, height],
            pixels_per_point,
        };
        let shapes = window.output().shapes.clone();
        let shapes = window.ctx.tessellate(shapes, pixels_per_point);
        let extent = wgpu::Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        };
        let texture = self.device.create_texture(&wgpu::TextureDescriptor {
            label: None,
            size: extent,
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: FORMAT,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
        });
        let view = texture.create_view(&wgpu::TextureViewDescriptor::default());
        let mut encoder = self
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor::default());
        let mut renderer = self.renderer.borrow_mut();
        let buffers = renderer.update_buffers(&self.device, &self.queue, &mut encoder, &shapes, &screen);
        let [red, green, blue, alpha] = behind.to_array().map(|part| f64::from(part) / 255.0);
        let on_a_colour = wgpu::RenderPassColorAttachment {
            view: &view,
            resolve_target: None,
            ops: wgpu::Operations {
                load: wgpu::LoadOp::Clear(wgpu::Color {
                    r: red,
                    g: green,
                    b: blue,
                    a: alpha,
                }),
                store: wgpu::StoreOp::Store,
            },
            depth_slice: None,
        };
        let pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            color_attachments: &[Some(on_a_colour)],
            ..wgpu::RenderPassDescriptor::default()
        });
        renderer.render(&mut pass.forget_lifetime(), &shapes, &screen);

        // A row in the buffer is a multiple of 256 bytes long.
        let row = width * 4;
        let padded = row.next_multiple_of(wgpu::COPY_BYTES_PER_ROW_ALIGNMENT);
        let copy = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: None,
            size: u64::from(padded) * u64::from(height),
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let layout = wgpu::TexelCopyBufferLayout {
            offset: 0,
            bytes_per_row: Some(padded),
            rows_per_image: None,
        };
        encoder.copy_texture_to_buffer(
            texture.as_image_copy(),
            wgpu::TexelCopyBufferInfo {
                buffer: &copy,
                layout,
            },
            extent,
        );
        self.queue.submit(buffers.into_iter().chain([encoder.finish()]));

        let (tell, told) = channel();
        copy.slice(..).map_async(wgpu::MapMode::Read, move |outcome| {
            // It fails only when nobody waits any more.
            let _ = tell.send(outcome);
        });
        let wait = wgpu::PollType::Wait {
            submission_index: None,
            timeout: Some(LONGEST),
        };
        self.device.poll(wait).map_err(|error| error.to_string())?;
        let mapped = told.recv().map_err(|error| error.to_string())?;
        mapped.map_err(|error| error.to_string())?;
        let rows = copy.slice(..).get_mapped_range();
        let rows = rows.map_err(|error| error.to_string())?;
        let mut rgba = Vec::with_capacity(row as usize * height as usize);
        for line in rows.chunks_exact(padded as usize) {
            rgba.extend_from_slice(&line[..row as usize]);
        }
        Ok(Picture { width, height, rgba })
    }
}

/// What a future gives that is never waited for: outside a browser, wgpu answers at once.
fn at_once<T>(future: impl Future<Output = T>) -> T {
    let mut future = pin!(future);
    let mut context = Context::from_waker(Waker::noop());
    loop {
        if let Poll::Ready(value) = future.as_mut().poll(&mut context) {
            return value;
        }
        std::thread::yield_now();
    }
}
