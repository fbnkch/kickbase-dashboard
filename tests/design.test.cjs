// Wacht über die Abstände, Ecken und Linien aus DESIGN.md (öffentlich: docs/design.md).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),dir=fs.existsSync(path.join(root,'styles'))?path.join(root,'styles'):root;
const css=fs.readdirSync(dir).filter(f=>f.endsWith('.css')).map(f=>[f,fs.readFileSync(path.join(dir,f),'utf8').replace(/url\([^)]*\)/g,'')]);
const scan=(re,check)=>css.flatMap(([f,text])=>[...text.matchAll(re)].filter(m=>!check(m)).map(m=>f+': '+m[0].trim()));
const px=v=>[...v.matchAll(/(?<![\w.])-?([\d.]+)px/g)].map(m=>+m[1]);
const SPACE=new Set([0,2,4,8,12,16,20,24,28,32,40,44,48,52]),RADIUS=new Set([0,2,4]);

test('Abstände liegen auf dem Raster',()=>assert.deepEqual(scan(/(?<=[;{\s])(?:gap|(?:padding|margin)(?:-[a-z]+)*):([^;}]+)/g,m=>/clamp|min\(/.test(m[1])||px(m[1]).every(n=>n>=100||SPACE.has(n))),[]));
test('Ecken nutzen --r, --rs, --rx oder 2 und 4 px in Diagrammen',()=>assert.deepEqual(scan(/border-radius:([^;}]+)/g,m=>px(m[1]).every(n=>RADIUS.has(n))),[]));
test('Linien sind 1 px, nur die Auswahl in der Navigation 2 px',()=>assert.deepEqual(scan(/border(?:-(?:top|bottom|left|right|block|inline))?:([\d.]+)px[^;}]*/g,m=>+m[1]===1||m[0].includes('2px solid transparent')),[]));
test('Bedienelemente sind 28, 32 oder 36 px hoch',()=>assert.deepEqual(scan(/[^{}]*(?:button|select|input)[^{}]*\{[^}]*?min-height:(\d+)px[^}]*\}/g,m=>[0,28,32,36,48].includes(+m[1])||/drawerChart|radarChoices/.test(m[0])),[]));
test('Schrift nutzt die fünf Größen --t1 bis --t5',()=>{
  // Logo, Statuszeichen und die mitskalierte Netzgrafik haben eigene Maße.
  const own=/railLogo|kcStatus|radarLabel|radarNumbers/;
  assert.deepEqual(scan(/([^{}]*)\{([^{}]*font(?:-size)?:[^{}]*)\}/g,m=>own.test(m[1])||m[1].includes('@font-face')||[...m[2].matchAll(/font(?:-size)?:([^;]+)/g)].every(d=>/var\(--t[1-5]\)|^inherit$/.test(d[1]))),[]);
});
test('Oberfläche zeichnet Pfeile als Icon',()=>{
  const src=fs.existsSync(path.join(root,'src'))?path.join(root,'src'):root;
  const files=[path.join(root,'index.html'),...['club-view','dashboard','rating-view','views','profile-drawer','teams','bundesliga','review'].map(n=>path.join(src,n+'.js'))];
  assert.deepEqual(files.filter(f=>/[\u2190-\u2193\u2195]/.test(fs.readFileSync(f,'utf8'))).map(f=>path.basename(f)),[]);
});
