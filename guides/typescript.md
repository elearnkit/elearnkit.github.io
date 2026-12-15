## Build the development version

These examples use a pinned development checkout. The package name is
`@elearnkit/elearning-parser` on both npm and JSR. Neither registry has a release
for this build. Use Node.js 24 to build the library locally.

```sh
git clone https://github.com/elearnkit/elearning-parser-typescript.git
cd elearning-parser-typescript
git checkout --detach d60c277fd8a5d877b5b9beae0d252c2611a55391
npm ci
npm run build
```

Save [the sample ZIP](../reading-maps.zip) as `course.zip` in the checkout.
Create each example file in the same directory as `package.json` so imports
resolve to this local build. Expect **Reading maps** and the launch URL
`units/map.html?view=grid&page=1`.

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

Save this page as `preview.html`. Serve the checkout with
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
  import { parseZip } from './dist/browser.js';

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

## Deno

Save as `inspect-deno.ts`. Run
`deno run --allow-read=./course.zip --no-lock inspect-deno.ts` with Deno 2.
Deno reads the archive and the portable ZIP entry point accepts its bytes.

```ts
import { parseZip } from '@elearnkit/elearning-parser/zip';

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
[full type definitions](https://github.com/elearnkit/elearning-parser-typescript/blob/d60c277fd8a5d877b5b9beae0d252c2611a55391/src/types.ts).
