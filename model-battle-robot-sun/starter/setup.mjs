// Downloads the two libraries at the exact commits used in the reel, then installs everything.
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
const run = c => { console.log('>', c); execSync(c, { stdio: 'inherit' }) }
mkdirSync('vendor', { recursive: true })
for (const [dir, repo, sha] of [
  ['weedsjs', 'WeedsJS', 'ab0021cce232364daf6ddbbbdae975a2c0e6427c'],
  ['AllWeatherJS', 'AllWeatherJS', '8e715ffa6f6e8761f96f9fff88a0ad16f54db00a']]) {
  if (existsSync(`vendor/${dir}/package.json`)) continue
  // Skip the demo media (over 100 MB): only code and docs are needed.
  run(`git clone --quiet --filter=blob:none --no-checkout https://github.com/maxliebscher/${repo}.git vendor/${dir}`)
  run(`git -C vendor/${dir} sparse-checkout set --no-cone "/*" "!/docs/media/" "!/demo/public/"`)
  run(`git -C vendor/${dir} checkout --quiet ${sha}`)
}
run('npm install --no-audit --no-fund')
