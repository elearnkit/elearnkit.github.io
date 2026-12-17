## Install the CLI

On macOS or Linux, use the [eLearnKit Homebrew tap](https://github.com/elearnkit/homebrew-tap)
with `brew install elearnkit/tap/elearning-parser`. Homebrew uses prebuilt bottles on supported platforms. If you already have Rust stable, you can install with Cargo instead.

You can also download a [native archive](https://github.com/elearnkit/elearning-parser-rust/releases/tag/v0.2.0).
Choose `macos-arm64` for Apple Silicon, `macos-x86_64` for Intel, `linux-arm64` or
`linux-x86_64` for Linux, and `windows-x86_64` for Windows. Verify the archive
against `SHA256SUMS` before extracting it.

If you downloaded an archive, open a terminal in the extracted directory.
Use `./elearning-parser` on Linux or macOS, or `.\elearning-parser.exe` in
PowerShell, in place of `elearning-parser` in the commands below.

Save [the sample ZIP](../reading-maps.zip) as `course.zip`. Skip the first line
if you installed with Homebrew or downloaded the CLI.

```sh
cargo install elearning-parser --version 0.2.0 --locked
elearning-parser --summary course.zip
elearning-parser course.zip
```

The summary includes the title and launch URL. The command without `--summary` writes the full
manifest and validation report. A nonzero exit can indicate an invalid course.
Check stdout for the structured result and stderr for file or usage errors.

## Use the Rust library

Create a Cargo binary project and add the crate.

```sh
cargo new inspect-course
cd inspect-course
cargo add elearning-parser@=0.2.0
```

Save the sample as `course.zip` in the project directory, replace `src/main.rs`
with the following example and run `cargo run`.

```rust
use elearning_parser::parse_path;

fn main() -> std::io::Result<()> {
    let report = parse_path("course.zip")?;
    println!("{}", report.summary_json());
    println!("{}", report.full_json());
    Ok(())
}
```

Pass a directory to the same function, or call `parse_zip(&bytes)` with a ZIP in memory.
Use the returned JSON strings directly to preserve decimal precision.

## Select a ZIP in the browser

Get the web archive from [the Rust release](https://github.com/elearnkit/elearning-parser-rust/releases/tag/v0.2.0).
Extract the `pkg` directory next to this HTML page and serve both over HTTP.
After initialization the browser reads the file locally, before any upload.

```html
<input type="file" accept=".zip" disabled>
<pre></pre>
<script type="module">
  import init, { parseZip } from './pkg/elearning_parser.js';
  const input = document.querySelector('input');
  const output = document.querySelector('pre');
  let selection = 0;
  await init();
  input.onchange = async () => {
    const current = ++selection;
    const file = input.files[0];
    output.textContent = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (current === selection) output.textContent = parseZip(bytes, false);
    } catch (error) {
      if (current === selection) output.textContent = String(error);
    }
  };
  input.disabled = false;
</script>
```

Pass `true` for the summary. Move parsing to a Web Worker for large inputs.

## Call the C ABI

Each [native archive](https://github.com/elearnkit/elearning-parser-rust/releases/tag/v0.2.0)
includes a header, static library and shared library. Keep the ZIP buffer readable
during the call. Protocol 4 returns full JSON and protocol 3 returns the summary.

```c
#include <stdio.h>
#include "elearning_parser.h"

void inspect(const uint8_t *bytes, size_t length) {
    char *json = elk_parse_zip(bytes, length, 4);
    if (json != NULL) {
        puts(json);
        elk_free(json);
    }
}
```

See the [complete C example](https://github.com/elearnkit/elearning-parser-rust/blob/v0.2.0/tests/consumer.c)
and [input limits](https://github.com/elearnkit/elearning-parser-rust/blob/v0.2.0/README.md#limits-and-checks).

<div id="preview-custom-storage"></div>

## Use custom storage

The [storage API](https://github.com/elearnkit/elearning-parser-rust/blob/v0.2.0/README.md#caller-provided-storage)
supports caller-provided packages. `parse_access` borrows a provider that implements the `FileAccess` trait.
Use `CachedFileAccess` for repeated reads of the same package and clear the cache
when the package changes. `ParserRegistry` lets you register your own detectors
and parsers. See the [file access contract](https://elearnkit.dev/spec/0.6.0-draft.8/#file-access-profile-draft).
