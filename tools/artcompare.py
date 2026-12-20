"""Compare two local proof runs without uploading pixels or opening game saves."""
import argparse
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "test-results" / "proofs"

PAGE = """<!doctype html>
<html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sancak · Çizim karşılaştırması</title>
<style>
*{box-sizing:border-box}
:root{color-scheme:dark;--gold:#e3bc76;--ink:#15110f;--rule:#58432d;--parchment:#f4e4c6}
body{background:radial-gradient(ellipse at 55% 0%,#2b211a,var(--ink) 62%);color:var(--parchment);margin:0;font:16px Georgia,serif;min-height:100vh}
main{max-width:2000px;margin:auto;padding:clamp(10px,2vw,40px)}
header,nav,.options,footer{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
header{margin-bottom:20px;border-bottom:1px solid var(--rule);padding-bottom:20px}
strong{font-size:1.4rem;letter-spacing:.19em;color:var(--gold)}
h1{font-size:1.25rem;font-weight:400;margin:0}
output{margin-left:auto;color:var(--gold);font-variant-numeric:tabular-nums}
select,input,button{padding:.58em .85em;font:inherit;border:1px solid #735735;background-color:#2c2219;color:inherit;min-width:0;max-width:100%}
button,select,input[type=range]{cursor:pointer}
button:hover,button[aria-pressed=true]{background:#762e24;border-color:#e6b46d}
:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
#name{flex:1;min-width:min(260px,100%)}
nav,.options{gap:8px}nav{margin-bottom:16px}
#viewport{border:1px solid var(--rule);background-color:#241f1a;max-height:73vh;overflow:auto}
#paint{display:flex;align-items:center;position:relative;width:100%;isolation:isolate}
figure{width:50%;margin:0;display:grid;justify-items:center;grid-template-rows:1fr}
img{display:block;width:100%;height:auto}
figcaption{padding:6px 13px;color:var(--gold);background:#140f0dcc;position:absolute;top:6px;z-index:2}
#left figcaption{left:6px}#right figcaption{right:6px}
#paint.wipe figure{width:100%}
#paint.wipe #right{position:absolute;inset:0}
#paint.wipe #right img{clip-path:inset(0 0 0 var(--split,50%));width:100%;height:100%;object-fit:contain;background:#241f1a}
#paint.wipe::after{content:"";width:2px;background:#f7c475;position:absolute;top:0;bottom:0;left:var(--split,50%);pointer-events:none}
.options{padding:15px 0}
#slide{accent-color:var(--gold);width:clamp(100px,28vw,520px);padding:0}
footer{font-size:14px;color:#cebb98;justify-content:space-between}
a{color:var(--gold)}
@media(max-width:700px){nav{gap:5px}figure{width:100%}#paint{flex-direction:column}figure:not(#paint.wipe figure){position:relative}figcaption{font-size:13px}#slide{width:100%}}
</style>
<main>
<header><strong>SANCAK</strong><h1>Çizim karşılaştırması</h1><output id="count" aria-live="polite"></output></header>
<nav aria-label="Sahne seç">
<select id="group" aria-label="Grup"><option value="">Bütün çizimler</option></select>
<select id="name" aria-label="Çizim">__OPTIONS__</select>
<button id="prev">← Önceki</button><button id="next">Sonraki →</button>
</nav>
<div id="viewport"><div id="paint">
<figure id="left"><figcaption>Önce</figcaption><img alt="Eski çizim" id="before"></figure>
<figure id="right"><figcaption>Sonra</figcaption><img alt="Yeni çizim" id="after"></figure>
</div></div>
<div class="options">
<button id="pair" aria-pressed="true">Yan yana</button>
<button id="wipe" aria-pressed="false">Perde</button>
<select id="zoom" aria-label="Yakınlaştır"><option value="100">Sığdır</option><option value="150">1,5×</option><option value="200">2×</option><option value="300">3×</option></select>
<input hidden id="slide" aria-label="Perde konumu" type="range" min="0" max="100" value="50">
</div>
<footer><span>Çizimler arasında geçiş için ← ve → tuşlarını kullanabilirsin.</span>
<a target="_blank" rel="noopener" id="old">Eski çizimi aç</a><a target="_blank" rel="noopener" id="new">Yeni çizimi aç</a></footer>
</main>
<script>
const $=id=>document.getElementById(id);
const picker=$('name'),options=Array.from(picker.options);
const labels={arena:'Turnuva',battle:'Savaş',rooms:'Mekânlar',covers:'Açılış',sites:'Köy kuruluşu',
hours:'Zaman',prints:'Minyatürler',items:'Eşyalar',forge:'Demirhane',creator:'Karakter',portrait:'Portreler',court:'Divan',
town:'Şehir',castle:'Kale',village:'Köy',building:'Köy inşası',siege:'Kuşatma',camp:'Kuşatma ordugâhı',
player:'Oyuncu bölüğü',army:'Ordu',caravan:'Kervan',wedding:'Düğün alayı',grove:'Koru',
stone:'Taş köprü',timber:'Ahşap köprü',boats:'Duba köprüsü',pointed:'Sivri kemerli köprü',
hideout:'Haydut kampı',shrine:'Kümbet',ruin:'Harabe',cave:'Mağara',port:'Liman',isle:'Balıkçı adası'};
const group=o=>o.value.split('-')[0];
const cultures={west:'Batı',north:'Kuzey',steppe:'Bozkır',highland:'Yayla',forest:'Orman',desert:'Çöl',empire:'İmparatorluk'};
for(const o of options){
  const [k,c]=o.value.split('-');
  if(['stone','timber','boats','pointed','port','isle','grove'].includes(k))o.text=labels[k];
  else if(cultures[c]&&labels[k])o.text=labels[k]+' · '+cultures[c];
}
for(const k of new Set(options.map(group)))$('group').add(new Option(labels[k]||k,k));
function display(){
  const key=picker.value;
  if(!key)return;
  $('old').href=$('before').src='__BEFORE__/'+key+'.png';
  $('new').href=$('after').src='__AFTER__/'+key+'.png';
  $('count').value=(picker.selectedIndex+1)+' / '+picker.length;
  $('viewport').scrollTo(0,0);
  location.replace('#'+key);
}
function shift(d){picker.selectedIndex=(picker.selectedIndex+d+picker.length)%picker.length;display();}
function layout(wipe){
  $('paint').classList.toggle('wipe',wipe);
  $('pair').setAttribute('aria-pressed',!wipe);
  $('wipe').setAttribute('aria-pressed',wipe);
  $('slide').hidden=!wipe;
}
$('group').onchange=()=>{
  const k=$('group').value;
  picker.replaceChildren(...options.filter(o=>!k||group(o)===k));
  display();
};
$('slide').oninput=()=>$('paint').style.setProperty('--split',$('slide').value+'%');
$('zoom').onchange=()=>$('paint').style.width=$('zoom').value+'%';
$('pair').onclick=()=>layout(false);
$('wipe').onclick=()=>layout(true);
$('prev').onclick=()=>shift(-1);
$('next').onclick=()=>shift(1);
picker.onchange=display;
document.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||['SELECT','INPUT'].includes(e.target.tagName))return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();shift(e.key==='ArrowLeft'?-1:1);}
});
if(options.some(o=>o.value===location.hash.slice(1)))picker.value=location.hash.slice(1);
display();
</script></html>
"""


def name_arg(name):
    if not re.fullmatch(r'[A-Za-z0-9_-]+',name):
        raise argparse.ArgumentTypeError("Use a run label, not a path")
    return name


def entries(label):
    return {path.stem for path in (ROOT/label).glob('*.png')
            if re.fullmatch(r'[a-zA-Z]+-[\w.-]+', path.stem, re.ASCII)}


def compare(before, after):
    order = ['forge','covers','arena','rooms','portrait','battle','sites','hours','creator','court','prints','items',
             'town','castle','shrine','player','army','caravan','wedding','grove','port','isle','camp','siege',
             'building','village','stone','timber','pointed','boats','cave','ruin','hideout']
    def rank(key):
        group = key.split('-')[0]
        return (order.index(group) if group in order else len(order),key)
    pairs = sorted(entries(before) & entries(after), key=rank)
    if not pairs:
        raise ValueError(f"No matching PNGs under {ROOT}")
    options = ''.join(f'<option value="{key}">{html.escape(key.replace("-", " · "))}</option>' for key in pairs)
    target = ROOT / f'{before}-vs-{after}.html'
    target.write_text(PAGE.replace('__OPTIONS__',options).replace('__BEFORE__',before)
                      .replace('__AFTER__',after),encoding='utf8')
    print(len(pairs),target)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before',type=name_arg)
    parser.add_argument('after',type=name_arg)
    parser.add_argument('--map',action='store_true',help='Compare campaign renders from mapclose.py')
    args=parser.parse_args()
    if args.map:
        ROOT = ROOT.parent/'map3d'
    compare(args.before,args.after)
