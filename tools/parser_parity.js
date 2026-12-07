// Check that web/gutenberg.js splits books exactly like tools/build_library.py.
// Needs the books built once (npm run books). Run: node tools/parser_parity.js

const fs = require('fs'), path = require('path')
const { parseGutenberg } = require(path.resolve('web/gutenberg.js'))
const cases = { 1661: 'holmes-adventures', 64317: 'gatsby', 2852: 'baskervilles', 75201: 'farewell-to-arms', 67138: 'sun-also-rises' }
for (const [id, name] of Object.entries(cases)) {
  const js = parseGutenberg(fs.readFileSync(`.cache/raw/pg${id}.txt`, 'utf8'))
  const src = fs.readFileSync(`web/library/${name}.js`, 'utf8')
  const py = JSON.parse(src.slice('registerBook('.length, src.lastIndexOf(')')))
  const sameParas = js.paras.length === py.paras.length && js.paras.every((p, i) => p === py.paras[i])
  const sameCh = JSON.stringify(js.chapters) === JSON.stringify(py.chapters)
  let firstDiff = -1
  if (!sameParas) firstDiff = js.paras.findIndex((p, i) => p !== py.paras[i])
  console.log(name.padEnd(18), js.title.slice(0, 30).padEnd(31), `paras ${js.paras.length}/${py.paras.length}`, `chapters ${js.chapters.length}/${py.chapters.length}`, sameParas && sameCh ? 'IDENTICAL' : `DIFF paras@${firstDiff} ch=${sameCh}`)
}
