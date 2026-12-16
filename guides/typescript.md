## Install the parser

For Node.js 24, Bun, browser projects and Cloudflare Workers, install
[0.4.2 from npm](https://www.npmjs.com/package/@elearnkit/elearning-parser/v/0.4.2)
in your project directory.

```sh
npm install @elearnkit/elearning-parser@0.4.2
```

The [Deno example](#deno) imports [0.4.2 from JSR](https://jsr.io/@elearnkit/elearning-parser@0.4.2)
directly. It needs no npm install.

Save [the sample ZIP](../reading-maps.zip) as `course.zip` alongside your example
file. Expect **Reading maps** and the launch URL `units/map.html?view=grid&page=1`.

## Node.js

Save as `inspect.ts` and run `node inspect.ts`. The Node adapter accepts a
ZIP path or a directory. Handle missing files as rejected promises.

```ts
import { parsePath } from '@elearnkit/elearning-parser/node';

const result = await parsePath('./course.zip');
if ('error' in result) {
  console.error(result.error, result.diagnostics);
} else {
  console.log(result.title, result.launchUrl);
  for (const issue of result.diagnostics) {
    console.log(issue.severity, issue.location, issue.code);
  }
}
```

## Browser

Save this page as `preview.html`. Serve the project directory with
`python3 -m http.server 8080 --bind 127.0.0.1` and open
`http://127.0.0.1:8080/preview.html`. Selecting a ZIP reads it in the browser.
No upload endpoint is involved. The identity check prevents a slow parse from
overwriting a newer selection.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Course preview</title>
<label>Choose a course ZIP <input type="file" accept=".zip"></label>
<pre></pre>
<script type="module">
  import { parseZip } from './node_modules/@elearnkit/elearning-parser/dist/browser.js';

  const input = document.querySelector('input');
  const preview = document.querySelector('pre');
  input.onchange = async () => {
    const file = input.files[0];
    preview.textContent = '';
    if (!file) return;
    const result = await parseZip(file);
    if (file === input.files[0]) {
      preview.textContent = JSON.stringify(result, null, 2);
    }
  };
</script>
</html>
```

[Try the full inspector](../../inspector/) for the same flow with drag and drop,
course structure and a JSON download.

For the complete Java-compatible record, import `parseZipJson` from
`@elearnkit/elearning-parser/zip` and call `await parseZipJson(file)`.
Save the returned string directly to preserve the exact JSON, including
nested manifest data, validation and decimal formatting.

## Deno

Save as `inspect-deno.ts`. Run
`deno run --allow-read=./course.zip --no-lock inspect-deno.ts` with Deno 2.
If Deno reports a minimum dependency age, wait until the release meets that policy.
Deno reads the archive and the portable ZIP entry point accepts its bytes.

```ts
import { parseZip } from 'jsr:@elearnkit/elearning-parser@0.4.2/zip';

const result = await parseZip(await Deno.readFile('./course.zip'));
console.log(JSON.stringify(result));
```

## Bun

Save as `inspect-bun.ts` and run `bun run inspect-bun.ts`.
Bun's file object supplies the archive as a Blob.

```ts
import { parseZip } from '@elearnkit/elearning-parser/zip';

const result = await parseZip(Bun.file('./course.zip'));
console.log(JSON.stringify(result));
```

## Cloudflare Workers

This Worker accepts a ZIP as the raw POST body. The file travels to the Worker.
Use the [browser example](#browser) if the course must stay on a learner's device.
Save as `worker.ts` and bundle it with your Worker application. No Node compatibility
mode is needed.

```ts
import { parseZip } from '@elearnkit/elearning-parser/zip';

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') {
      return new Response('Send a ZIP', { status: 405, headers: { Allow: 'POST' } });
    }
    const result = await parseZip(await request.arrayBuffer());
    const status = 'error' in result || result.errors.length ? 422 : 200;
    return Response.json(result, { status });
  },
};
```

## Choose an API

| Import subpath | Function | Input |
| --- | --- | --- |
| `/core` | `parsePackage` | Synchronous map of package-relative filenames to UTF-8 text. Include names of xAPI marker files. |
| `/zip` | `parseZip` | File, Blob, Uint8Array or ArrayBuffer. The ZIP adapter limits XML and AICC metadata to 16 MiB total. |
| `/node` | `parsePath` | Local directory or ZIP path in Node.js. |
| `/remote` | `parseRemote` | An unpacked course with caller-supplied `list()` and `read(path)` methods. |
| `/remote` | `parseRemoteZip` | A Response obtained by your application. This buffers the archive into a Blob. |

## Check the result

All asynchronous adapters resolve to a `ParseResult`. For `DETECTION`, check the
format and where the manifest sits. For `PARSE`, inspect the archive and manifest.
If metadata is available, check `errors` before accepting the package. The
`diagnostics` array associates each code with a severity and source filename.

Narrow by `moduleType` to read typed `details`. For example, SCORM 1.2 provides
`masteryScores` and SCORM 2004 provides `sequencingLevel`. See the
[full type definitions](https://github.com/elearnkit/elearning-parser-typescript/blob/v0.4.2/src/types.ts).

## Preview custom storage

The [development version](https://github.com/elearnkit/elearning-parser-typescript/blob/f01a54164072adbb2c4602e449c58330e2b4779e/README.md#remote-storage)
adds a storage API beyond version 0.4.2 used in this guide. `parseRemoteJson` accepts a `FileAccess` provider with asynchronous reads. The existing `PackageStorage` adapter still works.
Use `CachedFileAccess` for repeated reads of the same package and clear the cache
when the package changes. `ParserRegistry` lets you register your own detectors
and parsers. See the [file access contract](https://elearnkit.dev/spec/0.6.0-draft.7/#file-access-profile-draft).
