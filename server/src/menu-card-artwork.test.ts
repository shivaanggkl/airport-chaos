import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
const source=readFileSync('client/src/menu-card-carousel.ts','utf8');
const ast=ts.createSourceFile('menu-card-carousel.ts',source,ts.ScriptTarget.Latest,true);
const statements=ast.statements.filter(node=>ts.isFunctionDeclaration(node)&&['setMenuCarouselArtwork','createMenuCarouselArtwork'].includes(node.name?.text??'')||ts.isVariableStatement(node)&&/^const (artworkBounds|emblemLayout)\b/.test(node.getText(ast)));
const code=ts.transpileModule(statements.map(node=>node.getText(ast).replace(/^export /,'')).join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
class Element{
 style:Record<string,string>={};children:Element[]=[];src='';className='';textContent='';draggable=true;loading='';
 append(...nodes:Element[]){this.children.push(...nodes);}setAttribute(){}
}
test('common artwork renderer fills one frame and gives every hub card exactly one dynamic ribbon',()=>{
 for(const src of ['/media/hub/missions-card.webp','/media/hub/free-fly-card.webp','/media/multiplayer/air-assault-card.jpg','/media/multiplayer/sky-duel-card.webp','/media/city-journey/sky-plains-card.jpg']){
  const context={document:{createElement:()=>new Element()},image:new Element(),visual:null as Element|null};
  runInNewContext(code+`\nvisual=createMenuCarouselArtwork(${JSON.stringify(src)},'test-image','SINGLE PLAYER');`,context);
  const visual=context.visual!,frame=visual.children[0],image=frame.children[0];
  assert.equal(visual.className,'menu-card-visual');assert.equal(frame.className,'menu-card-artwork');
  assert.equal(visual.children.length,1);assert.equal(frame.children.length,2);assert.equal(frame.children[1].textContent,'SINGLE PLAYER');
  assert.equal(image.src,src);
  assert.equal(image.loading,'eager');
  if (src.endsWith('.webp')) {
    assert.equal(readFileSync('client/public'+src).toString('ascii',8,12),'WEBP');
    assert.equal(image.style.objectFit,'contain');
    assert.equal(image.style.width,'auto');assert.equal(image.style.height,'auto');
    continue;
  }
  assert.equal(image.style.transform,'none');assert.equal(image.style.clipPath,'none');assert.equal(image.style.objectFit,'fill');
  assert.ok(parseFloat(image.style.width)>=100);assert.ok(parseFloat(image.style.height)>=100);
 }
});
test('a direct flight can defer hidden hub artwork before the browser receives its URL',()=>{
 const requested:string[]=[];
 const context={document:{createElement:(tag:string)=>tag==='img'
   ? {loading:'',style:{},setAttribute(){},set src(value:string){requested.push(this.loading+' '+value);}}
   : new Element()}};
 runInNewContext(code+"\ncreateMenuCarouselArtwork('/media/hub/free-fly-card.webp','home-hangar-card-image','SINGLE PLAYER','lazy');",context);
 assert.deepEqual(requested,['lazy /media/hub/free-fly-card.webp']);
});
test('changing city artwork resets old source bounds without adding another image or frame',()=>{
 const context={document:{createElement:()=>new Element()},image:new Element()};
 runInNewContext(code+"\nsetMenuCarouselArtwork(image,'/media/hub/free-fly-card.webp');setMenuCarouselArtwork(image,'/media/city-journey/sky-plains-card.jpg');",context);
 assert.equal(context.image.style.left,'0%');assert.equal(context.image.style.top,'0%');assert.equal(context.image.style.width,'100%');assert.equal(context.image.style.height,'100%');
 assert.equal(context.image.style.maxWidth,'none');assert.equal(context.image.style.maxHeight,'none');
 assert.equal(context.image.style.transform,'none');assert.equal(context.image.style.clipPath,'none');
 const home=readFileSync('client/src/home-hangar.ts','utf8'),city=readFileSync('client/src/bootstrap.ts','utf8'),css=readFileSync('client/src/style.css','utf8');
 assert.match(home,/const visual = createMenuCarouselArtwork\([\s\S]*?card\.append\(visual\)/);
 assert.match(city,/const artwork = createMenuCarouselArtwork\([\s\S]*?card\.append\(artwork\)/);
 assert.doesNotMatch(css,/\.home-hangar-card-image\[src=/);
});
