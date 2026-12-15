import { useEffect, useRef, useState } from 'react'
import { ZoomIn, Minimize2 } from 'lucide-react'

const A4_WIDTH_PX = 794 // 210mm at 96 DPI

export function A4InvoicePreview({ html, lang = 'en' }) {
  const containerRef = useRef(null)
  const sheetRef = useRef(null)
  const [containerWidth, setContainerWidth] = useState(A4_WIDTH_PX)
  const [sheetSize, setSheetSize] = useState({ width: A4_WIDTH_PX, height: 1122 })
  const [fullZoom, setFullZoom] = useState(false)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const updateContainer = () => {
      const style = window.getComputedStyle(el)
      const padLeft = parseFloat(style.paddingLeft) || 0
      const padRight = parseFloat(style.paddingRight) || 0
      const inner = Math.max(240, el.clientWidth - padLeft - padRight)
      setContainerWidth(inner)
    }

    updateContainer()
    const ro = new ResizeObserver(updateContainer)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const sheet = sheetRef.current
    if (!sheet) return

    const updateSheet = () => {
      if (sheet.offsetWidth && sheet.offsetHeight) {
        setSheetSize({
          width: sheet.offsetWidth,
          height: sheet.offsetHeight,
        })
      }
    }

    updateSheet()
    const ro = new ResizeObserver(updateSheet)
    ro.observe(sheet)
    return () => ro.disconnect()
  }, [html])

  const isNarrow = containerWidth < sheetSize.width - 4
  const fitScale = isNarrow ? Math.min(1, containerWidth / sheetSize.width) : 1
  const activeScale = fullZoom ? 1 : fitScale
  const scaledWidth = Math.floor(sheetSize.width * activeScale)
  const scaledHeight = Math.ceil(sheetSize.height * activeScale)

  return (
    <div
      ref={containerRef}
      className="bg-slate-200/90 p-2.5 sm:p-5 rounded-2xl shadow-inner border border-slate-300 w-full overflow-hidden"
    >
      {isNarrow && (
        <div className="flex items-center justify-between gap-2 mb-2 px-1">
          <span className="text-[10px] font-bold text-slate-600">
            {fullZoom
              ? (lang === 'ta' ? '100% அளவு (பக்கவாட்டில் நகர்த்தலாம்)' : '100% Size (Scroll to view)')
              : (lang === 'ta' ? 'திரைக்கு ஏற்ற A4 அளவு' : 'A4 Fit to Screen')}
          </span>
          <button
            type="button"
            onClick={() => setFullZoom((v) => !v)}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-[#0B3B82] border border-blue-200 text-[11px] font-black flex items-center gap-1 shadow-2xs cursor-pointer"
          >
            {fullZoom ? (
              <>
                <Minimize2 className="w-3 h-3" />
                <span>{lang === 'ta' ? 'திரைக்குப் பொருத்து' : 'Fit Screen'}</span>
              </>
            ) : (
              <>
                <ZoomIn className="w-3 h-3" />
                <span>{lang === 'ta' ? '100% பெரிதாக்கு' : '100% Zoom'}</span>
              </>
            )}
          </button>
        </div>
      )}

      <div
        className={`w-full ${fullZoom && isNarrow ? 'overflow-x-auto pb-2' : 'flex justify-center'}`}
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
            position: 'relative',
            flexShrink: 0,
          }}
        >
          <div
            ref={sheetRef}
            className="text-black"
            style={{
              width: `${A4_WIDTH_PX}px`,
              transform: activeScale < 1 ? `scale(${activeScale})` : 'none',
              transformOrigin: 'top left',
            }}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </div>
    </div>
  )
}
