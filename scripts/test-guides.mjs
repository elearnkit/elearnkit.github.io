import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { marked } from 'marked';
import { chromium } from 'playwright';

const work = mkdtempSync(join(tmpdir(), 'elearnkit-docs-'));
const sample = resolve('docs/docs/reading-maps.zip');
const title = 'Reading maps';
const launch = 'units/map.html?view=grid&page=1';

function code(language, syntax) {
  const guide = readFileSync('guides/' + language + '.md', 'utf8');
  return marked.lexer(guide).filter(token => token.type === 'code' && token.lang === syntax)
    .map(token => token.text);
}

function run(cwd, cmd, ...args) {
  return execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

function check(text) {
  assert.ok(text.includes(title), 'Expected course title in ' + text);
  assert.ok(text.includes(launch), 'Expected launch path in ' + text);
}

function rust() {
  const cwd = join(work, 'inspect-course');
  run(work, 'cargo', 'new', '--bin', '--vcs', 'none', 'inspect-course');
  const local = process.env.RUST_PARSER;
  if (local) run(cwd, 'cargo', 'add', '--path', resolve(local));
  else run(cwd, 'cargo', 'add', code('rust', 'sh')[1].split('cargo add ')[1].trim());
  cpSync(sample, join(cwd, 'course.zip'));
  writeFileSync(join(cwd, 'src/main.rs'), code('rust', 'rust')[0]);
  check(run(cwd, 'cargo', 'run', '--quiet'));
  console.log('Rust example passed');
}

function java() {
  const cwd = join(work, 'java');
  const wrapper = resolve(process.env.JAVA_WRAPPER ?? '../elearning-module-parser/mvnw');
  mkdirSync(join(cwd, 'src/main/java'), { recursive: true });
  writeFileSync(join(cwd, 'src/main/java/InspectCourse.java'), code('java', 'java')[0]);
  writeFileSync(join(cwd, 'pom.xml'), `<project>
    <modelVersion>4.0.0</modelVersion>
    <groupId>dev.elearnkit</groupId><artifactId>guide</artifactId><version>1</version>
    <properties><maven.compiler.release>17</maven.compiler.release></properties>
    <dependencies>${code('java', 'xml')[0]}</dependencies>
  </project>`);
  cpSync(sample, join(cwd, 'course.zip'));
  run(cwd, 'unzip', '-q', 'course.zip', '-d', 'course');
  for (const path of ['course.zip', 'course']) {
    check(run(cwd, wrapper, '-q', 'compile', 'org.codehaus.mojo:exec-maven-plugin:3.5.0:java',
      '-Dexec.mainClass=InspectCourse', '-Dexec.args=' + path));
  }
  console.log('Java 1.2.3 ZIP and directory examples passed');
}

function python() {
  const wheel = code('python', 'sh')[0].split('python -m pip install ')[1].trim();
  assert.match(wheel, /^https:\/\/github\.com\/elearnkit\/elearning-parser-python\/releases\/download\/v[\d.]+\/elearnkit_parser-[\d.]+-py3-none-any\.whl#sha256=[a-f0-9]{64}$/);
  const executable = join(work, 'venv/bin/python');
  run(work, 'python3', '-m', 'venv', 'venv');
  run(work, executable, '-m', 'pip', 'install', '--no-deps', wheel);
  cpSync(sample, join(work, 'course.zip'));
  for (const snippet of code('python', 'python')) check(run(work, executable, '-c', snippet));
  console.log('Python path and JSON examples passed');
}

async function typescript() {
  // Only the local workerd harness comes from the parser checkout.
  const harness = resolve(process.env.TS_PARSER ?? '../elearning-parser-typescript');
  const cwd = join(work, 'typescript');
  mkdirSync(cwd);
  for (const name of ['package.json', 'package-lock.json']) cpSync(name, join(cwd, name));
  const pkg = '@elearnkit/elearning-parser';
  const version = JSON.parse(readFileSync('package.json', 'utf8')).dependencies[pkg];
  assert.equal(code('typescript', 'sh')[0], 'npm install ' + pkg + '@' + version);
  run(cwd, 'npm', 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund');
  const deno = join(work, 'deno');
  mkdirSync(deno);
  cpSync('guides/deno.lock', join(deno, 'deno.lock'));
  cpSync(sample, join(deno, 'course.zip'));
  const tools = join(work, 'tools');
  mkdirSync(tools);
  for (const name of ['package.json', 'package-lock.json', 'test/runtimes/local-worker.mjs']) {
    cpSync(join(harness, name), join(tools, name));
  }
  run(tools, 'npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund');
  cpSync(sample, join(cwd, 'course.zip'));
  const files = ['inspect.ts', 'inspect-deno.ts', 'inspect-bun.ts', 'worker.ts'];
  code('typescript', 'ts').forEach((snippet, i) => writeFileSync(join(i === 1 ? deno : cwd, files[i]), snippet));
  check(run(cwd, 'node', files[0]));
  check(run(deno, 'deno', 'run', '--allow-read=./course.zip', '--frozen', '--lock=deno.lock', files[1]));
  check(run(cwd, 'bun', 'run', files[2]));
  writeFileSync(join(cwd, 'check-worker.mjs'), `
    import { readFile } from 'node:fs/promises';
    import { localWorker } from '../tools/test/runtimes/local-worker.mjs';
    const worker = await localWorker('worker.ts');
    try {
      const response = await worker.dispatchFetch('https://worker.local/', {
        method: 'POST', body: await readFile('course.zip')
      });
      console.log(await response.text());
    } finally {
      await worker.dispose();
    }`);
  check(run(cwd, 'node', 'check-worker.mjs'));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('https://guide.local/preview.html', route =>
      route.fulfill({ contentType: 'text/html', body: code('typescript', 'html')[0] }));
    await page.route('https://guide.local/node_modules/@elearnkit/elearning-parser/dist/browser.js', route =>
      route.fulfill({ contentType: 'text/javascript', path: join(cwd, 'node_modules', pkg, 'dist/browser.js') }));
    await page.goto('https://guide.local/preview.html');
    await page.locator('input').setInputFiles(sample);
    check(await page.locator('pre').filter({ hasText: title }).textContent({ timeout: 5000 }));
  } finally {
    await browser.close();
  }
  console.log('Node.js, Deno, Bun, local workerd and Chromium examples passed');
}

try {
  const tests = { java, python, typescript, rust };
  const selected = process.argv[2];
  if (selected) await tests[selected]();
  else for (const task of Object.values(tests)) await task();
} finally {
  rmSync(work, { recursive: true, force: true });
}
