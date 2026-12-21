const question = document.querySelector('#question')
const answer = document.querySelector('#answer')
const evidence = document.querySelector('#evidence')
const next = document.querySelector('#next')
const steps = [
  [question.textContent, answer.textContent, evidence.textContent, evidence.getAttribute('href')],
  ['What happened after the diabetes visit?',
    'On 8 April 2021, Andrei’s doctor recommended metformin. His medication history records a start on 15 April. The two entries are a week apart.',
    'View medication ↗', 'case.html#record=med-metformin'],
  ['How did the outlook change?',
    'Andrei’s eGFR fell from 88 in 2012 to 77 on 12 November 2026. The model’s estimated age rose from 73.8 to 74.5 over twenty years. Kidney disease remains unconfirmed.',
    'View kidney test ↗', 'case.html#record=obs-egfr-2026'],
  ['Was the follow-up recorded?',
    'On 19 November the cardiologist requested kidney monitoring every six months. The linked test was seven days earlier. The record ends without a later result.',
    'Read the visit ↗', 'case.html#record=enc-cardiology-2026']
]
const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const layers = window.tourAtlas.map(encoded => {
  const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
  return new Uint32Array(bytes.buffer)
})
const pins = [...document.querySelectorAll('.pin')]
let current = 0, angle = -0.22, frame
function draw() {
  const scale = canvas.width / 600
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.clearRect(0,0,600,600)
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const project = (x,z) => 300 + .56*(x*cos + z*sin)
  const height = y => 32 + .56*(1740-y)
  ctx.strokeStyle = '#29404c'
  ctx.lineWidth = .8
  for (const radius of [188,259]) {
    ctx.beginPath()
    ctx.arc(300,300,radius,0,Math.PI*2)
    ctx.stroke()
  }
  ctx.fillStyle = '#53717f'
  for (let i=0;i<120;i++) {
    const t = i*Math.PI/60
    ctx.fillRect(300+259*Math.sin(t),300+259*Math.cos(t),i%5 ? 1:3,i%5 ? 1:3)
  }
  const active = Math.min(2,current)
  for (let layer=0;layer<layers.length;layer++) {
    const selected = layer === active+2
    ctx.fillStyle = selected ? '#ffb379' : ['#7bdcc6','#a5d5fc','#80ffe2','#80ffe2','#80ffe2'][layer]
    const size = layer < 2 ? 1.2 : 1.8
    for (const point of layers[layer]) {
      const x = (point & 1023)-512, y = ((point>>10)&1023)+768, z = (point>>20)-256
      const light = Math.max(.1,Math.min(1,.55 + (z*cos-x*sin)/270))
      ctx.globalAlpha = layer===0 ? light*.48 : layer===1 ? light*.34 : selected ? .8 : .36
      ctx.fillRect(project(x,z),height(y),size,size)
    }
  }
  ctx.globalAlpha = 1
  const rect = canvas.getBoundingClientRect()
  if (!rect.width) return
  const anchors = [[25,1290,36],[0,1117,30],[63,1100,-22]]
  pins.forEach((pin,i) => {
    const [x,y,z] = anchors[i], px = project(x,z), py = height(y)
    const b = pin.getBoundingClientRect()
    const tx = ((i===1 ? b.right : b.left)-rect.left)*600/rect.width
    const ty = (b.top+b.height/2-rect.top)*600/rect.width
    ctx.strokeStyle = i===active ? '#ffba81' : '#81c9bf'
    ctx.lineWidth=1.2
    ctx.beginPath()
    ctx.moveTo(px,py)
    ctx.lineTo(tx+(i===1?24:-24),ty)
    ctx.lineTo(tx,ty)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(px,py,5,0,2*Math.PI)
    ctx.fillStyle='#091119'
    ctx.fill()
    ctx.stroke()
  })
}
function render() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(draw)
}
function select(index) {
  current = index
  const [title, detail, label, href] = steps[index]
  question.textContent = title
  answer.textContent = detail
  evidence.textContent = label
  evidence.href = href
  next.textContent = index===steps.length-1 ? 'Start again ↺' : 'Next finding →'
  document.querySelectorAll('[data-step]').forEach(button => {
    const step = button.classList.contains('pin') ? Math.min(2,index) : index
    button.setAttribute('aria-pressed', Number(button.dataset.step)===step)
  })
  render()
}
document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => select(Number(b.dataset.step)))
next.onclick = () => select((current+1)%steps.length)
function rotate(delta) { angle += delta; render() }
document.querySelectorAll('.rotate button').forEach((b,i) => b.onclick = () => rotate(i ? .35 : -.35))
canvas.onkeydown = e => {
  if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
    e.preventDefault()
    rotate(e.key==='ArrowLeft' ? -.2 : .2)
  }
}
let startX
canvas.onpointerdown = e => { startX=e.clientX; canvas.setPointerCapture(e.pointerId) }
canvas.onpointermove = e => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  rotate((e.clientX-startX)*5/canvas.clientWidth)
  startX=e.clientX
}
new ResizeObserver(() => {
  canvas.width = canvas.height = Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2))
  render()
}).observe(canvas)
select(0)
