// 复用插件的主题索引字段，生成列表页所需的色样，避免逐个下载主题包。
import assert from 'node:assert/strict'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const catalog = {}
const directories = await readdir(root, { withFileTypes: true })
const categories = ['新春特辑', '十二生肖', '二十四节气', '节日庆典', '国漫经典', '日漫物语', '环球动画', '经典游戏', '电影光影', '绘画风格', '材质质感', '经典配色']

for (const folder of directories.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
  const id = folder.name
  if (!folder.isDirectory() || id.startsWith('.') || ['scripts', 'docs'].includes(id)) continue
  const meta = JSON.parse(await readFile(join(root, id, 'theme.json'), 'utf8'))
  assert.equal(meta.id, id, '主题 ID 与目录不符')
  assert.equal(meta.main, 'style.css', '缺少样式入口')
  const css = await readFile(join(root, id, meta.main), 'utf8')
  const { name, author, version, description } = meta
  for (const key of ['id', 'name', 'author', 'version']) {
    assert.ok(meta[key] && css.includes('/* @' + key + ' ' + meta[key] + ' */'), id + ' 的 ' + key + ' 不一致')
  }
  const colors = ['bg', 'fg', 'accent', 'code-bg', 'preview-bg', 'wysiwyg-bg'].map(key => {
    const color = css.match(new RegExp('--' + key + ':\\s*(#[\\da-f]{6})\\b', 'i'))?.[1]
    assert.ok(color, id + ' 缺少 ' + key + ' 色值')
    return color
  })
  const category = meta.category || '经典配色'
  assert.ok(categories.includes(category), id + ' 分类未登记')
  if (meta.category) assert.ok(css.includes('/* @category ' + category + ' */'), id + ' 的分类不一致')
  for (const [, asset] of css.matchAll(/url\(["']?\.\/([\w.-]+\.png)["']?\)/g)) {
    assert.ok((await stat(join(root, id, asset))).size > 0, id + ' 插画文件为空')
  }
  catalog[id] = { name, author, version, description, category, palette: colors.slice(0, 4) }
}

const output = join(root, 'catalog.json')
// 同一分类沿用目录顺序，生肖与节气使用两位编号保持自然次序。
const sorted = Object.entries(catalog).sort(([, a], [, b]) => categories.indexOf(a.category) - categories.indexOf(b.category))
const content = JSON.stringify(Object.fromEntries(sorted), null, 2) + '\n'
if (process.argv.includes('--check')) {
  const saved = (await readFile(output, 'utf8')).replace(/\r\n/g, '\n')
  assert.equal(saved === content, true, '索引已过期，请运行 node scripts/catalog.mjs')
} else {
  await writeFile(output, content)
}
console.info('主题索引已核对，共 %d 套', Object.keys(catalog).length)
