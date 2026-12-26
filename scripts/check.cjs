'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');

for(const dir of ['src','scripts','tests']){
  for(const file of fs.readdirSync(dir).filter(name=>/\.c?js$/.test(name))){
    execFileSync(process.execPath,['--check',path.join(dir,file)],{stdio:'inherit'});
  }
}

const html=fs.readFileSync('index.html','utf8');
for(const [,file] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
  if(/^(?:https?:|#|data:)/.test(file)||['daily.local.js','leagues.local.js'].includes(file))continue;
  if(!fs.existsSync(file))throw Error('Fehlende Datei in index.html: '+file);
}
console.log('JavaScript und lokale Verweise geprüft.');
