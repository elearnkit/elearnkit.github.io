## Install from source

The Python parser is in development. The distribution name is
`elearnkit-parser`. Use Python 3.11 or later and install the checkout into
a virtual environment. The parser uses the standard library at runtime.

```sh
git clone https://github.com/elearnkit/elearning-parser-python.git
git -C elearning-parser-python checkout --detach 28851b77d89dfc9ff168d423edaf0e47a4e8e0d2
python3 -m venv .venv
. .venv/bin/activate
python -m pip install ./elearning-parser-python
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

Use `to_dict()` to get the shared protocol shape for either metadata or a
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
