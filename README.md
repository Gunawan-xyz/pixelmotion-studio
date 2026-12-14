# PixelMotion Studio

Desktop motion graphics rendering utilities. Batch export pipeline for
video projects on macOS, built around a headless exporter and segment
processing checks.

## Layout

- `src/worker.mjs` segment processing worker
- `src/Export.java` headless project exporter
- `.github/workflows/ci.yml` continuous integration checks

## Requirements

- macOS on Apple silicon
- Java 21, Node 24, ffmpeg
