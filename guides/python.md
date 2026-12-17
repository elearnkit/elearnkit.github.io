## Install the wheel

Use Python 3.11 or later. Install the tested wheel from the
[0.1.2 release](https://github.com/elearnkit/elearning-parser-python/releases/tag/v0.1.2).
The parser uses the standard library at runtime.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install https://github.com/elearnkit/elearning-parser-python/releases/download/v0.1.2/elearnkit_parser-0.1.2-py3-none-any.whl#sha256=13a8674856fafeaf2ff825c44356acf268547bf5000c04379d4cbd6b50a550d4
```

## Inspect a package

Save [the sample ZIP](../reading-maps.zip) as `course.zip` next to this script.
Run `python inspect_course.py` with the virtual environment active.

```python
from elearnkit_parser import ParseFailure, parse_path

course = parse_path("course.zip")
if isinstance(course, ParseFailure):
    print(course.error, course.errors)
else:
    print(course.title, course.launch_url)
    print(course.module_type, course.details)
for issue in course.diagnostics:
    print(issue)
```

Expect **Reading maps** and the launch URL `units/map.html?view=grid&page=1`.

## Choose an input

| Function | Input |
| --- | --- |
| `parse_path(path)` | A ZIP file or an extracted directory, as a string or a path object. |
| `parse_bytes(data)` | The bytes of a ZIP you already hold in memory. |
| `parse_zip(source)` | A ZIP path or a binary file object. |
| `parse_package(files)` | A mapping of relative filenames to decoded text. |

## Export JSON

Use `parse_path_json("course.zip")` from `elearnkit_parser` to export the full
JSON record, including the nested manifest and validation results. Write the
returned string directly as UTF-8 to preserve field order and decimal formatting.

Use `to_dict()` to get the summary for either metadata or a
parse failure. This example works with the same local archive.

```python
import json
from pathlib import Path
from elearnkit_parser import parse_bytes

course = parse_bytes(Path("course.zip").read_bytes())
print(json.dumps(course.to_dict(), indent=2, ensure_ascii=False))
```

## Handle failures

Filesystem errors such as missing paths raise `OSError`. For a returned
`ParseFailure`, check `error` for `DETECTION` or `PARSE`. A successful parse
can still report errors, so check `errors` before importing a course.

Read the [Python source](https://github.com/elearnkit/elearning-parser-python)
or compare its output with the [shared specification](../../spec/).

## Preview custom storage

The [development version](https://github.com/elearnkit/elearning-parser-python/blob/f4979704727d409c10f11664308953208d36bdcb/README.md#caller-provided-storage)
adds a storage API beyond version 0.1.2 used in this guide. `parse_access_json` accepts a `FileAccess` provider that opens binary streams.
Use `CachedFileAccess` for repeated reads of the same package and clear the cache
when the package changes. `ParserRegistry` lets you register your own detectors
and parsers. See the [file access contract](https://elearnkit.dev/spec/0.6.0-draft.8/#file-access-profile-draft).
