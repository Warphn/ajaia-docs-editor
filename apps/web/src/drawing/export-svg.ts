import latinFontUrl from './fonts/excalifont-latin.woff2';
import { fontFamilyOf, fontOf } from './model/fonts';
import { combinedBounds } from './model/geometry';
import { exportColor } from './model/palette';
import { cachedShapePaths, dashPattern } from './model/shape-paths';
import { placeText } from './model/text-layout';
import { holdsText, isShape, type DrawingElement } from './model/types';

const EXPORT_PADDING = 16;

const escapeXml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function pathsMarkup(element: DrawingElement): string {
  const stroke = exportColor(element.stroke, 'stroke');
  const dashes = dashPattern(element);
  return cachedShapePaths(element)
    .map(({ d, paint }) => {
      if (paint === 'fill') {
        return `<path d="${d}" fill="${exportColor(element.fill, 'fill')}"/>`;
      }
      if (paint === 'solid-stroke') {
        return `<path d="${d}" fill="${stroke}"/>`;
      }
      const dashAttribute = dashes ? ` stroke-dasharray="${dashes}"` : '';
      return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${element.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"${dashAttribute}/>`;
    })
    .join('');
}

function textMarkup(element: DrawingElement): string {
  const hasText = element.type === 'text' || (isShape(element) && element.label !== '');
  if (!hasText) {
    return '';
  }
  const { lines, anchor, x, firstBaseline, lineHeight } = placeText(element);
  const color = exportColor(element.stroke === 'none' ? 'ink' : element.stroke, 'stroke');
  const spans = lines
    .map((line, lineIndex) => `<tspan x="${x}" y="${firstBaseline + lineIndex * lineHeight}">${escapeXml(line)}</tspan>`)
    .join('');
  return `<text font-family="${escapeXml(fontFamilyOf(element))}" font-size="${element.fontSize}" text-anchor="${anchor}" fill="${color}" xml:space="preserve">${spans}</text>`;
}

function elementMarkup(element: DrawingElement): string {
  const rotation = element.angle === 0 ? '' : ` rotate(${element.angle} ${element.width / 2} ${element.height / 2})`;
  const image =
    element.type === 'image'
      ? `<image href="${escapeXml(element.source)}" width="${element.width}" height="${element.height}" preserveAspectRatio="none"/>`
      : '';
  return `<g transform="translate(${element.x} ${element.y})${rotation}">${image}${pathsMarkup(element)}${textMarkup(element)}</g>`;
}

/** The drawing as a standalone SVG file, always in light colors on white, like the printed page. */
export function drawingToSvg(elements: readonly DrawingElement[], fontDataUrl: string | null): string {
  const bounds = combinedBounds(elements) ?? { x: 0, y: 0, width: 0, height: 0 };
  const left = bounds.x - EXPORT_PADDING;
  const top = bounds.y - EXPORT_PADDING;
  const width = bounds.width + 2 * EXPORT_PADDING;
  const height = bounds.height + 2 * EXPORT_PADDING;
  // An SVG shown as a picture cannot load files, so it carries the font with it.
  const font = fontDataUrl ? `<style>@font-face{font-family:Excalifont;src:url(${fontDataUrl})}</style>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}">` +
    `${font}<rect x="${left}" y="${top}" width="${width}" height="${height}" fill="#ffffff"/>` +
    `${elements.map(elementMarkup).join('')}</svg>`
  );
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  // In chunks, to stay under the limit of arguments of a function call.
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

async function loadFontDataUrl(): Promise<string | null> {
  try {
    const response = await fetch(latinFontUrl);
    return response.ok ? `data:font/woff2;base64,${toBase64(new Uint8Array(await response.arrayBuffer()))}` : null;
  } catch {
    // The drawing is still worth exporting with the reader's own fonts.
    return null;
  }
}

export async function drawingToDataUrl(elements: readonly DrawingElement[]): Promise<string> {
  // Only the handwriting travels with the file: the other fonts have close substitutes on every computer.
  const isHandwritten = elements.some((element) => holdsText(element) && fontOf(element) === 'hand');
  const svg = drawingToSvg(elements, isHandwritten ? await loadFontDataUrl() : null);
  return `data:image/svg+xml;base64,${toBase64(new TextEncoder().encode(svg))}`;
}
