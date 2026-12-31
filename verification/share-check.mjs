import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as actual from '../src/core.mjs';

// Independent known-answer domains; expected outcomes are assigned by hand.
// Encoded delimiter and all allowed ASCII name characters are literal here.
const owners=[['a',true],['Acme',true],['a-b',true],['a'.repeat(39),true],['-a',false],['a--b',false],['a_b',false],['a'.repeat(40),false]];
const repos=[['r',true],['.github',true],['x_y-2.0',true],['x'.repeat(100),true],['.',false],['..',false],['a%20b',false],['x'.repeat(101),false]];
const forms=[
  [(o,r)=>'#repo='+o+'%2F'+r,true],[(o,r)=>'#repo='+o+'/'+r,false],
  [(o,r)=>'#repo='+o+'%2f'+r,false],[(o,r)=>'#test='+o+'%2F'+r,false],
  [(o,r)=>'#repo='+o+'%2F'+r+'&x=1',false],[(o,r)=>'#repo=https%3A%2F%2Fgithub.com%2F'+o+'%2F'+r,false],
  [(o,r)=>'#repo='+o+'%252F'+r,false],[(o,r)=>'#repo=%20'+o+'%2F'+r,false],
  [(o,r)=>'#repo='+o+'%2F'+r+'%00',false]
];
const worlds=[];
for(const [owner,ownerOk] of owners) for(const [repo,repoOk] of repos) for(const [make,formOk] of forms) {
  worlds.push({fragment:make(owner,repo),expected:ownerOk&&repoOk&&formOk?owner+'/'+repo:null});
}
for(const fragment of [null, '', '#repo=', '#repo=%', '#repo=%E0%A4%A', '#repo=abc%2Ffoo%2Fbar', '#repo=abc%2Ffoo%26repo%3Dabc%2Fbar']) worlds.push({fragment,expected:null});
const urls=[
  ['http://127.0.0.1:4173/','http://127.0.0.1:4173/'],
  ['https://altsun.github.io/forklens/?old=1#old','https://altsun.github.io/forklens/'],
  ['https://altsun.github.io/forklens/index.html?foo=bar','https://altsun.github.io/forklens/index.html'],
  ['https://example.invalid/nested/path/','https://example.invalid/nested/path/'],
  ['file:///tmp/index.html',null],['https://user:pass@example.invalid/forklens/',null]
];
const inputs=[['Acme/widgets','Acme%2Fwidgets'],[' https://github.com/Acme/widgets.git ','Acme%2Fwidgets'],['Acme/..',null],['https://example.invalid/Acme/widgets',null]];
function differences(subject){
  let misses=0, accepted=0;
  for(const w of worlds){
    const ref=subject.repositoryFromFragment(w.fragment);
    if(ref) accepted++;
    if((ref?.fullName??null)!==w.expected) misses++;
  }
  for(const [address,base] of urls) for(const [input,encoded] of inputs){
    let got=null;
    try{got=subject.repositoryShareUrl(address,input);}catch(error){
      if(!(error instanceof subject.InputError))throw error;
    }
    const expected=base&&encoded?base+'#repo='+encoded:null;
    if(got!==expected)misses++;
    if(got&&subject.repositoryFromFragment(new URL(got).hash)?.fullName!==encoded.replaceAll('%2F','/'))misses++;
  }
  return {misses,accepted};
}
const result=differences(actual);
assert.deepEqual(result,{misses:0,accepted:16});
const source=await readFile(new URL('../src/core.mjs',import.meta.url),'utf8');
const mutants=[
  ["!fragment.startsWith('#repo=')","false"],
  ['ref.fullName === decoded && encodeURIComponent(decoded) === encoded','true'],
  ['ref.fullName === decoded && encodeURIComponent(decoded) === encoded','ref.fullName === decoded'],
  ["  url.search = '';",""],
  ["  url.search = '';","  url.search = ''; url.pathname = '/';"],
  [" || url.username || url.password",""]
];
for(const [index,[before,after]] of mutants.entries()){
  assert.equal(source.split(before).length,2,'unique mutation site '+index);
  const changed=source.replace(before,after);
  const subject=await import('data:text/javascript;base64,'+Buffer.from(changed).toString('base64'));
  assert.ok(differences(subject).misses>0,'surviving mutant '+index);
}
console.log('PASS '+worlds.length+' fragment worlds (16 valid), '+(urls.length*inputs.length)+' share URL worlds, 6/6 actual source mutants.');
