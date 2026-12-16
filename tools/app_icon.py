"""Render Sancak's eight-point seal at Apple and manifest sizes using Chromium."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DRAW = """size => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  x.scale(size/512, size/512);
  x.translate(256,256);
  const field = x.createRadialGradient(-50,-90,10,0,0,340);
  field.addColorStop(0,'#b4402a'); field.addColorStop(.65,'#702021'); field.addColorStop(1,'#351316');
  x.fillStyle = field; x.fillRect(-256,-256,512,512);
  const gold = x.createLinearGradient(-75,-190,97,190);
  for (const [a,b] of [[0,'#fff2b9'],[.4,'#e4b65a'],[.7,'#fff0b3'],[1,'#bb7931']]) gold.addColorStop(a,b);
  function star(r,d,fill,stroke,width) {
    x.beginPath();
    for(let i=0;i<16;i++){
      const a = Math.PI*i/8, s = i%2 ? d : r;
      x.lineTo(Math.cos(a)*s,Math.sin(a)*s);
    }
    x.closePath(); x.fillStyle=fill; x.fill(); x.lineWidth=width; x.strokeStyle=stroke; x.stroke();
  }
  star(312,211,'#370f133a','#dba34769',4);
  star(253,177,'#50121790','#e2a55695',2);
  x.lineJoin='round';
  x.shadowColor='#210b07'; x.shadowBlur=size*.025; x.shadowOffsetY=size*.016;
  star(192,117,'#671b18',gold,15);
  x.shadowColor='transparent';
  for(let i=0;i<8;i++){
    x.rotate(Math.PI/4);
    x.beginPath(); x.moveTo(0,-157); x.lineTo(33,-85); x.lineTo(0,-49); x.lineTo(-33,-85);
    x.closePath(); x.strokeStyle=gold; x.lineWidth=8; x.stroke();
    x.beginPath(); x.arc(82,-198,6,0,Math.PI*2); x.fillStyle=gold; x.fill();
  }
  star(76,50,'#143936',gold,8);
  star(42,17,gold,gold,3);
  document.body.replaceChildren(c);
}"""

if __name__ == '__main__':
    (ROOT/'icons').mkdir(exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page()
        for size in (180, 192, 512):
            page.evaluate(DRAW, size)
            page.locator('canvas').screenshot(path=ROOT/'icons'/f'seal-{size}.png')
        browser.close()
