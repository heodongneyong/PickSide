import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const port = Number(process.env.PORT || 3000)
const origin = 'http://127.0.0.1:' + port
const bundled = fileURLToPath(new URL('../test-output/tunnel/cloudflared.exe', import.meta.url))
const binary = existsSync(bundled) ? bundled : 'cloudflared'
async function checkGame() {
  const res = await fetch(origin + '/', { signal: AbortSignal.timeout(5000), redirect: 'error' })
  if (!res.ok || !(await res.text()).includes('<title>PickSide')) throw new Error('게임 확인 실패')
  const health = await fetch(origin + '/health', { signal: AbortSignal.timeout(5000), redirect: 'error' })
  if (!health.ok || !(await health.json()).ok) throw new Error('서버 확인 실패')
}
try {
  await checkGame()
} catch {
  console.error('PickSide가 실행되지 않았습니다. 먼저 다른 터미널에서 npm.cmd start를 실행하세요.')
  process.exit(1)
}
if (process.argv.includes('--check')) {
  console.log('PickSide 서버 확인 완료', origin)
  process.exit(0)
}
console.log('임시 공개 링크를 엽니다. 공유를 종료하려면 이 창에서 Ctrl+C를 누르세요.')
const tunnel = spawn(binary, ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', origin], {
  windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
})
let address
function output(data) {
  const line = data.toString()
  const url = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)
  if (url) address = url[0]
  if (address && line.includes('Registered tunnel connection')) {
    console.log('\n방장과 친구 모두 아래 주소로 접속하세요.\n' + address + '\n')
  }
  if (line.includes(' ERR ') || line.includes('error=')) console.error(line.trim())
}
tunnel.stderr.on('data', output)
tunnel.stdout.on('data', output)
tunnel.on('error', (e) => {
  console.error('cloudflared 실행 실패', e.message)
  process.exitCode = 1
})
const monitor = setInterval(() => {
  checkGame().catch(() => {
    console.error('게임 서버가 응답하지 않아 공유를 종료합니다.')
    tunnel.kill()
  })
}, 15000)
tunnel.on('close', (code) => {
  clearInterval(monitor)
  process.exitCode = code || process.exitCode || 0
})
process.once('SIGINT', () => tunnel.kill())
process.once('SIGTERM', () => tunnel.kill())
