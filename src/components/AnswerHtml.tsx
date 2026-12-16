import { memo, useEffect, useRef, useState } from 'react'
import { resolveHtml } from '../lib/data'
import { cx } from '../lib/utils'
import { Lightbox } from './Lightbox'
import { renderMathIn } from './Tex'

/** Original answer HTML (generated at build time from the .docx; trusted, sanitised by the pipeline). */
export const AnswerHtml = memo(function AnswerHtml({ html, math, className }: { html: string; math?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState<{ src: string; alt: string; caption?: string } | null>(null)

  useEffect(() => {
    if (math && ref.current) renderMathIn(ref.current)
  }, [html, math])

  return (
    <>
      <div
        ref={ref}
        className={cx('answer', className)}
        onClick={(e) => {
          const t = e.target as HTMLElement
          if (t.tagName === 'IMG') {
            const img = t as HTMLImageElement
            const cap = img.closest('figure')?.querySelector('figcaption')?.textContent ?? undefined
            setZoom({ src: img.currentSrc || img.src, alt: img.alt, caption: cap })
          }
        }}
        onKeyDown={(e) => {
          const t = e.target as HTMLElement
          if (t.tagName === 'IMG' && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            t.click()
          }
        }}
        dangerouslySetInnerHTML={{ __html: resolveHtml(html).replace(/<img /g, '<img tabindex="0" role="button" ') }}
      />
      {zoom && <Lightbox src={zoom.src} alt={zoom.alt} caption={zoom.caption} onClose={() => setZoom(null)} />}
    </>
  )
})
