// Turns a piece of the page into a PNG, in the browser and without a library: a copy of it with
// its styles, fonts and pictures written into it goes into an SVG, and the SVG onto a canvas.

const FONTS: Record<string, string> = {
  InterTight_400Regular: 'inter-tight-400',
  InterTight_500Medium: 'inter-tight-500',
  InterTight_800ExtraBold: 'inter-tight-800',
  InterTight_900Black: 'inter-tight-900',
  InterTight_900Black_Italic: 'inter-tight-900-italic',
  InstrumentSerif_400Regular_Italic: 'instrument-serif-italic',
}
const NO_EXT = new Set(['inter-tight-900-italic'])

// Only what the cards use. Copying every style of every element makes the SVG many megabytes big.
const STYLES = `align-content align-items align-self background-color background-image background-position background-repeat background-size
border-bottom-color border-bottom-left-radius border-bottom-right-radius border-bottom-style border-bottom-width border-left-color border-left-style border-left-width
border-right-color border-right-style border-right-width border-top-color border-top-left-radius border-top-right-radius border-top-style border-top-width
bottom box-shadow box-sizing color column-gap display fill fill-opacity filter flex-basis flex-direction flex-grow flex-shrink flex-wrap font-family font-size font-style font-weight
height justify-content left letter-spacing line-height margin-bottom margin-left margin-right margin-top max-height max-width min-height min-width object-fit object-position opacity
overflow-x overflow-y padding-bottom padding-left padding-right padding-top position right row-gap stroke stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-opacity stroke-width
text-align text-anchor text-decoration-line text-decoration-color text-overflow text-shadow text-transform top transform transform-origin visibility white-space width word-break overflow-wrap z-index
stop-color stop-opacity`.split(/\s+/)

const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
const load = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error('not loaded')
  return dataUrl(await response.blob())
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function fontFaces(element: HTMLElement): Promise<string> {
  const used = new Set<string>()
  for (const item of [element, ...element.querySelectorAll<HTMLElement>('*')]) {
    const family = getComputedStyle(item).fontFamily
    for (const name of Object.keys(FONTS)) if (family.replace(/["']/g, '').split(',')[0].trim() === name) used.add(name)
  }
  // Letters past the first file (a token can have any name).
  const rare = /[^\u0000-\u00ff\u2000-\u206f\u20ac\u2122\u2212]/.test(element.textContent ?? '')
  const faces = await Promise.all(
    [...used].flatMap((name) => {
      const file = FONTS[name]
      const files = rare && !NO_EXT.has(file) ? [`${file}-ext`, file] : [file]
      return files.map(async (one) => {
        const range = one.endsWith('-ext') ? 'unicode-range:U+0100-1FFF,U+20A0-20AB,U+20AD-20CF,U+2100-2121,U+2123-218F,U+2194-2211,U+2213-25FF;' : ''
        return `@font-face{font-family:'${name}';src:url(${await load(`/fonts/${one}.woff2`)}) format('woff2');font-weight:100 900;${range}}`
      })
    }),
  )
  return faces.join('')
}

async function copyOf(element: HTMLElement): Promise<HTMLElement> {
  const copy = element.cloneNode(true) as HTMLElement
  const from = [element, ...element.querySelectorAll<HTMLElement>('*')]
  const to = [copy, ...copy.querySelectorAll<HTMLElement>('*')]
  await Promise.all(
    from.map(async (source, index) => {
      const target = to[index]
      const style = getComputedStyle(source)
      target.removeAttribute('class')
      target.setAttribute('style', STYLES.map((name) => `${name}:${style.getPropertyValue(name)}`).join(';'))
      if (source instanceof HTMLImageElement) {
        const url = source.currentSrc || source.src
        target.removeAttribute('srcset')
        // A logo that is not there leaves the letter under it.
        const data = source.naturalWidth > 0 ? await load(url).catch(() => null) : null
        if (data) target.setAttribute('src', data)
        else target.remove()
      }
    }),
  )
  return copy
}

export async function pictureOf(element: HTMLElement, width: number, height: number): Promise<Blob> {
  await document.fonts.ready
  // The sizes that are settled by measuring, and the logos, need a moment.
  await wait(120)
  const images = [...element.querySelectorAll('img')]
  await Promise.race([Promise.all(images.map((image) => image.decode().catch(() => {}))), wait(6000)])
  await wait(images.length ? 300 : 0)

  const [copy, faces] = await Promise.all([copyOf(element), fontFaces(element)])
  copy.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml')
  // A token can have any name. A few control characters must not be in an SVG at all.
  const body = new XMLSerializer().serializeToString(copy).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><style>${faces}</style><foreignObject x="0" y="0" width="${width}" height="${height}">${body}</foreignObject></svg>`
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const context = canvas.getContext('2d')!
  // Safari draws the fonts and the pictures inside only the second time.
  for (let turn = 0; turn < 2; turn++) {
    context.clearRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
    if (turn === 0) await wait(80)
  }
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png'))
}
