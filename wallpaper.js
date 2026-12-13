// All coordinates are in the engraved landscape's original 1586 × 992 space.
// The scanner and the wallpaper have separate file inputs and drawing surfaces.
(() => {
  const canvas = document.getElementById('atmosphere');
  const plate = canvas.parentElement, panel = plate.parentElement;
  const lake = plate.querySelector('img');
  const light = canvas.getContext('2d');
  const stop = document.getElementById('stop');
  const toggle = document.getElementById('motion');
  const choose = document.getElementById('change-wallpaper');
  const input = document.getElementById('wallpaper-file');
  const restore = document.getElementById('restore-wallpaper');
  const custom = document.getElementById('custom-wallpaper');
  const error = document.getElementById('wallpaper-error');
  const frost = document.getElementById('frost'), card = document.querySelector('main');
  // How bright the card's backdrop may be, out of 255, before it is dimmed: on average, and at its brightest.
  const FROST_MEAN = 84, FROST_PEAK = 126;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, scanning = !stop.hidden;
  let frame = 0, previous = 0, time = 0;

  // Keep the moon centered in the sky above the paper, without stretching it.
  function resize() {
    const w = panel.clientWidth, h = panel.clientHeight;
    if (!w || !h) { drawFrost(); return; }   // hidden by the Plain style
    const margin = document.querySelector('main').offsetTop;
    const sky = Math.min(.11*h, margin*.51);
    let height = Math.max(w*canvas.height/canvas.width, (h-sky)/.89);
    // In very short windows, frame the water instead of slicing through the moon.
    const room = margin>height*.078;
    if (!room) height = Math.max(height,h/.84);
    plate.style.width = height*canvas.width/canvas.height+'px';
    plate.style.height = height+'px';
    plate.style.bottom = room ? h-sky-height*.89+'px' : '0';
    drawFrost();
  }

  // Glass style: a small still copy of whatever lies behind the card, which the
  // stylesheet enlarges and softens. Drawn once per layout change, so nothing is
  // blurred again while the lake animates.
  function drawFrost() {
    const source = custom.hidden ? lake : custom;
    const sw = source.naturalWidth || source.width, sh = source.naturalHeight || source.height;
    const at = card.getBoundingClientRect();
    if (document.documentElement.dataset.style!=='glass' || sw<2 || !at.width) {
      frost.width = frost.height = 1;
      return;
    }
    const box = (custom.hidden ? plate : custom).getBoundingClientRect();
    const k = 1/12, scale = Math.max(box.width/sw, box.height/sh);
    const px = custom.hidden ? .11 : .5, py = custom.hidden ? .40 : .5;
    frost.width = Math.max(1,Math.round(at.width*k));
    frost.height = Math.max(1,Math.round(at.height*k));
    const glass = frost.getContext('2d');
    glass.imageSmoothingQuality = 'high';
    glass.drawImage(source,(box.left+(box.width-sw*scale)*px-at.left)*k,
      (box.top+(box.height-sh*scale)*py-at.top)*k,sw*scale*k,sh*scale*k);
    // Dim a bright wallpaper further, so the light text on the card stays readable.
    let dim = .45;
    try {
      const pixels = glass.getImageData(0,0,frost.width,frost.height).data, levels = [];
      for (let i=0; i<pixels.length; i+=4) levels.push(Math.max(pixels[i],pixels[i+1],pixels[i+2]));
      levels.sort((a,b) => a-b);
      const mean = levels.reduce((a,b) => a+b,0)/levels.length;
      const peak = levels[Math.floor(levels.length*.95)];
      frost.dataset.level = Math.round(mean)+' '+peak;
      dim = Math.min(.74,FROST_MEAN/Math.max(1,mean),FROST_PEAK/Math.max(1,peak));
    } catch {}
    frost.style.setProperty('--dim',dim.toFixed(3));
  }

  // Pick individual crests once from the bright engraved lines. Each one
  // catches light as two wave trains pass, with longer glints in the foreground.
  const crests = [];
  function readLake() {
    const strip = document.createElement('canvas');
    strip.width = canvas.width;
    strip.height = canvas.height-624;
    const surface = strip.getContext('2d');
    surface.drawImage(lake,0,-624);
    const pixels = surface.getImageData(0,0,strip.width,strip.height).data;
    for (let y=1; y<strip.height-1; y+=2) {
      const depth = y/strip.height;
      const left = 120 + 340*depth**2, right = 1450 - 380*depth**1.6;
      for (let x=left + (y*37%19); x<right; x+=19) {
        const i = (y*strip.width+Math.floor(x))*4;
        const red = pixels[i];
        if (red<125 || red<pixels[i-strip.width*4]+15 || red<pixels[i+strip.width*4]) continue;
        crests.push({x,y:y+624,width:(3+depth*14)*red/200,phase:x*.042+y*.76});
      }
    }
  }

  const glow = light.createRadialGradient(315,109,32,315,109,124);
  glow.addColorStop(0,'rgba(255,227,151,.32)');
  glow.addColorStop(.34,'rgba(255,208,132,.10)');
  glow.addColorStop(1,'rgba(255,203,117,0)');
  const flock = [[0,0,1],[27,-9,.8],[58,-12,.72],[35,10,.82],[69,17,.68]];
  function draw() {
    light.clearRect(0,0,canvas.width,240);
    light.clearRect(0,624,canvas.width,canvas.height-624);
    light.globalAlpha = .74+.2*Math.sin(.61*time);
    light.fillStyle = glow;
    light.fillRect(190,0,250,240);
    light.fillStyle = '#ffebad';
    for (const {x,y,width,phase} of crests) {
      const wave = Math.sin(phase+time*2.1)*.6+Math.sin(y*.32-x*.015-time*1.47)*.4;
      if (wave<=0) continue;
      const length = width*wave;
      light.globalAlpha = .72*wave*wave;
      light.fillRect(x+2*Math.sin(phase+time)-length/2,y,length,1.3);
    }
    // A small flight crosses the open sky between the pine branches and peaks.
    const lead = 1190 - 32*((time+12)%46);
    light.fillStyle = '#0a211f';
    for (const [dx,dy,size] of flock) {
      const x = lead+dx;
      if (x<215 || x>1180) continue;
      const y = 95+dy+16*Math.sin(x*.006)+2*Math.sin(time*1.6+dy);
      const lift = 5*Math.sin(time*7+dy)*size, wing = 10*size;
      light.globalAlpha = .88*Math.min(1,(x-215)/100,(1180-x)/140);
      light.beginPath();
      light.moveTo(x-wing,y-lift);
      light.quadraticCurveTo(x-wing*.45,y-3-lift,x,y);
      light.quadraticCurveTo(x+wing*.45,y-3-lift,x+wing,y-lift);
      light.quadraticCurveTo(x+wing*.48,y-1-lift,x,y+2);
      light.quadraticCurveTo(x-wing*.48,y-1-lift,x-wing,y-lift);
      light.fill();
    }
  }

  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (!previous) previous = now;
    if (now-previous < 1000/24-1) return;
    time += Math.min(.1,(now-previous)/1000);
    previous = now;
    draw();
  }

  function update() {
    // The Plain style has no wallpaper, so nothing is drawn for it.
    const off = getComputedStyle(panel).display==='none';
    const still = document.hidden || paused || scanning || !custom.hidden || off;
    cancelAnimationFrame(frame);
    previous = 0;
    panel.classList.toggle('still',still);
    toggle.disabled = scanning;
    toggle.classList.toggle('paused',scanning || paused);
    toggle.title = scanning ? 'Wallpaper paused during scan' : paused ? 'Play wallpaper' : 'Pause wallpaper';
    toggle.setAttribute('aria-label',toggle.title);
    if (!still) frame = requestAnimationFrame(animate);
  }

  // Snapshot even animated files. No object URL, file or stored preference survives.
  function useCustom(enabled) {
    plate.hidden = toggle.hidden = enabled;
    custom.hidden = restore.hidden = !enabled;
    if (!enabled) custom.width = custom.height = 1;
    error.textContent = '';
    update();
    drawFrost();
  }
  choose.onclick = () => input.click();
  restore.onclick = () => { useCustom(false); choose.focus({preventScroll:true}); };
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>20*1024*1024) {
      error.textContent = 'Choose a JPEG, PNG or WebP wallpaper up to 20 MB.';
      return;
    }
    const url = URL.createObjectURL(file);
    choose.disabled = restore.disabled = true;
    try {
      const source = new Image();
      source.src = url;
      await source.decode();
      const w = source.naturalWidth, h = source.naturalHeight;
      if (w*h>48000000) {
        error.textContent = 'Choose a wallpaper under 48 megapixels.';
        return;
      }
      const scale = Math.min(1,2560/Math.max(w,h));
      custom.width = Math.max(1,Math.round(w*scale));
      custom.height = Math.max(1,Math.round(h*scale));
      custom.getContext('2d').drawImage(source,0,0,custom.width,custom.height);
      useCustom(true);
    } catch {
      error.textContent = 'Could not open that wallpaper. Try a different image.';
    } finally {
      URL.revokeObjectURL(url);
      choose.disabled = restore.disabled = false;
    }
  };

  if (window.ResizeObserver) {
    const observer = new ResizeObserver(resize);
    observer.observe(panel);
    observer.observe(document.querySelector('main'));
  } else window.addEventListener('resize',resize);
  document.addEventListener('visibilitychange',update);
  document.addEventListener('stylechange',() => { update(); resize(); });
  reduced.addEventListener('change',() => { paused = reduced.matches; update(); });
  toggle.onclick = () => { paused = !paused; update(); };
  new MutationObserver(() => {
    scanning = !stop.hidden;
    update();
  }).observe(stop,{attributes:true,attributeFilter:['hidden']});
  resize();
  lake.decode().then(() => { readLake(); draw(); drawFrost(); }).catch(() => {
    // The static image remains usable if the browser blocks canvas pixel reads.
    toggle.hidden = true;
    paused = true;
    update();
  });
  update();
})();
