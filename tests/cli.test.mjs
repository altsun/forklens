import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// The published entrypoint is the reviewed script in this checkout, run with
// the same Node binary as the test. Nothing is imported from the caller.
const ROOT=fileURLToPath(new URL('../',import.meta.url));
const SERVE=resolve(ROOT,'scripts/serve.mjs');

function run(args) {
  return spawnSync(process.execPath,[SERVE,...args],{
    cwd:ROOT,encoding:'utf8',timeout:10000
  });
}

test('malformed server arguments exit nonzero with the usage line and open no listener', () => {
  for (const args of [
    ['--bogus'], ['--port'], ['--port','abc'], ['--port','-1'],
    ['--port','1','2'], ['--port','0','extra'], ['extra']
  ]) {
    const label=args.join(' ');
    const result=run(args);
    assert.equal(result.error,undefined,label);
    assert.equal(result.signal,null,label);
    assert.equal(result.status,1,label);
    assert.equal(result.stdout,'',label);
    assert.equal(result.stderr.trim(),'Usage: node scripts/serve.mjs [--port PORT]',label);
  }
});

// A well-formed port reaches the range check rather than the usage line, and
// is refused before any server object is created. That witnesses the parser
// boundary without starting a process that would have to be stopped.
test('a well-formed port outside the allowed range is refused by the range check', () => {
  for (const port of ['80','1023','65536']) {
    const result=run(['--port',port]);
    assert.equal(result.error,undefined,port);
    assert.equal(result.signal,null,port);
    assert.equal(result.status,1,port);
    assert.equal(result.stdout,'',port);
    assert.equal(result.stderr.trim(),'Choose port 0 or 1024–65535.',port);
  }
});